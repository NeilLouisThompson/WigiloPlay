import type { MotionInput, Vector2, PoseLandmarks } from '../types';
import type { MotionInputSource } from './MotionInputSource';

const THRESHOLD = 40;

export class FrameDiffMotionSource implements MotionInputSource {
  readonly kind = 'camera' as const;
  private listeners: Set<(input: MotionInput) => void> = new Set();
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private offscreen: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;
  private prevData: Uint8ClampedArray | null = null;
  private running = false;
  private animId = 0;
  private prevBody: Vector2 = { x: 0.5, y: 0.5 };
  private prevLeft: Vector2 = { x: 0.3, y: 0.5 };
  private prevRight: Vector2 = { x: 0.7, y: 0.5 };
  private prevTime = 0;
  private w = 160;
  private h = 120;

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
    // Use a tiny canvas for fast pixel reads
    this.w = 160;
    this.h = 120;
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = this.w;
    this.offscreen.height = this.h;
    this.offCtx = this.offscreen.getContext('2d', { willReadFrequently: true })!;
    this.running = true;
    this.prevTime = performance.now();
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.animId) cancelAnimationFrame(this.animId);
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) { this.video.srcObject = null; this.video = null; }
  }

  subscribe(listener: (input: MotionInput) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  getStream(): MediaStream | null { return this.stream; }

  private tick = (): void => {
    if (!this.running) return;
    this.animId = requestAnimationFrame(this.tick);
    if (!this.video || !this.offCtx) return;

    const now = performance.now();
    const dt = now - this.prevTime;
    this.prevTime = now;

    // Draw mirrored video onto tiny offscreen canvas
    this.offCtx.save();
    this.offCtx.translate(this.w, 0);
    this.offCtx.scale(-1, 1);
    this.offCtx.drawImage(this.video, 0, 0, this.w, this.h);
    this.offCtx.restore();

    const imgData = this.offCtx.getImageData(0, 0, this.w, this.h);
    const curr = imgData.data;

    if (!this.prevData) {
      this.prevData = new Uint8ClampedArray(curr);
      return;
    }

    // Compare frames — find motion blobs
    let sumX = 0, sumY = 0, count = 0;
    let lx = 0, ly = 0, lc = 0;
    let rx = 0, ry = 0, rc = 0;
    const halfW = this.w / 2;

    for (let y = 0; y < this.h; y += 2) {
      for (let x = 0; x < this.w; x += 2) {
        const i = (y * this.w + x) * 4;
        const d = Math.abs(curr[i] - this.prevData[i])
                + Math.abs(curr[i+1] - this.prevData[i+1])
                + Math.abs(curr[i+2] - this.prevData[i+2]);
        if (d > THRESHOLD) {
          const nx = x / this.w;
          const ny = y / this.h;
          sumX += nx; sumY += ny; count++;
          if (x < halfW) { lx += nx; ly += ny; lc++; }
          else { rx += nx; ry += ny; rc++; }
        }
      }
    }

    // Store current frame for next comparison
    this.prevData.set(curr);

    const body: Vector2 = count > 5
      ? { x: sumX / count, y: sumY / count }
      : this.prevBody;

    const left: Vector2 = lc > 3
      ? { x: lx / lc, y: ly / lc }
      : this.prevLeft;

    const right: Vector2 = rc > 3
      ? { x: rx / rc, y: ry / rc }
      : this.prevRight;

    const energy = count / ((this.w / 2) * (this.h / 2));
    const conf = Math.min(1, count / 100);

    const landmarks: PoseLandmarks = {
      leftWrist: { x: left.x, y: left.y },
      rightWrist: { x: right.x, y: right.y },
      leftShoulder: { x: body.x - 0.1, y: body.y - 0.15 },
      rightShoulder: { x: body.x + 0.1, y: body.y - 0.15 },
      leftHip: { x: body.x - 0.05, y: body.y + 0.1 },
      rightHip: { x: body.x + 0.05, y: body.y + 0.1 },
    };

    const vel = (a: Vector2, b: Vector2): Vector2 =>
      dt > 0 ? { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt } : { x: 0, y: 0 };

    const input: MotionInput = {
      timestamp: now,
      landmarks,
      bodyCenter: body,
      bodyVelocity: vel(this.prevBody, body),
      leftWrist: left,
      rightWrist: right,
      leftWristVelocity: vel(this.prevLeft, left),
      rightWristVelocity: vel(this.prevRight, right),
      shoulderWidth: Math.abs(right.x - left.x),
      hipHeight: body.y,
      movementEnergy: energy,
      confidence: conf,
      source: 'camera',
    };

    this.prevBody = body;
    this.prevLeft = left;
    this.prevRight = right;

    for (const fn of this.listeners) fn(input);
  };
}
