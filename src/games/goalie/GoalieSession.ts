import type { MotionInput } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { GOALIE_CONFIG, GOALIE_DIFFICULTY } from './goalieConfig';
import { getSuccessMessage, getEncourageMessage } from '../../scoring/feedback';

interface Ball {
  lane: number;
  progress: number; // 0 at top, 1 at goal line
  saved: boolean;
  missed: boolean;
}

export class GoalieSession implements GameSession {
  private config: GameSessionConfig;
  private state: GameState;
  private cameraActive: boolean;
  private balls: Ball[] = [];
  private elapsedMs = 0;
  private nextSpawnMs = 1500;
  private spawnTimer = 0;
  private goalieX = 0.5;
  private travelMs: number;
  private tolerance: number;
  private saves = 0;
  private misses = 0;

  constructor(config: GameSessionConfig) {
    this.config = config;
    this.cameraActive = config.cameraActive;
    const params = GOALIE_DIFFICULTY[config.difficulty];
    this.travelMs = params.travelMs;
    this.tolerance = params.tolerance;
    this.state = {
      status: 'idle',
      score: 0,
      progress: 0,
      timeRemainingMs: config.durationMs,
      custom: { saves: 0, misses: 0 },
    };
  }

  start(): void {
    this.state.status = 'running';
    this.elapsedMs = 0;
    this.spawnBall();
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

    if (this.state.timeRemainingMs <= 0) {
      this.stop();
      return;
    }

    // Mirror goalie position from body center
    this.goalieX = 1 - input.bodyCenter.x;

    // Spawn new balls
    this.spawnTimer += deltaMs;
    if (this.spawnTimer >= this.nextSpawnMs) {
      this.spawnBall();
      this.spawnTimer = 0;
      this.nextSpawnMs = 1500 + Math.random() * 1000;
    }

    // Update balls
    const goalieHalfWidth = (GOALIE_CONFIG.goalieWidthBase * this.tolerance) / 2;
    const wristPositions = [input.leftWrist, input.rightWrist].filter(Boolean);

    for (const ball of this.balls) {
      if (ball.saved || ball.missed) continue;
      ball.progress += deltaMs / this.travelMs;

      if (ball.progress >= 1) {
        // Check save
        const ballX = this.getLaneX(ball.lane);
        const goalieLeft = this.goalieX - goalieHalfWidth;
        const goalieRight = this.goalieX + goalieHalfWidth;

        let saved = ballX >= goalieLeft && ballX <= goalieRight;

        // Also check wrist overlap
        if (!saved) {
          for (const wrist of wristPositions) {
            if (!wrist) continue;
            if (Math.abs(wrist.x - ballX) < 0.08) {
              saved = true;
              break;
            }
          }
        }

        if (saved) {
          ball.saved = true;
          this.saves++;
          this.state.score += GOALIE_CONFIG.savePoints;
          const event: ScoreEvent = { points: GOALIE_CONFIG.savePoints, reason: 'Save' };
          this.config.onScore(event);
          const feedback: FeedbackEvent = { kind: 'success', message: getSuccessMessage(), timestamp: this.elapsedMs };
          this.state.lastFeedback = feedback;
          this.config.onFeedback(feedback);
        } else {
          ball.missed = true;
          this.misses++;
          const feedback: FeedbackEvent = { kind: 'encourage', message: getEncourageMessage(), timestamp: this.elapsedMs };
          this.state.lastFeedback = feedback;
          this.config.onFeedback(feedback);
        }
      }
    }

    // Clean old balls
    this.balls = this.balls.filter(b => b.progress < 1.5);

    this.state.progress = this.elapsedMs / this.config.durationMs;
    this.state.custom = { saves: this.saves, misses: this.misses };
  }

  private spawnBall(): void {
    const lane = Math.floor(Math.random() * GOALIE_CONFIG.lanes);
    this.balls.push({ lane, progress: 0, saved: false, missed: false });
  }

