import type { MotionInput } from '../tracking/types';
import type { GameSession } from './GameDefinition';

const MAX_DELTA = 50;

export interface GameLoopCallbacks {
  onUpdate(input: MotionInput, deltaMs: number): void;
  onRender(ctx: CanvasRenderingContext2D, width: number, height: number): void;
}

export class GameLoop {
  private animId = 0;
  private running = false;
  private lastTime = 0;
  private session: GameSession | null = null;
  private getInput: () => MotionInput | null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private videoElement: HTMLVideoElement | null = null;

  constructor(getInput: () => MotionInput | null) {
    this.getInput = getInput;
  }

  setSession(session: GameSession): void {
    this.session = session;
  }

  setCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  setVideo(video: HTMLVideoElement | null): void {
    this.videoElement = video;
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
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = 0;
    }
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  pause(): void {
    this.running = false;
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = 0;
    }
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
    if (document.hidden) {
      this.pause();
    }
  };

  private tick = (): void => {
    if (!this.running) return;
    const now = performance.now();
    const rawDelta = now - this.lastTime;
    const deltaMs = Math.min(rawDelta, MAX_DELTA);
    this.lastTime = now;

    const input = this.getInput();
    if (input && this.session) {
      this.session.update(input, deltaMs);
    }

    if (this.ctx && this.canvas && this.session) {
      const rect = this.canvas.getBoundingClientRect();
      this.session.render(this.ctx, rect.width, rect.height);

      // Draw hand tracking indicators
      if (input) {
        this.drawTrackingDots(this.ctx, rect.width, rect.height, input);
      }
    }

    this.animId = requestAnimationFrame(this.tick);
  };

  private drawTrackingDots(ctx: CanvasRenderingContext2D, w: number, h: number, input: MotionInput): void {
    // Debug: always show tracking state
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(w - 220, h - 60, 210, 50);
    ctx.fillStyle = '#fff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`src: ${input.source} | conf: ${input.confidence.toFixed(2)}`, w - 210, h - 42);
    ctx.fillText(`L: ${input.leftWrist ? `${input.leftWrist.x.toFixed(2)},${input.leftWrist.y.toFixed(2)}` : 'none'} R: ${input.rightWrist ? `${input.rightWrist.x.toFixed(2)},${input.rightWrist.y.toFixed(2)}` : 'none'}`, w - 210, h - 22);

    if (input.source === 'demo') return;

    const drawHand = (x: number, y: number, color: string) => {
      ctx.beginPath();
      ctx.arc(x * w, y * h, 24, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x * w, y * h, 26, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    };

    if (input.leftWrist) drawHand(input.leftWrist.x, input.leftWrist.y, 'rgba(43, 127, 255, 0.7)');
    if (input.rightWrist) drawHand(input.rightWrist.x, input.rightWrist.y, 'rgba(243, 111, 86, 0.7)');

    ctx.beginPath();
    ctx.arc(input.bodyCenter.x * w, input.bodyCenter.y * h, 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 168, 115, 0.6)';
    ctx.fill();
  }
}
