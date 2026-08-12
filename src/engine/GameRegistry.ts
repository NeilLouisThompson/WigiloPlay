import type { GameDefinition, GameId } from './GameDefinition';

const registry: GameDefinition[] = [];

export function registerGame(game: GameDefinition): void {
  if (registry.some(g => g.id === game.id)) return;
  registry.push(game);
}

export function getGame(id: GameId): GameDefinition {
  const game = registry.find(g => g.id === id);
  if (!game) throw new Error(`Game not found: ${id}`);
  return game;
}

export function getAllGames(): GameDefinition[] {
  return [...registry];
}
