import type { MotionInput, Vector2, PoseLandmarks } from '../types';
import type { MotionInputSource } from './MotionInputSource';

const DIFF_THRESHOLD = 15;
const DOWNSAMPLE = 8; // process every Nth pixel for speed
const DETECT_INTERVAL_MS = 50; // run detection at ~20fps, not 60

export class FrameDiffMotionSource implements MotionInputSource {
  readonly kind = 'camera' as const;
  private listeners: Set<(input: MotionInput) => void> = new Set();
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: OffscreenCanvas | null = null;
  private ctx: OffscreenCanvasRenderingContext2D | null = null;
  private prevFrame: ImageData | null = null;
  private running = false;
  private animId = 0;
  private prevTimestamp = 0;
  private lastDetectTime = 0;
  private frameCount = 0;
  private prevBodyCenter: Vector2 = { x: 0.5, y: 0.5 };
  private prevLeftHand: Vector2 = { x: 0.3, y: 0.5 };
  private prevRightHand: Vector2 = { x: 0.7, y: 0.5 };

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
      audio: false,
    });
    this.video = document.createElement('video');
    this.video.srcObject = this.stream;
    this.video.playsInline = true;
    this.video.muted = true;
    await this.video.play();

    const w = this.video.videoWidth || 320;
    const h = this.video.videoHeight || 240;
    this.canvas = new OffscreenCanvas(w, h);
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;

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
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
  }

  subscribe(listener: (input: MotionInput) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.video;
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  private tick = (): void => {
    if (!this.running || !this.video || !this.ctx || !this.canvas) return;

    if (this.video.readyState < 2) {
      this.animId = requestAnimationFrame(this.tick);
      return;
    }

    const now = performance.now();

    // Throttle detection to ~20fps to avoid stutter
    if (now - this.lastDetectTime < DETECT_INTERVAL_MS) {
      this.animId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastDetectTime = now;
    this.frameCount++;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const deltaMs = now - this.prevTimestamp;
    this.prevTimestamp = now;

    // Draw current frame (mirrored)
    this.ctx.save();
    this.ctx.translate(w, 0);
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(this.video, 0, 0, w, h);
    this.ctx.restore();

    const currentFrame = this.ctx.getImageData(0, 0, w, h);

    // Skip warmup frames while camera auto-adjusts
    if (!this.prevFrame || this.frameCount < 10) {
      this.prevFrame = currentFrame;
      this.animId = requestAnimationFrame(this.tick);
      return;
    }

    // Compute motion map via frame differencing
    const curr = currentFrame.data;
    const prev = this.prevFrame.data;

    let motionSumX = 0;
    let motionSumY = 0;
    let motionCount = 0;
    let leftSumX = 0, leftSumY = 0, leftCount = 0;
    let rightSumX = 0, rightSumY = 0, rightCount = 0;
    let topMotion = 0, bottomMotion = 0;

    const halfW = w / 2;
    const halfH = h / 2;

    for (let y = 0; y < h; y += DOWNSAMPLE) {
      for (let x = 0; x < w; x += DOWNSAMPLE) {
        const i = (y * w + x) * 4;
        const dr = Math.abs(curr[i] - prev[i]);
        const dg = Math.abs(curr[i + 1] - prev[i + 1]);
        const db = Math.abs(curr[i + 2] - prev[i + 2]);
        const diff = dr + dg + db;

        if (diff > DIFF_THRESHOLD * 3) {
          const nx = x / w;
          const ny = y / h;
          motionSumX += nx;
          motionSumY += ny;
          motionCount++;

          // Split into left/right halves for hand tracking
          if (x < halfW) {
            leftSumX += nx;
            leftSumY += ny;
            leftCount++;
          } else {
            rightSumX += nx;
            rightSumY += ny;
            rightCount++;
          }

          // Top/bottom for jump detection
          if (y < halfH) topMotion++;
          else bottomMotion++;
        }
      }
    }

    // Compute centroids
    const bodyCenter: Vector2 = motionCount > 10
      ? { x: motionSumX / motionCount, y: motionSumY / motionCount }
      : this.prevBodyCenter;

    const leftHand: Vector2 = leftCount > 5
      ? { x: leftSumX / leftCount, y: leftSumY / leftCount }
      : this.prevLeftHand;

    const rightHand: Vector2 = rightCount > 5
      ? { x: rightSumX / rightCount, y: rightSumY / rightCount }
      : this.prevRightHand;

    const totalPixels = (w / DOWNSAMPLE) * (h / DOWNSAMPLE);
    const movementEnergy = motionCount / totalPixels;
    const confidence = motionCount > 20 ? Math.min(1, motionCount / 200) : 0;

    // Estimate shoulder width from motion spread
    const shoulderWidth = rightCount > 5 && leftCount > 5
      ? Math.abs(rightHand.x - leftHand.x)
      : 0.3;

    // Estimate hip height from vertical motion distribution
    const hipHeight = motionCount > 10 ? bodyCenter.y : 0.5;

    const landmarks: PoseLandmarks = {
      leftWrist: { x: leftHand.x, y: leftHand.y },
      rightWrist: { x: rightHand.x, y: rightHand.y },
      leftShoulder: { x: bodyCenter.x - 0.1, y: bodyCenter.y - 0.15 },
      rightShoulder: { x: bodyCenter.x + 0.1, y: bodyCenter.y - 0.15 },
      leftHip: { x: bodyCenter.x - 0.05, y: bodyCenter.y + 0.1 },
      rightHip: { x: bodyCenter.x + 0.05, y: bodyCenter.y + 0.1 },
    };

    const bodyVelocity: Vector2 = deltaMs > 0
      ? { x: (bodyCenter.x - this.prevBodyCenter.x) / deltaMs, y: (bodyCenter.y - this.prevBodyCenter.y) / deltaMs }
      : { x: 0, y: 0 };

    const leftWristVelocity: Vector2 = deltaMs > 0
      ? { x: (leftHand.x - this.prevLeftHand.x) / deltaMs, y: (leftHand.y - this.prevLeftHand.y) / deltaMs }
      : { x: 0, y: 0 };

    const rightWristVelocity: Vector2 = deltaMs > 0
      ? { x: (rightHand.x - this.prevRightHand.x) / deltaMs, y: (rightHand.y - this.prevRightHand.y) / deltaMs }
      : { x: 0, y: 0 };

    const input: MotionInput = {
      timestamp: now,
      landmarks,
      bodyCenter,
      bodyVelocity,
      leftWrist: leftHand,
      rightWrist: rightHand,
      leftWristVelocity,
      rightWristVelocity,
      shoulderWidth,
      hipHeight,
      movementEnergy,
      confidence,
      source: 'camera',
    };

    this.prevBodyCenter = bodyCenter;
    this.prevLeftHand = leftHand;
    this.prevRightHand = rightHand;
    this.prevFrame = currentFrame;

    for (const listener of this.listeners) {
      listener(input);
    }

    this.animId = requestAnimationFrame(this.tick);
  };
}
