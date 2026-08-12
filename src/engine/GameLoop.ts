import type { MotionInput, Vector2, PoseLandmarks } from '../tracking/types';
import type { GameSession } from './GameDefinition';

const MAX_DELTA = 50;
const DIFF_THRESH = 30;
const SMOOTH = 0.82;
const MIN_MOTION = 15;

export class GameLoop {
  private animId = 0;
  private running = false;
  private lastTime = 0;
  private session: GameSession | null = null;
  private getInput: () => MotionInput | null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  // Built-in motion detection from video
  private videoEl: HTMLVideoElement | null = null;
  private diffCanvas: HTMLCanvasElement | null = null;
  private diffCtx: CanvasRenderingContext2D | null = null;
  private prevPixels: Uint8ClampedArray | null = null;
  private motionInput: MotionInput | null = null;
  private prevBody: Vector2 = { x: 0.5, y: 0.5 };
  private prevLeft: Vector2 = { x: 0.3, y: 0.5 };
  private prevRight: Vector2 = { x: 0.7, y: 0.5 };
  private DW = 160;
  private DH = 120;

  constructor(getInput: () => MotionInput | null) {
    this.getInput = getInput;
  }

  setSession(session: GameSession): void { this.session = session; }

  setCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  enableVideoDetection(video: HTMLVideoElement): void {
    this.videoEl = video;
    this.diffCanvas = document.createElement('canvas');
    this.diffCanvas.width = this.DW;
    this.diffCanvas.height = this.DH;
    this.diffCtx = this.diffCanvas.getContext('2d', { willReadFrequently: true });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.animId) { cancelAnimationFrame(this.animId); this.animId = 0; }
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  pause(): void {
    this.running = false;
    if (this.animId) { cancelAnimationFrame(this.animId); this.animId = 0; }
    this.session?.pause();
  }

  resume(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.session?.resume();
    this.tick();
  }

  private handleVisibility = (): void => {
    if (document.hidden) this.pause();
  };

  private tick = (): void => {
    if (!this.running) return;
    this.animId = requestAnimationFrame(this.tick);

    const now = performance.now();
    const deltaMs = Math.min(now - this.lastTime, MAX_DELTA);
    this.lastTime = now;

    // Get input: either from built-in video detection or from external source
    if (this.videoEl && this.diffCtx) {
      this.detectMotion(now, deltaMs);
    }
    const input = this.motionInput ?? this.getInput();

    if (input && this.session) {
      this.session.update(input, deltaMs);
    }

    if (this.ctx && this.canvas && this.session) {
      const rect = this.canvas.getBoundingClientRect();
      this.session.render(this.ctx, rect.width, rect.height);
      if (input) this.drawDebug(this.ctx, rect.width, rect.height, input);
    }
  };

