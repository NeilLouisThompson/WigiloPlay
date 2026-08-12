import type { MotionInput, Vector2, PoseLandmarks } from '../types';
import type { MotionInputSource } from './MotionInputSource';
import { computeBodyCenter, computeShoulderWidth, computeHipHeight, velocity } from '../MotionFeatures';

export class DemoMotionSource implements MotionInputSource {
  readonly kind = 'demo' as const;
  private listeners: Set<(input: MotionInput) => void> = new Set();
  private animId = 0;
  private running = false;
  private startTime = 0;
  private prevBodyCenter: Vector2 = { x: 0.5, y: 0.5 };
  private prevLeftWrist: Vector2 = { x: 0.4, y: 0.5 };
  private prevRightWrist: Vector2 = { x: 0.6, y: 0.5 };
  private prevTimestamp = 0;

  async start(): Promise<void> {
    this.running = true;
    this.startTime = performance.now();
    this.prevTimestamp = this.startTime;
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = 0;
    }
  }

  subscribe(listener: (input: MotionInput) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private tick = (): void => {
    if (!this.running) return;
    const timestamp = performance.now();
    const elapsed = (timestamp - this.startTime) / 1000;
    const deltaMs = timestamp - this.prevTimestamp;

    // Strong rowing oscillation (vertical wrist movement) — 1.2 Hz for clear detection
    const rowPhase = Math.sin(elapsed * 2.4 * Math.PI) * 0.18;
    // Lateral body sway — slow and wide for goalie
    const lateralSway = Math.sin(elapsed * 0.6) * 0.2;
    // Vertical bounce (jump-like) — periodic clear jumps
    const jumpCycle = elapsed % 3;
    const bounce = jumpCycle < 0.4 ? Math.sin(jumpCycle / 0.4 * Math.PI) * 0.1 : 0;

    const leftWrist: Vector2 = {
      x: 0.3 + lateralSway + Math.sin(elapsed * 1.0) * 0.15,
      y: 0.45 + rowPhase,
    };
    const rightWrist: Vector2 = {
      x: 0.7 + lateralSway + Math.sin(elapsed * 1.0 + Math.PI) * 0.15,
      y: 0.45 + rowPhase,
    };

    const landmarks: PoseLandmarks = {
      nose: { x: 0.5 + lateralSway, y: 0.15 - bounce },
      leftShoulder: { x: 0.4 + lateralSway, y: 0.3 - bounce },
      rightShoulder: { x: 0.6 + lateralSway, y: 0.3 - bounce },
      leftElbow: { x: 0.35 + lateralSway, y: 0.38 + rowPhase * 0.5 },
      rightElbow: { x: 0.65 + lateralSway, y: 0.38 + rowPhase * 0.5 },
      leftWrist: { x: leftWrist.x, y: leftWrist.y },
      rightWrist: { x: rightWrist.x, y: rightWrist.y },
      leftHip: { x: 0.45 + lateralSway, y: 0.55 - bounce },
      rightHip: { x: 0.55 + lateralSway, y: 0.55 - bounce },
      leftKnee: { x: 0.44, y: 0.72 },
      rightKnee: { x: 0.56, y: 0.72 },
      leftAnkle: { x: 0.44, y: 0.9 },
      rightAnkle: { x: 0.56, y: 0.9 },
    };

    const bodyCenter = computeBodyCenter(landmarks);
    const bodyVelocity = velocity(this.prevBodyCenter, bodyCenter, deltaMs);
    const leftWristVelocity = velocity(this.prevLeftWrist, leftWrist, deltaMs);
    const rightWristVelocity = velocity(this.prevRightWrist, rightWrist, deltaMs);

    const input: MotionInput = {
      timestamp,
      landmarks,
      bodyCenter,
      bodyVelocity,
      leftWrist,
      rightWrist,
      leftWristVelocity,
      rightWristVelocity,
      shoulderWidth: computeShoulderWidth(landmarks),
      hipHeight: computeHipHeight(landmarks),
      movementEnergy: Math.abs(rowPhase) + Math.abs(lateralSway) + bounce,
      confidence: 0.95,
      source: 'demo',
    };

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
