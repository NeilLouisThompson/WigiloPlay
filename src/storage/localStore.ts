import type { Difficulty, GameId } from '../engine/GameDefinition';

interface StoredSettings {
  difficulty: Difficulty;
  durationMs: number;
  soundEnabled: boolean;
  showPreview: boolean;
  bestScores: Partial<Record<GameId, number>>;
}

const STORAGE_KEY = 'wigiloplay_settings';

const DEFAULTS: StoredSettings = {
  difficulty: 'standard',
  durationMs: 90_000,
  soundEnabled: true,
  showPreview: true,
  bestScores: {},
};

export function loadSettings(): StoredSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) as Partial<StoredSettings> };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: StoredSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable — silently ignore
  }
}

export function resetSettings(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable
  }
}
