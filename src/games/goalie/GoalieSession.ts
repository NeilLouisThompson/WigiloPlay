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
    // Goal background
    ctx.fillStyle = '#2E7D32';
    ctx.fillRect(0, 0, width, height);

    // Net pattern
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height * 0.85);
      ctx.stroke();
    }
    for (let y = 0; y < height * 0.85; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Goal frame
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(width * 0.05, 10, width * 0.9, height * 0.85);

    // Balls
    for (const ball of this.balls) {
      if (ball.saved || ball.missed) continue;
      const bx = this.getLaneX(ball.lane) * width;
      const by = ball.progress * height * 0.85;
      const radius = 18;

      // Shadow
      ctx.beginPath();
      ctx.arc(bx + 3, by + 3, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fill();

      // Ball
      ctx.beginPath();
      ctx.arc(bx, by, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Goalie
    const goalieY = height * 0.82;
    const goalieW = GOALIE_CONFIG.goalieWidthBase * this.tolerance * width;
    const goalieH = height * 0.12;
    ctx.fillStyle = '#FFC107';
    ctx.beginPath();
    ctx.roundRect(this.goalieX * width - goalieW / 2, goalieY - goalieH / 2, goalieW, goalieH, 8);
    ctx.fill();

    // Save flash effect
    if (this.state.lastFeedback?.kind === 'success') {
      const age = this.elapsedMs - this.state.lastFeedback.timestamp;
      if (age < 300) {
        ctx.fillStyle = `rgba(56, 168, 115, ${0.3 * (1 - age / 300)})`;
        ctx.fillRect(0, 0, width, height);
      }
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
