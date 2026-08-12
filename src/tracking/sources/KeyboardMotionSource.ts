import type { MotionInput, Vector2, PoseLandmarks } from '../types';
import type { MotionInputSource } from './MotionInputSource';
import { computeBodyCenter, computeShoulderWidth, computeHipHeight, velocity } from '../MotionFeatures';

export class KeyboardMotionSource implements MotionInputSource {
  readonly kind = 'keyboard' as const;
  private listeners: Set<(input: MotionInput) => void> = new Set();
  private animId = 0;
  private running = false;
  private keys: Set<string> = new Set();
  private bodyX = 0.5;
  private bodyY = 0.5;
  private leftWristX = 0.35;
  private rightWristX = 0.65;
  private jumpVelocity = 0;
  private prevBodyCenter: Vector2 = { x: 0.5, y: 0.5 };
  private prevLeftWrist: Vector2 = { x: 0.35, y: 0.45 };
  private prevRightWrist: Vector2 = { x: 0.65, y: 0.45 };
  private prevTimestamp = 0;

  private onKeyDown = (e: KeyboardEvent): void => { this.keys.add(e.key); };
  private onKeyUp = (e: KeyboardEvent): void => { this.keys.delete(e.key); };

  async start(): Promise<void> {
    this.running = true;
    this.prevTimestamp = performance.now();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = 0;
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.keys.clear();
  }

  subscribe(listener: (input: MotionInput) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private tick = (): void => {
    if (!this.running) return;
    const timestamp = performance.now();
    const deltaMs = timestamp - this.prevTimestamp;
    const dt = deltaMs / 1000;

    const moveSpeed = 0.5;
    if (this.keys.has('ArrowLeft')) this.bodyX -= moveSpeed * dt;
    if (this.keys.has('ArrowRight')) this.bodyX += moveSpeed * dt;
    if (this.keys.has('ArrowUp')) this.bodyY -= moveSpeed * dt;
    if (this.keys.has('ArrowDown')) this.bodyY += moveSpeed * dt;

    // Wrist sweeps
    if (this.keys.has('a') || this.keys.has('A')) {
      this.leftWristX -= moveSpeed * dt;
      this.rightWristX -= moveSpeed * dt;
    }
    if (this.keys.has('d') || this.keys.has('D')) {
      this.leftWristX += moveSpeed * dt;
      this.rightWristX += moveSpeed * dt;
    }

    // Jump
    if (this.keys.has(' ') && this.jumpVelocity === 0) {
      this.jumpVelocity = -0.8;
    }
    this.bodyY += this.jumpVelocity * dt;
    this.jumpVelocity += 2.0 * dt;
    if (this.bodyY >= 0.5) {
      this.bodyY = 0.5;
      this.jumpVelocity = 0;
    }

    // Clamp
    this.bodyX = Math.max(0.1, Math.min(0.9, this.bodyX));
    this.bodyY = Math.max(0.1, Math.min(0.9, this.bodyY));
    this.leftWristX = Math.max(0.05, Math.min(0.95, this.leftWristX));
    this.rightWristX = Math.max(0.05, Math.min(0.95, this.rightWristX));

    const wristY = 0.45 + (this.bodyY - 0.5);
    const leftWrist: Vector2 = { x: this.leftWristX, y: wristY };
    const rightWrist: Vector2 = { x: this.rightWristX, y: wristY };

    const landmarks: PoseLandmarks = {
      nose: { x: this.bodyX, y: this.bodyY - 0.35 },
      leftShoulder: { x: this.bodyX - 0.1, y: this.bodyY - 0.2 },
      rightShoulder: { x: this.bodyX + 0.1, y: this.bodyY - 0.2 },
      leftElbow: { x: this.leftWristX + 0.03, y: wristY - 0.07 },
      rightElbow: { x: this.rightWristX - 0.03, y: wristY - 0.07 },
      leftWrist: { x: leftWrist.x, y: leftWrist.y },
      rightWrist: { x: rightWrist.x, y: rightWrist.y },
      leftHip: { x: this.bodyX - 0.05, y: this.bodyY + 0.05 },
      rightHip: { x: this.bodyX + 0.05, y: this.bodyY + 0.05 },
      leftKnee: { x: this.bodyX - 0.04, y: this.bodyY + 0.22 },
      rightKnee: { x: this.bodyX + 0.04, y: this.bodyY + 0.22 },
      leftAnkle: { x: this.bodyX - 0.04, y: this.bodyY + 0.4 },
      rightAnkle: { x: this.bodyX + 0.04, y: this.bodyY + 0.4 },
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
      movementEnergy: Math.abs(bodyVelocity.x) + Math.abs(bodyVelocity.y),
      confidence: 1.0,
      source: 'keyboard',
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
