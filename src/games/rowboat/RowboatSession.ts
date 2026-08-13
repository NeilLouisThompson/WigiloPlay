import type { MotionInput } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { DIFFICULTY_PARAMS, ROWBOAT_CONFIG } from './rowboatConfig';
import { getSuccessMessage } from '../../scoring/feedback';

export class RowboatSession implements GameSession {
  private config: GameSessionConfig;
  private state: GameState;
  private cameraActive: boolean;
  private boatX = 0.15; // 0 to 1, where 1 = finish line
  private sharkX = 0.02;
  private sharkSpeed: number;
  private elapsedMs = 0;
  private lastRowTime = 0;
  private wristHistory: number[] = [];
  private prevSmoothedY = 0.5;
  private rising = false;
  private localMin = 0.5;
  private localMax = 0.5;
  private threshold: number;
  private strokes = 0;
  private caught = false;
  private won = false;
  private rising_prev = false;
  private lastStrokeTime = 0;

  constructor(config: GameSessionConfig) {
    this.config = config;
    this.cameraActive = config.cameraActive;
    const params = DIFFICULTY_PARAMS[config.difficulty];
    this.threshold = params.threshold * ROWBOAT_CONFIG.cycleAmplitudeBase * 0.6;
    // Shark speed: cross the screen in ~duration seconds
    this.sharkSpeed = 1.35 / (config.durationMs / 1000);
    this.state = {
      status: 'idle',
      score: 0,
      progress: 0,
      timeRemainingMs: config.durationMs,
      custom: { strokes: 0, boatX: 0.15, sharkX: 0.02, caught: false, won: false },
    };
  }

  start(): void {
    this.state.status = 'running';
    this.elapsedMs = 0;
  }

  pause(): void { this.state.status = 'paused'; }
  resume(): void { this.state.status = 'running'; }
  stop(): void {
    this.state.status = 'finished';
    this.config.onFinish(this.state);
  }

  update(input: MotionInput, deltaMs: number): void {
    if (this.state.status !== 'running') return;

    this.elapsedMs += deltaMs;
    this.state.timeRemainingMs = Math.max(0, this.config.durationMs - this.elapsedMs);

    if (this.caught || this.won) {
      this.stop();
      return;
    }
    if (this.state.timeRemainingMs <= 0) {
      this.stop();
      return;
    }

    // Detect rowing strokes from wrist Y motion
    const lw = input.leftWrist;
    const rw = input.rightWrist;
    if (lw && rw) {
      const avgY = (lw.y + rw.y) / 2;
      this.wristHistory.push(avgY);
      if (this.wristHistory.length > 4) this.wristHistory.shift();
      const smoothedY = this.wristHistory.reduce((a, b) => a + b, 0) / this.wristHistory.length;

      const nowRising = smoothedY > this.prevSmoothedY;
      if (nowRising && !this.rising) {
        this.localMin = this.prevSmoothedY;
        this.rising = true;
      } else if (!nowRising && this.rising) {
        this.localMax = this.prevSmoothedY;
        this.rising = false;
        const amplitude = Math.abs(this.localMax - this.localMin);
        if (amplitude > this.threshold && this.elapsedMs - this.lastStrokeTime > 250) {
          this.registerStroke();
        }
      }
      this.prevSmoothedY = smoothedY;
    }

    // Boat gradually slows down (drag)
    // Each stroke gives a burst forward — see registerStroke
    // Shark advances constantly
    this.sharkX += this.sharkSpeed * deltaMs / 1000;

    // Check caught / won
    if (this.sharkX >= this.boatX - 0.02) {
      this.caught = true;
      this.config.onFeedback({ kind: 'info', message: 'The shark caught you!', timestamp: this.elapsedMs });
      this.stop();
      return;
    }
    if (this.boatX >= 0.95) {
      this.won = true;
      this.state.score += 500;
      this.config.onFeedback({ kind: 'milestone', message: 'YOU MADE IT! 🎉', timestamp: this.elapsedMs });
      this.stop();
      return;
    }

    this.state.progress = this.boatX;
    this.state.custom = {
      strokes: this.strokes,
      boatX: this.boatX,
      sharkX: this.sharkX,
      caught: this.caught,
      won: this.won,
    };
  }

