import type { Difficulty } from '../../engine/GameDefinition';

export const DIFFICULTY_PARAMS: Record<Difficulty, { speed: number; tolerance: number; threshold: number }> = {
  gentle: { speed: 0.6, tolerance: 1.6, threshold: 0.55 },
  standard: { speed: 1.0, tolerance: 1.2, threshold: 0.8 },
  energetic: { speed: 1.4, tolerance: 1.0, threshold: 1.0 },
};

export const ROWBOAT_CONFIG = {
  cycleAmplitudeBase: 0.06,
  cooldownMs: 350,
  pointsPerCycle: 10,
  rhythmBonus: 5,
  starPoints: 15,
  starSpawnInterval: 3000,
  rhythmTolerancePct: 0.25,
};
