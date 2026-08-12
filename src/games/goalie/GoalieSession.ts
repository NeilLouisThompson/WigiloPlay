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
      ctx.fillStyle = 'rgba(46, 125, 50, 0.3)';
      ctx.fillRect(0, 0, width, height);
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

    // PENGUIN goalie character
    const pgX = this.goalieX * width;
    const pgY = goalBottom - 10;
    const pgScale = 1.2;

    // Body
    ctx.beginPath();
    ctx.ellipse(pgX, pgY - 25 * pgScale, 20 * pgScale, 30 * pgScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1A1A2E';
    ctx.fill();
    // White belly
    ctx.beginPath();
    ctx.ellipse(pgX, pgY - 20 * pgScale, 14 * pgScale, 22 * pgScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(pgX, pgY - 55 * pgScale, 15 * pgScale, 0, Math.PI * 2);
    ctx.fillStyle = '#1A1A2E';
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(pgX - 5 * pgScale, pgY - 58 * pgScale, 5 * pgScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pgX + 5 * pgScale, pgY - 58 * pgScale, 5 * pgScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(pgX - 4 * pgScale, pgY - 58 * pgScale, 2.5 * pgScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pgX + 6 * pgScale, pgY - 58 * pgScale, 2.5 * pgScale, 0, Math.PI * 2);
    ctx.fill();
    // Beak
    ctx.beginPath();
    ctx.moveTo(pgX, pgY - 52 * pgScale);
    ctx.lineTo(pgX - 5 * pgScale, pgY - 47 * pgScale);
    ctx.lineTo(pgX + 5 * pgScale, pgY - 47 * pgScale);
    ctx.closePath();
    ctx.fillStyle = '#FF8F00';
    ctx.fill();
    // Flippers (arms out)
    ctx.fillStyle = '#1A1A2E';
    ctx.beginPath();
    ctx.ellipse(pgX - 22 * pgScale, pgY - 30 * pgScale, 8 * pgScale, 18 * pgScale, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(pgX + 22 * pgScale, pgY - 30 * pgScale, 8 * pgScale, 18 * pgScale, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Gloves
    ctx.fillStyle = '#FFC107';
    ctx.beginPath();
    ctx.arc(pgX - 28 * pgScale, pgY - 35 * pgScale, 7 * pgScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pgX + 28 * pgScale, pgY - 35 * pgScale, 7 * pgScale, 0, Math.PI * 2);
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
