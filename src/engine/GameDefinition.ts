import type { MotionInput } from '../tracking/types';

export type GameId = 'rowboat' | 'windowwash' | 'goalie' | 'athletics';

export type Difficulty = 'gentle' | 'standard' | 'energetic';

export interface FeedbackEvent {
  kind: 'success' | 'encourage' | 'milestone' | 'info';
  message: string;
  timestamp: number;
}

export interface ScoreEvent {
  points: number;
  reason: string;
}

export interface GameState {
  status: 'idle' | 'running' | 'paused' | 'finished';
  score: number;
  progress: number;
  timeRemainingMs: number;
  lastFeedback?: FeedbackEvent;
  custom: Record<string, unknown>;
}

export interface GameSessionConfig {
  difficulty: Difficulty;
  durationMs: number;
  cameraActive: boolean;
  onScore: (event: ScoreEvent) => void;
  onFeedback: (event: FeedbackEvent) => void;
  onFinish: (finalState: GameState) => void;
}

export interface GameSession {
  start(): void;
  pause(): void;
  resume(): void;
  stop(): void;
  update(input: MotionInput, deltaMs: number): void;
  render(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  getState(): GameState;
}

export interface GameDefinition {
  id: GameId;
  title: string;
  tagline: string;
  instruction: string;
  accentColor: string;
  createSession(config: GameSessionConfig): GameSession;
}
