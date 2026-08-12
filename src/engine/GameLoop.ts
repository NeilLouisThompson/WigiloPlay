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
  private leftTrail: Vector2[] = [];
  private rightTrail: Vector2[] = [];
  private DW = 160;
  private DH = 120;

  // 2-player mode: player 1 = left half, player 2 = right half
  private twoPlayerMode = false;
  private p1Score = 0;
  private p2Score = 0;
  private p1Energy = 0;
  private p2Energy = 0;

  enableTwoPlayer(): void { this.twoPlayerMode = true; }
  isTwoPlayer(): boolean { return this.twoPlayerMode; }
  getP1Energy(): number { return this.p1Energy; }
  getP2Energy(): number { return this.p2Energy; }
  addP1Score(pts: number): void { this.p1Score += pts; }
  addP2Score(pts: number): void { this.p2Score += pts; }
  getP1Score(): number { return this.p1Score; }
  getP2Score(): number { return this.p2Score; }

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
      if (input) this.drawEffects(this.ctx, rect.width, rect.height, input);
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

    // Track per-player energy in 2-player mode
    this.p1Energy = lc / ((this.DW/2) * (this.DH/2));
    this.p2Energy = rc / ((this.DW/2) * (this.DH/2));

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

    // Update hand trails
    this.leftTrail.push({ x: left.x, y: left.y });
    if (this.leftTrail.length > 12) this.leftTrail.shift();
    this.rightTrail.push({ x: right.x, y: right.y });
    if (this.rightTrail.length > 12) this.rightTrail.shift();
  }

  private drawEffects(ctx: CanvasRenderingContext2D, w: number, h: number, input: MotionInput): void {
    if (input.source === 'demo') return;

    // 2-player mode: draw vertical divider
    if (this.twoPlayerMode) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.restore();

      // Player labels
      ctx.font = 'bold 20px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(43, 127, 255, 0.9)';
      ctx.fillText('P1', w * 0.25, 30);
      ctx.fillStyle = 'rgba(243, 111, 86, 0.9)';
      ctx.fillText('P2', w * 0.75, 30);
    }

    // Glowing rainbow trails behind each hand — in 2-player mode, left=P1, right=P2
    const p1Hue = 210; // blue
    const p2Hue = this.twoPlayerMode ? 20 : 20; // orange

    const drawTrail = (trail: Vector2[], hue: number) => {
      if (trail.length < 2) return;
      for (let i = 1; i < trail.length; i++) {
        const t = i / trail.length;
        const p = trail[i];
        const prev = trail[i - 1];
        ctx.beginPath();
        ctx.moveTo(prev.x * w, prev.y * h);
        ctx.lineTo(p.x * w, p.y * h);
        ctx.strokeStyle = `hsla(${hue}, 90%, 65%, ${t * 0.7})`;
        ctx.lineWidth = 4 + t * 12;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    };
    drawTrail(this.leftTrail, p1Hue);
    drawTrail(this.rightTrail, p2Hue);

    // Hand tips — glowing circles with pulse
    const pulse = 1 + Math.sin(input.timestamp * 0.008) * 0.15;
    const drawHand = (v: Vector2, hue: number) => {
      const x = v.x * w, y = v.y * h;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, 45 * pulse);
      grad.addColorStop(0, `hsla(${hue}, 90%, 65%, 0.6)`);
      grad.addColorStop(1, `hsla(${hue}, 90%, 65%, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, 45 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue}, 90%, 60%)`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 6, y - 6, 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fill();
    };
    if (input.leftWrist) drawHand(input.leftWrist, p1Hue);
    if (input.rightWrist) drawHand(input.rightWrist, p2Hue);
  }
}