  private getLaneX(lane: number): number {
    return (lane + 0.5) / GOALIE_CONFIG.lanes;
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.cameraActive) {
      ctx.clearRect(0, 0, width, height);
    } else {
      const fieldGrad = ctx.createLinearGradient(0, 0, 0, height);
      fieldGrad.addColorStop(0, '#43A047');
      fieldGrad.addColorStop(1, '#2E7D32');
      ctx.fillStyle = fieldGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Field lines
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.3, 60, 0, Math.PI * 2);
    ctx.stroke();

    // Goal frame (white posts)
    const goalLeft = width * 0.08;
    const goalRight = width * 0.92;
    const goalTop = height * 0.1;
    const goalBottom = height * 0.82;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(goalLeft, goalBottom);
    ctx.lineTo(goalLeft, goalTop);
    ctx.lineTo(goalRight, goalTop);
    ctx.lineTo(goalRight, goalBottom);
    ctx.stroke();

    // Net
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let x = goalLeft; x < goalRight; x += 25) {
      ctx.beginPath();
      ctx.moveTo(x, goalTop);
      ctx.lineTo(x, goalBottom);
      ctx.stroke();
    }
    for (let y = goalTop; y < goalBottom; y += 25) {
      ctx.beginPath();
      ctx.moveTo(goalLeft, y);
      ctx.lineTo(goalRight, y);
      ctx.stroke();
    }

    // Incoming balls with soccer pattern
    for (const ball of this.balls) {
      if (ball.saved || ball.missed) continue;
      const bx = this.getLaneX(ball.lane) * width;
      const by = goalTop + ball.progress * (goalBottom - goalTop);
      const radius = 16 + ball.progress * 8; // grows as it approaches

      ctx.beginPath();
      ctx.arc(bx + 2, by + 2, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx, by, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      // Pentagon pattern
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const px = bx + Math.cos(a) * radius * 0.5;
        const py = by + Math.sin(a) * radius * 0.5;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#333';
      ctx.fill();
    }

    // Penguin goalie follows body position
    const pgX = this.goalieX * width;
    const pgY = goalBottom - 10;
    const bob = Math.sin(this.elapsedMs * 0.005) * 3;
    // Body
    ctx.fillStyle = '#1A1A2E';
    ctx.beginPath();
    ctx.ellipse(pgX, pgY - 30 + bob, 22, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.beginPath();
    ctx.ellipse(pgX, pgY - 25 + bob, 15, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.fillStyle = '#1A1A2E';
    ctx.beginPath();
    ctx.arc(pgX, pgY - 60 + bob, 16, 0, Math.PI * 2);
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#FFF';
    ctx.beginPath();
    ctx.arc(pgX - 6, pgY - 62 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pgX + 6, pgY - 62 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(pgX - 5, pgY - 62 + bob, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pgX + 7, pgY - 62 + bob, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Beak
    ctx.fillStyle = '#FF8F00';
    ctx.beginPath();
    ctx.moveTo(pgX, pgY - 56 + bob);
    ctx.lineTo(pgX - 5, pgY - 50 + bob);
    ctx.lineTo(pgX + 5, pgY - 50 + bob);
    ctx.closePath();
    ctx.fill();
    // Gloves
    ctx.fillStyle = '#E53935';
    ctx.beginPath();
    ctx.arc(pgX - 30, pgY - 38 + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pgX + 30, pgY - 38 + bob, 8, 0, Math.PI * 2);
    ctx.fill();

    // Save flash
    if (this.state.lastFeedback?.kind === 'success') {
      const age = this.elapsedMs - this.state.lastFeedback.timestamp;
      if (age < 400) {
        ctx.fillStyle = `rgba(56, 168, 115, ${0.25 * (1 - age / 400)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#FFF';
        ctx.font = 'bold 36px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('SAVE! 🐧', width / 2, height * 0.4);
      }
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
