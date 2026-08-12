import type { GameDefinition, GameSession, GameSessionConfig, GameState, Difficulty } from './GameDefinition';

export interface GameSessionManagerConfig {
  gameId: string;
  difficulty: Difficulty;
  durationMs: number;
  cameraActive: boolean;
  onScore: GameSessionConfig['onScore'];
  onFeedback: GameSessionConfig['onFeedback'];
  onFinish: (finalState: GameState) => void;
}

export function createGameSession(
  definition: GameDefinition,
  config: GameSessionManagerConfig,
): GameSession {
  return definition.createSession({
    difficulty: config.difficulty,
    durationMs: config.durationMs,
    cameraActive: config.cameraActive,
    onScore: config.onScore,
    onFeedback: config.onFeedback,
    onFinish: config.onFinish,
  });
}