  private registerStroke(): void {
    this.strokes++;
    this.lastStrokeTime = this.elapsedMs;
    // Each stroke pushes boat forward significantly
    this.boatX = Math.min(0.95, this.boatX + 0.045);
    this.state.score += 10;
    const event: ScoreEvent = { points: 10, reason: 'Row' };
    this.config.onScore(event);
    const feedback: FeedbackEvent = { kind: 'success', message: getSuccessMessage(), timestamp: this.elapsedMs };
    this.state.lastFeedback = feedback;
    this.config.onFeedback(feedback);
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const waterLine = height * 0.5;

    if (this.cameraActive) {
      ctx.clearRect(0, 0, width, height);
      // Faint water tint over camera
      ctx.fillStyle = 'rgba(41, 182, 246, 0.25)';
      ctx.fillRect(0, waterLine, width, height - waterLine);
    } else {
      // Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, waterLine);
      skyGrad.addColorStop(0, '#4FC3F7');
      skyGrad.addColorStop(1, '#B3E5FC');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, waterLine);
      // Water
      const waterGrad = ctx.createLinearGradient(0, waterLine, 0, height);
      waterGrad.addColorStop(0, '#29B6F6');
      waterGrad.addColorStop(1, '#01579B');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, waterLine, width, height - waterLine);
    }

    // Waves
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const baseY = waterLine + 25 + i * 30;
      for (let x = 0; x < width; x += 4) {
        const wave = Math.sin((x + this.elapsedMs * 0.15 + i * 50) * 0.025) * 5;
        if (x === 0) ctx.moveTo(x, baseY + wave);
        else ctx.lineTo(x, baseY + wave);
      }
      ctx.stroke();
    }

    // Finish line — flag on right
    const finishX = width * 0.95;
    ctx.fillStyle = '#FFD700';
    ctx.fillRect(finishX - 3, waterLine - 40, 6, 60);
    // Flag
    ctx.beginPath();
    ctx.moveTo(finishX, waterLine - 40);
    ctx.lineTo(finishX + 30, waterLine - 30);
    ctx.lineTo(finishX, waterLine - 20);
    ctx.closePath();
    ctx.fillStyle = '#E53935';
    ctx.fill();
    ctx.strokeStyle = '#B71C1C';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', finishX + 12, waterLine - 27);

    // Boat position
    const boatY = waterLine + 25 + Math.sin(this.elapsedMs * 0.004) * 4;
    const boatPx = this.boatX * width;

    // Boat hull
    ctx.beginPath();
    ctx.moveTo(boatPx - 40, boatY);
    ctx.quadraticCurveTo(boatPx - 45, boatY + 22, boatPx, boatY + 22);
    ctx.quadraticCurveTo(boatPx + 45, boatY + 22, boatPx + 40, boatY);
    ctx.closePath();
    ctx.fillStyle = '#5D4037';
    ctx.fill();
    ctx.strokeStyle = '#3E2723';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Duck captain
    const duckX = boatPx;
    const duckY = boatY - 15;
    ctx.beginPath();
    ctx.ellipse(duckX, duckY + 5, 13, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD54F';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(duckX, duckY - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF8F00';
    ctx.beginPath();
    ctx.ellipse(duckX + 6, duckY - 6, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#333';
    ctx.beginPath();
    ctx.arc(duckX + 2, duckY - 10, 2, 0, Math.PI * 2);
    ctx.fill();
    // Terrified expression when shark close
    const distance = this.boatX - this.sharkX;
    if (distance < 0.15) {
      // Sweat drop
      ctx.fillStyle = '#42A5F5';
      ctx.beginPath();
      ctx.ellipse(duckX - 8, duckY - 5, 2, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Oars (animated with rowing cycle)
    const oarAngle = this.rising ? -0.5 : 0.5;
    ctx.save();
    ctx.translate(boatPx - 25, boatY);
    ctx.rotate(oarAngle);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(-2.5, -25, 5, 55);
    ctx.restore();
    ctx.save();
    ctx.translate(boatPx + 25, boatY);
    ctx.rotate(-oarAngle);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(-2.5, -25, 5, 55);
    ctx.restore();

    // SHARK — the threat behind you
    const sharkPx = this.sharkX * width;
    const sharkY = waterLine + 40;
    // Body
    ctx.beginPath();
    ctx.moveTo(sharkPx - 60, sharkY);
    ctx.quadraticCurveTo(sharkPx - 20, sharkY - 20, sharkPx + 10, sharkY - 5);
    ctx.quadraticCurveTo(sharkPx + 25, sharkY, sharkPx + 10, sharkY + 5);
    ctx.quadraticCurveTo(sharkPx - 20, sharkY + 20, sharkPx - 60, sharkY);
    ctx.closePath();
    ctx.fillStyle = '#455A64';
    ctx.fill();
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Fin
    ctx.beginPath();
    ctx.moveTo(sharkPx - 20, sharkY - 15);
    ctx.lineTo(sharkPx - 10, sharkY - 30);
    ctx.lineTo(sharkPx, sharkY - 12);
    ctx.closePath();
    ctx.fillStyle = '#37474F';
    ctx.fill();
    ctx.stroke();
    // Eye
    ctx.beginPath();
    ctx.arc(sharkPx + 5, sharkY - 3, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sharkPx + 6, sharkY - 3, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#000';
    ctx.fill();
    // Teeth
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(sharkPx + 20 - i * 4, sharkY);
      ctx.lineTo(sharkPx + 22 - i * 4, sharkY + 6);
      ctx.lineTo(sharkPx + 24 - i * 4, sharkY);
      ctx.closePath();
      ctx.fill();
    }
    // Danger warning if shark close
    if (distance < 0.2) {
      const flash = Math.sin(this.elapsedMs * 0.02) > 0 ? 1 : 0;
      ctx.fillStyle = `rgba(255,0,0,${flash * 0.15})`;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = flash ? '#fff' : '#E53935';
      ctx.font = 'bold 42px system-ui';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 6;
      ctx.fillText('ROW FASTER!', width / 2, height * 0.15);
      ctx.shadowBlur = 0;
    }

    // Progress bar top
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(width * 0.1, 12, width * 0.8, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(width * 0.1, 12, width * 0.8, 20);
    // Boat marker
    ctx.fillStyle = '#FFD54F';
    ctx.fillRect(width * 0.1 + width * 0.8 * this.boatX, 12, 4, 20);
    // Shark marker
    ctx.fillStyle = '#455A64';
    ctx.fillRect(width * 0.1 + width * 0.8 * this.sharkX, 12, 4, 20);

    // Won / caught text
    if (this.won) {
      ctx.fillStyle = 'rgba(0,150,0,0.7)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 60px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('YOU WON! 🎉', width / 2, height / 2);
    } else if (this.caught) {
      ctx.fillStyle = 'rgba(150,0,0,0.7)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 60px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('CAUGHT! 🦈', width / 2, height / 2);
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
