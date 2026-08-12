import type { MotionInput } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { DIFFICULTY_PARAMS, ROWBOAT_CONFIG } from './rowboatConfig';
import { getSuccessMessage, getEncourageMessage } from '../../scoring/feedback';

interface Star {
  distance: number;
  collected: boolean;
}

export class RowboatSession implements GameSession {
  private config: GameSessionConfig;
  private state: GameState;
  private avgWristYHistory: number[] = [];
  private lastCycleTime = 0;
  private cycleIntervals: number[] = [];
  private distanceTravelled = 0;
  private targetDistance = 100;
  private stars: Star[] = [];
  private nextStarSpawn = ROWBOAT_CONFIG.starSpawnInterval;
  private elapsedMs = 0;
  private threshold: number;
  private speed: number;
  private prevSmoothedY = 0.5;
  private localMin = 0.5;
  private localMax = 0.5;
  private rising = false;
  private cameraActive: boolean;

  constructor(config: GameSessionConfig) {
    this.config = config;
    this.cameraActive = config.cameraActive;
    const params = DIFFICULTY_PARAMS[config.difficulty];
    this.threshold = params.threshold * ROWBOAT_CONFIG.cycleAmplitudeBase;
    this.speed = params.speed;
    this.state = {
      status: 'idle',
      score: 0,
      progress: 0,
      timeRemainingMs: config.durationMs,
      custom: { strokes: 0, boatX: 0.1 },
    };
  }

  start(): void {
    this.state.status = 'running';
    this.elapsedMs = 0;
  }

  pause(): void {
    this.state.status = 'paused';
  }

  resume(): void {
    this.state.status = 'running';
  }

  stop(): void {
    this.state.status = 'finished';
    this.config.onFinish(this.state);
  }

  update(input: MotionInput, deltaMs: number): void {
    if (this.state.status !== 'running') return;

    this.elapsedMs += deltaMs;
    this.state.timeRemainingMs = Math.max(0, this.config.durationMs - this.elapsedMs);

    if (this.state.timeRemainingMs <= 0) {
      this.stop();
      return;
    }

    // Compute average wrist Y
    const lw = input.leftWrist ?? input.landmarks.leftWrist;
    const rw = input.rightWrist ?? input.landmarks.rightWrist;
    if (!lw || !rw) return;
    const avgWristY = (lw.y + rw.y) / 2;

    this.avgWristYHistory.push(avgWristY);
    if (this.avgWristYHistory.length > 5) this.avgWristYHistory.shift();

    // Smoothed wrist Y signal
    const smoothedY = this.avgWristYHistory.reduce((a, b) => a + b, 0) / this.avgWristYHistory.length;

    // Detect direction changes using smoothed signal
    const nowRising = smoothedY > this.prevSmoothedY;
    const now = this.elapsedMs;

    if (nowRising && !this.rising) {
      // Direction changed: was falling, now rising → local minimum found
      this.localMin = this.prevSmoothedY;
      this.rising = true;
    } else if (!nowRising && this.rising) {
      // Direction changed: was rising, now falling → local maximum found
      this.localMax = this.prevSmoothedY;
      this.rising = false;

      // A full cycle: check amplitude between last min and max
      const amplitude = Math.abs(this.localMax - this.localMin);
      if (amplitude > this.threshold && now - this.lastCycleTime >= ROWBOAT_CONFIG.cooldownMs) {
        this.completeCycle(now);
      }
    }

    this.prevSmoothedY = smoothedY;

    // Move boat
    this.distanceTravelled += this.speed * deltaMs * 0.001;
    this.state.progress = Math.min(1, this.distanceTravelled / this.targetDistance);
    this.state.custom = { ...this.state.custom, boatX: this.state.progress };

    // Star spawning
    this.nextStarSpawn -= deltaMs;
    if (this.nextStarSpawn <= 0) {
      this.stars.push({ distance: this.distanceTravelled + 10, collected: false });
      this.nextStarSpawn = ROWBOAT_CONFIG.starSpawnInterval;
    }

    // Star collection
    for (const star of this.stars) {
      if (!star.collected && this.distanceTravelled >= star.distance) {
        star.collected = true;
        this.addScore(ROWBOAT_CONFIG.starPoints, 'Star collected');
      }
    }
  }

  private completeCycle(now: number): void {
    const interval = now - this.lastCycleTime;
    this.lastCycleTime = now;

    this.addScore(ROWBOAT_CONFIG.pointsPerCycle, 'Rowing stroke');

    // Check rhythm bonus
    if (this.cycleIntervals.length > 0) {
      const lastInterval = this.cycleIntervals[this.cycleIntervals.length - 1];
      const diff = Math.abs(interval - lastInterval) / lastInterval;
      if (diff <= ROWBOAT_CONFIG.rhythmTolerancePct) {
        this.addScore(ROWBOAT_CONFIG.rhythmBonus, 'Rhythm bonus');
      }
    }
    this.cycleIntervals.push(interval);
    if (this.cycleIntervals.length > 5) this.cycleIntervals.shift();

    const strokes = (this.state.custom['strokes'] as number) + 1;
    this.state.custom = { ...this.state.custom, strokes };

    const feedback: FeedbackEvent = {
      kind: 'success',
      message: getSuccessMessage(),
      timestamp: now,
    };
    this.state.lastFeedback = feedback;
    this.config.onFeedback(feedback);
  }

