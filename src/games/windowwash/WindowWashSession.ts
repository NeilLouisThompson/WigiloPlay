import type { MotionInput } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { WINDOW_WASH_CONFIG } from './windowWashConfig';
import { getSuccessMessage } from '../../scoring/feedback';

export class WindowWashSession implements GameSession {
  private config: GameSessionConfig;
  private state: GameState;
  private cameraActive: boolean;
  private grid: number[][]; // 0 = dirty, 1 = clean
  private elapsedMs = 0;
  private windowsCompleted = 0;
  private recentlyCleaned: Array<{ col: number; row: number; time: number }> = [];

  constructor(config: GameSessionConfig) {
    this.config = config;
    this.cameraActive = config.cameraActive;
    this.grid = this.createGrid();
    this.state = {
      status: 'idle',
      score: 0,
      progress: 0,
      timeRemainingMs: config.durationMs,
      custom: { coverage: 0, windowsCompleted: 0 },
    };
  }

  private createGrid(): number[][] {
    const grid: number[][] = [];
    for (let r = 0; r < WINDOW_WASH_CONFIG.gridRows; r++) {
      grid.push(new Array(WINDOW_WASH_CONFIG.gridCols).fill(0) as number[]);
    }
    return grid;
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

    if (this.state.timeRemainingMs <= 0) {
      this.stop();
      return;
    }

    // Convert wrist positions to grid coordinates and clear with circular brush
    const wrists = [input.leftWrist, input.rightWrist].filter(Boolean);
    const radius = WINDOW_WASH_CONFIG.brushRadius;
    for (const wrist of wrists) {
      if (!wrist) continue;
      const col = Math.floor(wrist.x * WINDOW_WASH_CONFIG.gridCols);
      const row = Math.floor(wrist.y * WINDOW_WASH_CONFIG.gridRows);
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (dr * dr + dc * dc <= radius * radius) {
            this.cleanCell(col + dc, row + dr);
          }
        }
      }
    }

    // Compute coverage
    const coverage = this.computeCoverage();
    this.state.progress = coverage;
    this.state.custom = { coverage, windowsCompleted: this.windowsCompleted };

    // Check completion
    if (coverage >= WINDOW_WASH_CONFIG.completionThreshold) {
      this.windowsCompleted++;
      this.state.custom = { coverage: 0, windowsCompleted: this.windowsCompleted };
      const feedback: FeedbackEvent = {
        kind: 'milestone',
        message: 'Window complete! Starting a new one!',
        timestamp: this.elapsedMs,
      };
      this.state.lastFeedback = feedback;
      this.config.onFeedback(feedback);
      this.grid = this.createGrid();
    }

    // Clear old sparkle effects
    this.recentlyCleaned = this.recentlyCleaned.filter(c => this.elapsedMs - c.time < 500);
  }

  private cleanCell(col: number, row: number): void {
    if (col < 0 || col >= WINDOW_WASH_CONFIG.gridCols) return;
    if (row < 0 || row >= WINDOW_WASH_CONFIG.gridRows) return;
    if (this.grid[row][col] === 0) {
      this.grid[row][col] = 1;
      this.state.score += WINDOW_WASH_CONFIG.pointsPerCell;
      this.recentlyCleaned.push({ col, row, time: this.elapsedMs });
      const event: ScoreEvent = { points: WINDOW_WASH_CONFIG.pointsPerCell, reason: 'Cell cleaned' };
      this.config.onScore(event);
    }
  }

  computeCoverage(): number {
    let cleaned = 0;
    const total = WINDOW_WASH_CONFIG.gridCols * WINDOW_WASH_CONFIG.gridRows;
    for (let r = 0; r < WINDOW_WASH_CONFIG.gridRows; r++) {
      for (let c = 0; c < WINDOW_WASH_CONFIG.gridCols; c++) {
        if (this.grid[r][c] === 1) cleaned++;
      }
    }
    return cleaned / total;
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    // In camera mode: clear canvas so video shows through cleaned areas
    // In non-camera mode: draw a background scene
    if (this.cameraActive) {
      ctx.clearRect(0, 0, width, height);
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#87CEEB');
      bgGrad.addColorStop(1, '#98FB98');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.beginPath();
      ctx.arc(width * 0.8, height * 0.15, 25, 0, Math.PI * 2);
      ctx.fillStyle = '#FFD93D';
      ctx.fill();
    }

    // Fog overlay — thicker when camera is active (reveals you underneath!)
    const cellW = width / WINDOW_WASH_CONFIG.gridCols;
    const cellH = height / WINDOW_WASH_CONFIG.gridRows;
    const fogOpacity = this.cameraActive ? 0.92 : 0.85;

    for (let r = 0; r < WINDOW_WASH_CONFIG.gridRows; r++) {
      for (let c = 0; c < WINDOW_WASH_CONFIG.gridCols; c++) {
        if (this.grid[r][c] === 0) {
          ctx.fillStyle = this.cameraActive
            ? `rgba(180, 210, 230, ${fogOpacity})`
            : `rgba(200, 220, 230, ${fogOpacity})`;
          ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
        }
      }
    }

    // Sparkle effects on recently cleaned cells
    for (const spark of this.recentlyCleaned) {
      const cx = (spark.col + 0.5) * cellW;
      const cy = (spark.row + 0.5) * cellH;
      const age = (this.elapsedMs - spark.time) / 500;
      const alpha = 1 - age;
      ctx.beginPath();
      ctx.arc(cx, cy, 8 * (1 + age), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.6})`;
      ctx.fill();
    }

    // Coverage text
    const coverage = this.computeCoverage();
    ctx.fillStyle = '#16323f';
    ctx.font = 'bold 16px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(coverage * 100)}% clean`, 12, 24);

    if (coverage < 0.3 && this.elapsedMs > 3000) {
      ctx.textAlign = 'center';
      ctx.fillText(getSuccessMessage(), width / 2, height / 2);
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
