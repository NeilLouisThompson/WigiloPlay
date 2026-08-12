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
      // Draw mirrored camera feed as background (EyeToy style)
      if (this.videoElement && this.videoElement.readyState >= 2) {
        this.ctx.save();
        this.ctx.translate(rect.width, 0);
        this.ctx.scale(-1, 1);
        this.ctx.drawImage(this.videoElement, 0, 0, rect.width, rect.height);
        this.ctx.restore();
      }
      this.session.render(this.ctx, rect.width, rect.height);
    }

    this.animId = requestAnimationFrame(this.tick);
  };
}
