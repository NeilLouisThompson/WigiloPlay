import type { MotionInput, PoseLandmarks, Vector2 } from '../types';
import type { MotionInputSource } from './MotionInputSource';
import {
  smooth, smoothVector, computeBodyCenter, computeShoulderWidth,
  computeHipHeight, computeMovementEnergy, velocity,
} from '../MotionFeatures';

const SMOOTHING_FACTOR = 0.75;

// MediaPipe Pose Landmarker index mapping
const LANDMARK_MAP: Record<number, keyof PoseLandmarks> = {
  0: 'nose',
  11: 'leftShoulder', 12: 'rightShoulder',
  13: 'leftElbow', 14: 'rightElbow',
  15: 'leftWrist', 16: 'rightWrist',
  23: 'leftHip', 24: 'rightHip',
  25: 'leftKnee', 26: 'rightKnee',
  27: 'leftAnkle', 28: 'rightAnkle',
};

export class CameraMotionSource implements MotionInputSource {
  readonly kind = 'camera' as const;
  private listeners: Set<(input: MotionInput) => void> = new Set();
  private running = false;
  private animId = 0;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  // @mediapipe/tasks-vision types are not fully typed; using unknown at the boundary
  // reason: third-party MediaPipe API type definitions are incomplete
  private poseLandmarker: unknown = null;
  private prevLandmarks: PoseLandmarks = {};
  private prevBodyCenter: Vector2 = { x: 0.5, y: 0.5 };
  private prevLeftWrist: Vector2 = { x: 0.4, y: 0.5 };
  private prevRightWrist: Vector2 = { x: 0.6, y: 0.5 };
  private prevTimestamp = 0;
  private smoothedShoulderWidth = 0.2;
  private smoothedHipHeight = 0.55;
  private lastVideoTime = -1;

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    this.video = document.createElement('video');
    this.video.srcObject = this.stream;
    this.video.playsInline = true;
    await this.video.play();

    const vision = await import('@mediapipe/tasks-vision');
    const { PoseLandmarker, FilesetResolver } = vision;
    const filesetResolver = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
    );
    this.poseLandmarker = await PoseLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
    });

    this.running = true;
    this.prevTimestamp = performance.now();
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = 0;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.poseLandmarker = null;
  }

  subscribe(listener: (input: MotionInput) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.video;
  }

  private tick = (): void => {
    if (!this.running || !this.video || !this.poseLandmarker) return;

    // Keep video alive
    if (this.video.paused) {
      void this.video.play();
    }

    // Only detect when video has a new frame
    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) {
      this.animId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    const timestamp = performance.now();
    const deltaMs = timestamp - this.prevTimestamp;

    let landmarks: PoseLandmarks = {};
    let confidence = 0;

    try {
      // reason: poseLandmarker API returns untyped result structure
      const landmarker = this.poseLandmarker as { detectForVideo(video: HTMLVideoElement, timestamp: number): { landmarks: Array<Array<{ x: number; y: number; z: number; visibility: number }>> } };
      const result = landmarker.detectForVideo(this.video, timestamp);

      if (result.landmarks && result.landmarks.length > 0) {
        const pose = result.landmarks[0];
        let visibilitySum = 0;
        let visibilityCount = 0;

        for (const [idxStr, name] of Object.entries(LANDMARK_MAP)) {
          const idx = Number(idxStr);
          if (pose[idx]) {
            landmarks[name] = {
              x: 1 - pose[idx].x, // mirror to match the flipped video display
              y: pose[idx].y,
              z: pose[idx].z,
              visibility: pose[idx].visibility,
            };
            visibilitySum += pose[idx].visibility;
            visibilityCount++;
          }
        }
        confidence = visibilityCount > 0 ? visibilitySum / visibilityCount : 0;
      }
    } catch {
      // Detection failed — use previous landmarks, keep loop alive
      landmarks = { ...this.prevLandmarks };
    }

    const bodyCenter = smoothVector(this.prevBodyCenter, computeBodyCenter(landmarks), SMOOTHING_FACTOR);
    const bodyVelocity = velocity(this.prevBodyCenter, bodyCenter, deltaMs);

    const rawLeftWrist: Vector2 = landmarks.leftWrist ?? this.prevLeftWrist;
    const rawRightWrist: Vector2 = landmarks.rightWrist ?? this.prevRightWrist;
    const leftWrist = smoothVector(this.prevLeftWrist, rawLeftWrist, SMOOTHING_FACTOR);
    const rightWrist = smoothVector(this.prevRightWrist, rawRightWrist, SMOOTHING_FACTOR);
    const leftWristVelocity = velocity(this.prevLeftWrist, leftWrist, deltaMs);
    const rightWristVelocity = velocity(this.prevRightWrist, rightWrist, deltaMs);

    this.smoothedShoulderWidth = smooth(this.smoothedShoulderWidth, computeShoulderWidth(landmarks), SMOOTHING_FACTOR);
    this.smoothedHipHeight = smooth(this.smoothedHipHeight, computeHipHeight(landmarks), SMOOTHING_FACTOR);

    const movementEnergy = computeMovementEnergy(this.prevLandmarks, landmarks);

    const input: MotionInput = {
      timestamp,
      landmarks,
      bodyCenter,
      bodyVelocity,
      leftWrist,
      rightWrist,
      leftWristVelocity,
      rightWristVelocity,
      shoulderWidth: this.smoothedShoulderWidth,
      hipHeight: this.smoothedHipHeight,
      movementEnergy,
      confidence,
      source: 'camera',
    };

    this.prevLandmarks = landmarks;
    this.prevBodyCenter = bodyCenter;
    this.prevLeftWrist = leftWrist;
    this.prevRightWrist = rightWrist;
    this.prevTimestamp = timestamp;

    for (const listener of this.listeners) {
      listener(input);
    }

    this.animId = requestAnimationFrame(this.tick);
  };
}
