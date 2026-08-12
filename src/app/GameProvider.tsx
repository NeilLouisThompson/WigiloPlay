import { createContext, useContext, useState, useCallback, useRef, type ReactNode } from 'react';
import type { GameId, Difficulty, GameState } from '../engine/GameDefinition';
import type { MotionInput } from '../tracking/types';
import type { MotionInputSource } from '../tracking/sources/MotionInputSource';
import { DemoMotionSource } from '../tracking/sources/DemoMotionSource';
import { loadSettings, saveSettings } from '../storage/localStore';

interface GameContextValue {
  selectedGame: GameId | null;
  setSelectedGame: (id: GameId | null) => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  durationMs: number;
  setDurationMs: (ms: number) => void;
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  showPreview: boolean;
  setShowPreview: (v: boolean) => void;
  twoPlayer: boolean;
  setTwoPlayer: (v: boolean) => void;
  motionSource: MotionInputSource | null;
  setMotionSource: (s: MotionInputSource | null) => void;
  latestInput: MotionInput | null;
  setLatestInput: (input: MotionInput | null) => void;
  lastResult: GameState | null;
  setLastResult: (state: GameState | null) => void;
  bestScores: Partial<Record<GameId, number>>;
  recordScore: (gameId: GameId, score: number) => void;
  safetyAcknowledged: boolean;
  setSafetyAcknowledged: (v: boolean) => void;
  inputSubscribeRef: React.RefObject<((input: MotionInput) => void) | null>;
}

const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}

export function GameProvider({ children }: { children: ReactNode }) {
  const settings = loadSettings();
  const [selectedGame, setSelectedGame] = useState<GameId | null>(null);
  const [difficulty, setDifficultyState] = useState<Difficulty>(settings.difficulty);
  const [durationMs, setDurationMsState] = useState(settings.durationMs);
  const [soundEnabled, setSoundEnabledState] = useState(settings.soundEnabled);
  const [showPreview, setShowPreviewState] = useState(settings.showPreview);
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [motionSource, setMotionSource] = useState<MotionInputSource | null>(null);
  const [latestInput, setLatestInput] = useState<MotionInput | null>(null);
  const [lastResult, setLastResult] = useState<GameState | null>(null);
  const [bestScores, setBestScores] = useState<Partial<Record<GameId, number>>>(settings.bestScores);
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const inputSubscribeRef = useRef<((input: MotionInput) => void) | null>(null);

  const persist = useCallback((partial: Partial<typeof settings>) => {
    const current = loadSettings();
    saveSettings({ ...current, ...partial });
  }, []);

  const setDifficulty = useCallback((d: Difficulty) => { setDifficultyState(d); persist({ difficulty: d }); }, [persist]);
  const setDurationMs = useCallback((ms: number) => { setDurationMsState(ms); persist({ durationMs: ms }); }, [persist]);
  const setSoundEnabled = useCallback((v: boolean) => { setSoundEnabledState(v); persist({ soundEnabled: v }); }, [persist]);
  const setShowPreview = useCallback((v: boolean) => { setShowPreviewState(v); persist({ showPreview: v }); }, [persist]);

  const recordScore = useCallback((gameId: GameId, score: number) => {
    setBestScores(prev => {
      const best = Math.max(prev[gameId] ?? 0, score);
      const next = { ...prev, [gameId]: best };
      persist({ bestScores: next });
      return next;
    });
  }, [persist]);

  return (
    <GameContext.Provider value={{
      selectedGame, setSelectedGame,
      difficulty, setDifficulty,
      durationMs, setDurationMs,
      soundEnabled, setSoundEnabled,
      showPreview, setShowPreview,
      twoPlayer, setTwoPlayer,
      motionSource, setMotionSource,
      latestInput, setLatestInput,
      lastResult, setLastResult,
      bestScores, recordScore,
      safetyAcknowledged, setSafetyAcknowledged,
      inputSubscribeRef,
    }}>
      {children}
    </GameContext.Provider>
  );
}

export { DemoMotionSource };
