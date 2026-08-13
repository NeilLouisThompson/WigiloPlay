import type { GameDefinition, GameSessionConfig, GameSession } from '../engine/GameDefinition';
import { RowboatSession } from './rowboat/RowboatSession';
import { WindowWashSession } from './windowwash/WindowWashSession';
import { GoalieSession } from './goalie/GoalieSession';
import { AthleticsSession } from './athletics/AthleticsSession';
import { registerGame } from '../engine/GameRegistry';

export const rowboatGame: GameDefinition = {
  id: 'rowboat',
  title: 'Row Your Boat',
  tagline: 'Rhythmic arm rowing',
  instruction: 'ROW! Move both arms up and down together, like paddling!',
  accentColor: 'var(--accent-row)',
  createSession(config: GameSessionConfig): GameSession {
    return new RowboatSession(config);
  },
};

export const windowWashGame: GameDefinition = {
  id: 'windowwash',
  title: 'Window Wash',
  tagline: 'Sweeping hand movements',
  instruction: 'WIPE! Wave your hands like cleaning a window!',
  accentColor: 'var(--accent-wash)',
  createSession(config: GameSessionConfig): GameSession {
    return new WindowWashSession(config);
  },
};

export const goalieGame: GameDefinition = {
  id: 'goalie',
  title: 'Super Goalie',
  tagline: 'Left/right body movement',
  instruction: 'DEFEND! Step left and right to block the balls!',
  accentColor: 'var(--accent-goalie)',
  createSession(config: GameSessionConfig): GameSession {
    return new GoalieSession(config);
  },
};

export const athleticsGame: GameDefinition = {
  id: 'athletics',
  title: 'Tiny Athletics',
  tagline: 'Jump, reach, stretch',
  instruction: 'RUN! Move fast and jump when you see the JUMP signal!',
  accentColor: 'var(--accent-athletics)',
  createSession(config: GameSessionConfig): GameSession {
    return new AthleticsSession(config);
  },
};

export function registerAllGames(): void {
  registerGame(rowboatGame);
  registerGame(windowWashGame);
  registerGame(goalieGame);
  registerGame(athleticsGame);
}
