import type { Difficulty } from '../../engine/GameDefinition';

export const WINDOW_WASH_CONFIG = {
  gridCols: 40,
  gridRows: 24,
  pointsPerCell: 1,
  completionThreshold: 0.88,
  brushRadius: 5,
};

export const WASH_DIFFICULTY: Record<Difficulty, { speed: number; tolerance: number; threshold: number }> = {
  gentle: { speed: 0.6, tolerance: 1.6, threshold: 0.55 },
  standard: { speed: 1.0, tolerance: 1.2, threshold: 0.8 },
  energetic: { speed: 1.4, tolerance: 1.0, threshold: 1.0 },
};