  private detectMotion(now: number, dt: number): void {
    const video = this.videoEl!;
    const ctx = this.diffCtx!;
    if (video.readyState < 2) return;

    // Draw mirrored video at low res
    ctx.save();
    ctx.translate(this.DW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, this.DW, this.DH);
    ctx.restore();

    const frame = ctx.getImageData(0, 0, this.DW, this.DH);
    const px = frame.data;

    if (!this.prevPixels) {
      this.prevPixels = new Uint8ClampedArray(px);
      return;
    }

    let sx = 0, sy = 0, sc = 0;
    let lx = 0, ly = 0, lc = 0;
    let rx = 0, ry = 0, rc = 0;
    const hw = this.DW / 2;

    for (let y = 0; y < this.DH; y += 2) {
      for (let x = 0; x < this.DW; x += 2) {
        const i = (y * this.DW + x) * 4;
        const d = Math.abs(px[i] - this.prevPixels[i])
                + Math.abs(px[i+1] - this.prevPixels[i+1])
                + Math.abs(px[i+2] - this.prevPixels[i+2]);
        if (d > DIFF_THRESH) {
          const nx = x / this.DW;
          const ny = y / this.DH;
          sx += nx; sy += ny; sc++;
          if (x < hw) { lx += nx; ly += ny; lc++; }
          else { rx += nx; ry += ny; rc++; }
        }
      }
    }

    this.prevPixels.set(px);

    // Only update tracked position when enough motion — smooth heavily to reduce jitter
    const smooth = (prev: Vector2, next: Vector2): Vector2 => ({
      x: SMOOTH * prev.x + (1 - SMOOTH) * next.x,
      y: SMOOTH * prev.y + (1 - SMOOTH) * next.y,
    });

    const body: Vector2 = sc > MIN_MOTION
      ? smooth(this.prevBody, { x: sx/sc, y: sy/sc })
      : this.prevBody;
    const left: Vector2 = lc > MIN_MOTION / 2
      ? smooth(this.prevLeft, { x: lx/lc, y: ly/lc })
      : this.prevLeft;
    const right: Vector2 = rc > MIN_MOTION / 2
      ? smooth(this.prevRight, { x: rx/rc, y: ry/rc })
      : this.prevRight;
    const energy = sc / ((this.DW/2) * (this.DH/2));

    const landmarks: PoseLandmarks = {
      leftWrist: { x: left.x, y: left.y },
      rightWrist: { x: right.x, y: right.y },
      leftShoulder: { x: body.x - 0.1, y: body.y - 0.15 },
      rightShoulder: { x: body.x + 0.1, y: body.y - 0.15 },
      leftHip: { x: body.x - 0.05, y: body.y + 0.1 },
      rightHip: { x: body.x + 0.05, y: body.y + 0.1 },
    };

    const vel = (a: Vector2, b: Vector2): Vector2 =>
      dt > 0 ? { x: (b.x-a.x)/dt, y: (b.y-a.y)/dt } : { x: 0, y: 0 };

    this.motionInput = {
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
      confidence: Math.min(1, sc / 100),
      source: 'camera',
    };

    this.prevBody = body;
    this.prevLeft = left;
    this.prevRight = right;
  }

  private drawDebug(ctx: CanvasRenderingContext2D, w: number, h: number, input: MotionInput): void {
    // TEST: draw the actual video element directly onto game canvas
    if (this.videoEl && this.videoEl.readyState >= 2) {
      ctx.save();
      ctx.translate(8 + 160, 8);
      ctx.scale(-1, 1);
      ctx.drawImage(this.videoEl, 0, 0, 160, 120);
      ctx.restore();
      ctx.strokeStyle = 'red';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, 160, 120);
      ctx.fillStyle = 'red';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`VIDEO (rs=${this.videoEl.readyState}, ${this.videoEl.videoWidth}x${this.videoEl.videoHeight})`, 12, 22);
    } else {
      ctx.fillStyle = 'red';
      ctx.font = '12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`NO VIDEO: ${this.videoEl ? `rs=${this.videoEl.readyState}` : 'null'}`, 12, 40);
    }

    // Show offscreen diff canvas
    if (this.diffCanvas) {
      ctx.drawImage(this.diffCanvas, 8, 140, 160, 120);
      ctx.strokeStyle = '#0f0';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 140, 160, 120);
      ctx.fillStyle = '#0f0';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('OFFSCREEN COPY:', 12, 156);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(w - 260, h - 55, 250, 45);
    ctx.fillStyle = '#0f0';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${input.source} conf:${input.confidence.toFixed(2)} energy:${input.movementEnergy.toFixed(3)}`, w - 255, h - 38);
    ctx.fillText(`L(${input.leftWrist?.x.toFixed(2)},${input.leftWrist?.y.toFixed(2)}) R(${input.rightWrist?.x.toFixed(2)},${input.rightWrist?.y.toFixed(2)})`, w - 255, h - 20);

    if (input.source === 'demo') return;

    // Draw hand blobs
    if (input.leftWrist) {
      ctx.beginPath();
      ctx.arc(input.leftWrist.x * w, input.leftWrist.y * h, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(43, 127, 255, 0.6)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (input.rightWrist) {
      ctx.beginPath();
      ctx.arc(input.rightWrist.x * w, input.rightWrist.y * h, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(243, 111, 86, 0.6)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(input.bodyCenter.x * w, input.bodyCenter.y * h, 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 168, 115, 0.6)';
    ctx.fill();
  }
}
