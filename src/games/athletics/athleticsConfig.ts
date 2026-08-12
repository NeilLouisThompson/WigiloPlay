import type { Difficulty } from '../../engine/GameDefinition';

export type AthleticsChallenge = 'jump' | 'reach' | 'sidestep' | 'stretch';

export const ATHLETICS_CONFIG = {
  challengeDurationMs: 12000,
  pointsPerAction: 15,
  challenges: ['jump', 'reach', 'sidestep', 'stretch'] as AthleticsChallenge[],
};

export const ATHLETICS_DIFFICULTY: Record<Difficulty, { speed: number; tolerance: number; threshold: number }> = {
  gentle: { speed: 0.6, tolerance: 1.6, threshold: 0.55 },
  standard: { speed: 1.0, tolerance: 1.2, threshold: 0.8 },
  energetic: { speed: 1.4, tolerance: 1.0, threshold: 1.0 },
};