  private addScore(points: number, reason: string): void {
    this.state.score += points;
    const event: ScoreEvent = { points, reason };
    this.config.onScore(event);
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const scroll = this.distanceTravelled * 8;
    const waterLine = height * 0.55;

    if (this.cameraActive) {
      // EyeToy mode: semi-transparent overlay on camera feed
      ctx.fillStyle = 'rgba(79, 195, 247, 0.25)';
      ctx.fillRect(0, 0, width, waterLine);
      ctx.fillStyle = 'rgba(41, 182, 246, 0.35)';
      ctx.fillRect(0, waterLine, width, height - waterLine);
    } else {
      // Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, waterLine);
      skyGrad.addColorStop(0, '#4FC3F7');
      skyGrad.addColorStop(1, '#B3E5FC');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, waterLine);
    }

    // Clouds
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 3; i++) {
      const cx = ((i * 300 + 100 - scroll * 0.1) % (width + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(cx, height * 0.1 + i * 15, 45, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sun
    ctx.beginPath();
    ctx.arc(width * 0.85, height * 0.1, 35, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD93D';
    ctx.fill();

    // Hills
    ctx.beginPath();
    ctx.moveTo(0, waterLine);
    for (let x = 0; x < width; x += 3) {
      const y = waterLine - 25 + Math.sin((x + scroll * 0.2) * 0.008) * 20;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, waterLine);
    ctx.closePath();
    ctx.fillStyle = '#66BB6A';
    ctx.fill();

    // Water
    const waterGrad = ctx.createLinearGradient(0, waterLine, 0, height);
    waterGrad.addColorStop(0, '#29B6F6');
    waterGrad.addColorStop(1, '#01579B');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, waterLine, width, height - waterLine);

    // Waves
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      const baseY = waterLine + 20 + i * 25;
      for (let x = 0; x < width; x += 3) {
        const wave = Math.sin((x + scroll + i * 60 + this.elapsedMs * 0.002) * 0.025) * 4;
        if (x === 0) ctx.moveTo(x, baseY + wave); else ctx.lineTo(x, baseY + wave);
      }
      ctx.stroke();
    }

    // Boat
    const boatX = width * 0.35;
    const boatY = waterLine + 12 + Math.sin(this.elapsedMs * 0.003) * 3;

    // Hull
    ctx.beginPath();
    ctx.moveTo(boatX - 50, boatY);
    ctx.quadraticCurveTo(boatX - 55, boatY + 25, boatX, boatY + 25);
    ctx.quadraticCurveTo(boatX + 55, boatY + 25, boatX + 50, boatY);
    ctx.closePath();
    ctx.fillStyle = '#5D4037';
    ctx.fill();
    ctx.strokeStyle = '#3E2723';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Otter in the boat
    const otterX = boatX;
    const otterY = boatY - 20;
    // Body
    ctx.beginPath();
    ctx.ellipse(otterX, otterY + 8, 16, 20, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#795548';
    ctx.fill();
    // Belly
    ctx.beginPath();
    ctx.ellipse(otterX, otterY + 12, 10, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#D7CCC8';
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(otterX, otterY - 10, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#795548';
    ctx.fill();
    // Face
    ctx.beginPath();
    ctx.ellipse(otterX, otterY - 7, 9, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#BCAAA4';
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#1B0000';
    ctx.beginPath();
    ctx.arc(otterX - 4, otterY - 12, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(otterX + 4, otterY - 12, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Nose
    ctx.beginPath();
    ctx.ellipse(otterX, otterY - 6, 3, 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3E2723';
    ctx.fill();
    // Smile
    ctx.beginPath();
    ctx.arc(otterX, otterY - 3, 4, 0.1, Math.PI - 0.1);
    ctx.strokeStyle = '#3E2723';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Oars
    const oarAngle = this.rising ? -0.35 : 0.35;
    ctx.save();
    ctx.translate(boatX - 28, boatY);
    ctx.rotate(oarAngle);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(-2.5, -30, 5, 60);
    ctx.restore();
    ctx.save();
    ctx.translate(boatX + 28, boatY);
    ctx.rotate(-oarAngle);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(-2.5, -30, 5, 60);
    ctx.restore();

    // Stars ahead
    for (const star of this.stars) {
      if (star.collected) continue;
      const sx = boatX + (star.distance - this.distanceTravelled) * 25;
      if (sx > 0 && sx < width) {
        ctx.beginPath();
        ctx.arc(sx, waterLine - 15, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#FFD700';
        ctx.fill();
        ctx.font = '14px system-ui';
        ctx.fillStyle = '#FFA000';
        ctx.textAlign = 'center';
        ctx.fillText('⭐', sx, waterLine - 11);
      }
    }

    // Encourage text
    if (this.elapsedMs > 3000 && (this.state.custom['strokes'] as number) === 0) {
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 22px system-ui';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 3;
      ctx.fillText('Row your arms! 🚣', width / 2, height * 0.25);
      ctx.shadowBlur = 0;
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
