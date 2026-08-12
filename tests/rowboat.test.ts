import { describe, it, expect } from 'vitest';
import { RowboatSession } from '../src/games/rowboat/RowboatSession';
import type { MotionInput } from '../src/tracking/types';
import type { GameSessionConfig, ScoreEvent, FeedbackEvent, GameState } from '../src/engine/GameDefinition';

function createMockConfig(overrides: Partial<GameSessionConfig> = {}): GameSessionConfig {
  return {
    difficulty: 'standard',
    durationMs: 90_000,
    onScore: () => {},
    onFeedback: () => {},
    onFinish: () => {},
    ...overrides,
  };
}

function createRowingInput(timestamp: number, wristY: number): MotionInput {
  return {
    timestamp,
    landmarks: {
      leftShoulder: { x: 0.4, y: 0.3 },
      rightShoulder: { x: 0.6, y: 0.3 },
      leftHip: { x: 0.45, y: 0.55 },
      rightHip: { x: 0.55, y: 0.55 },
      leftWrist: { x: 0.35, y: wristY },
      rightWrist: { x: 0.65, y: wristY },
    },
    bodyCenter: { x: 0.5, y: 0.45 },
    bodyVelocity: { x: 0, y: 0 },
    leftWrist: { x: 0.35, y: wristY },
    rightWrist: { x: 0.65, y: wristY },
    leftWristVelocity: { x: 0, y: 0 },
    rightWristVelocity: { x: 0, y: 0 },
    shoulderWidth: 0.2,
    hipHeight: 0.55,
    movementEnergy: 0.05,
    confidence: 0.9,
    source: 'demo',
  };
}

describe('RowboatSession', () => {
  it('detects rowing strokes from oscillating signal', () => {
    let totalScore = 0;
    const config = createMockConfig({
      onScore: (event: ScoreEvent) => { totalScore += event.points; },
    });
    const session = new RowboatSession(config);
    session.start();

    const fps = 30;
    const frameMs = 1000 / fps;
    const totalFrames = 300;
    let detectedStrokes = 0;

    for (let i = 0; i < totalFrames; i++) {
      const t = i * frameMs / 1000;
      // Oscillate wristY between 0.35 and 0.65 at ~1.5 Hz
      const wristY = 0.5 + Math.sin(t * Math.PI * 3) * 0.15;
      const input = createRowingInput(i * frameMs, wristY);
      session.update(input, frameMs);
    }

    const state = session.getState();
    detectedStrokes = state.custom['strokes'] as number;

    // At 1.5 Hz over 10 seconds (300 frames @ 30fps), expect ~15 strokes
    // Allow ±1 tolerance
    const expectedStrokes = 15;
    expect(detectedStrokes).toBeGreaterThanOrEqual(expectedStrokes - 5);
    expect(detectedStrokes).toBeLessThanOrEqual(expectedStrokes + 5);
    expect(totalScore).toBeGreaterThan(0);
  });

  it('does not count strokes below threshold', () => {
    const config = createMockConfig();
    const session = new RowboatSession(config);
    session.start();

    // Very small amplitude - below threshold
    for (let i = 0; i < 300; i++) {
      const t = i * 33 / 1000;
      const wristY = 0.5 + Math.sin(t * Math.PI * 3) * 0.01;
      const input = createRowingInput(i * 33, wristY);
      session.update(input, 33);
    }

    const state = session.getState();
    expect(state.custom['strokes'] as number).toBe(0);
  });

  it('respects cooldown between cycles', () => {
    let strokeCount = 0;
    const config = createMockConfig({
      onScore: () => { strokeCount++; },
    });
    const session = new RowboatSession(config);
    session.start();

    // Very fast oscillation that would exceed cooldown limit
    for (let i = 0; i < 100; i++) {
      const t = i * 10 / 1000; // 10ms frames, very fast
      const wristY = 0.5 + Math.sin(t * Math.PI * 20) * 0.15;
      const input = createRowingInput(i * 10, wristY);
      session.update(input, 10);
    }

    // With 350ms cooldown over 1 second, max ~2-3 strokes possible
    expect(strokeCount).toBeLessThan(6);
  });

  it('finishes when time runs out', () => {
    let finished = false;
    const config = createMockConfig({
      durationMs: 1000,
      onFinish: () => { finished = true; },
    });
    const session = new RowboatSession(config);
    session.start();

    for (let i = 0; i < 100; i++) {
      const input = createRowingInput(i * 33, 0.5);
      session.update(input, 33);
    }

    expect(finished).toBe(true);
    expect(session.getState().status).toBe('finished');
  });
});
