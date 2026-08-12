import type { MotionInput } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { WINDOW_WASH_CONFIG } from './windowWashConfig';
import { loadSprite, drawSprite } from '../../engine/SpriteLoader';

const octopusImg = loadSprite('/wigiloplay/characters/octopus-washer.png');
const duckImg = loadSprite('/wigiloplay/characters/rubber-duck.png');

export class WindowWashSession implements GameSession {
  private config: GameSessionConfig;
  private state: GameState;
  private cameraActive: boolean;
  private grid: number[][]; // 0 = dirty, 1 = clean
  private elapsedMs = 0;
  private windowsCompleted = 0;
  private recentlyCleaned: Array<{ col: number; row: number; time: number }> = [];
  private fogCanvas: OffscreenCanvas | null = null;
  private fogCtx: OffscreenCanvasRenderingContext2D | null = null;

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
    if (this.cameraActive) {
      ctx.clearRect(0, 0, width, height);
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#87CEEB');
      bgGrad.addColorStop(1, '#98FB98');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Use offscreen canvas for fog with smooth reveals
    if (!this.fogCanvas || this.fogCanvas.width !== width || this.fogCanvas.height !== height) {
      this.fogCanvas = new OffscreenCanvas(width, height);
      this.fogCtx = this.fogCanvas.getContext('2d');
    }
    const fogCtx = this.fogCtx!;

    // Draw full fog
    fogCtx.clearRect(0, 0, width, height);
    fogCtx.fillStyle = this.cameraActive ? 'rgba(180, 210, 230, 0.95)' : 'rgba(200, 220, 235, 0.92)';
    fogCtx.fillRect(0, 0, width, height);

    // Add condensation texture
    fogCtx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % width;
      const y = (i * 53) % height;
      fogCtx.beginPath();
      fogCtx.arc(x, y, 20 + (i % 5) * 8, 0, Math.PI * 2);
      fogCtx.fill();
    }

    // Punch clean areas — solid rectangles merge into smooth shapes
    fogCtx.globalCompositeOperation = 'destination-out';
    const cellW = width / WINDOW_WASH_CONFIG.gridCols;
    const cellH = height / WINDOW_WASH_CONFIG.gridRows;

    fogCtx.fillStyle = 'rgba(0,0,0,1)';
    for (let r = 0; r < WINDOW_WASH_CONFIG.gridRows; r++) {
      for (let c = 0; c < WINDOW_WASH_CONFIG.gridCols; c++) {
        if (this.grid[r][c] === 1) {
          fogCtx.fillRect(c * cellW - 1, r * cellH - 1, cellW + 2, cellH + 2);
        }
      }
    }
    fogCtx.globalCompositeOperation = 'source-over';

    // Draw fog layer onto main canvas
    ctx.drawImage(this.fogCanvas, 0, 0);

    // Floating bubbles only at recent clean positions (not all cells)
    const now = this.elapsedMs;
    let bubbleCount = 0;
    for (let i = this.recentlyCleaned.length - 1; i >= 0 && bubbleCount < 8; i--) {
      const spark = this.recentlyCleaned[i];
      const age = (now - spark.time) / 1000;
      if (age >= 1) continue;
      bubbleCount++;
      const cx = (spark.col + 0.5) * cellW;
      const cy = (spark.row + 0.5) * cellH;
      const alpha = (1 - age) * 0.5;
      const size = 5 + age * 15;
      const drift = Math.sin(age * 4 + spark.col) * 8;
      ctx.beginPath();
      ctx.arc(cx + drift, cy - age * 40, size, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Character sprites — bottom corners, large and bouncy
    const bob = Math.sin(this.elapsedMs * 0.003) * 6;
    drawSprite(ctx, octopusImg, width * 0.15, height * 0.82 + bob, 140, 140);
    drawSprite(ctx, duckImg, width * 0.88, height * 0.82 + Math.sin(this.elapsedMs * 0.004 + 1) * 5, 100, 100);

    // Coverage HUD
    const coverage = this.computeCoverage();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 145, 36, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(coverage * 100)}% clean ✨`, 22, 34);

    if (coverage < 0.05 && this.elapsedMs > 2500) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px system-ui';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 4;
      ctx.fillText('Wave your hands to wipe! 🧽', width / 2, height / 2);
      ctx.shadowBlur = 0;
    }
  }

  private hasAdjacentDirty(_row: number, _col: number): boolean {
    return false;
  }

  getState(): GameState {
    return { ...this.state };
  }
}
