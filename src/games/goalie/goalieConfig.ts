import type { Difficulty } from '../../engine/GameDefinition';

export const GOALIE_CONFIG = {
  lanes: 3,
  savePoints: 20,
  goalieWidthBase: 0.15,
};

export const GOALIE_DIFFICULTY: Record<Difficulty, { speed: number; tolerance: number; threshold: number; travelMs: number }> = {
  gentle: { speed: 0.6, tolerance: 1.6, threshold: 0.55, travelMs: 2600 },
  standard: { speed: 1.0, tolerance: 1.2, threshold: 0.8, travelMs: 1900 },
  energetic: { speed: 1.4, tolerance: 1.0, threshold: 1.0, travelMs: 1500 },
};
