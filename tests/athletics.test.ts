import { describe, it, expect } from 'vitest';
import { AthleticsSession } from '../src/games/athletics/AthleticsSession';
import type { MotionInput } from '../src/tracking/types';
import type { GameSessionConfig, ScoreEvent } from '../src/engine/GameDefinition';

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

function createAthleticsInput(timestamp: number, hipHeight: number, bodyX = 0.5, leftWristX = 0.35, rightWristX = 0.65, wristY = 0.45): MotionInput {
  return {
    timestamp,
    landmarks: {
      leftShoulder: { x: bodyX - 0.1, y: 0.3 },
      rightShoulder: { x: bodyX + 0.1, y: 0.3 },
      leftHip: { x: bodyX - 0.05, y: hipHeight },
      rightHip: { x: bodyX + 0.05, y: hipHeight },
      leftWrist: { x: leftWristX, y: wristY },
      rightWrist: { x: rightWristX, y: wristY },
    },
    bodyCenter: { x: bodyX, y: (0.3 + hipHeight) / 2 },
    bodyVelocity: { x: 0, y: 0 },
    leftWrist: { x: leftWristX, y: wristY },
    rightWrist: { x: rightWristX, y: wristY },
    leftWristVelocity: { x: 0, y: 0 },
    rightWristVelocity: { x: 0, y: 0 },
    shoulderWidth: 0.2,
    hipHeight,
    movementEnergy: 0.03,
    confidence: 0.9,
    source: 'demo',
  };
}

describe('AthleticsSession — jump detection', () => {
  it('detects a jump from hip height decrease', () => {
    let scored = false;
    const config = createMockConfig({
      onScore: () => { scored = true; },
    });
    const session = new AthleticsSession(config);
    session.start();

    // Build up a baseline hip height (0.55) — need >800ms to pass cooldown
    for (let i = 0; i < 30; i++) {
      const input = createAthleticsInput(i * 33, 0.55);
      session.update(input, 33);
    }

    // Then simulate a jump (hip height decreases = body goes up)
    for (let i = 30; i < 45; i++) {
      const input = createAthleticsInput(i * 33, 0.45);
      session.update(input, 33);
    }

    expect(scored).toBe(true);
  });

  it('does not detect jump from constant hip height', () => {
    let scored = false;
    const config = createMockConfig({
      onScore: () => { scored = true; },
    });
    const session = new AthleticsSession(config);
    session.start();

    // Constant hip height — no jump
    for (let i = 0; i < 50; i++) {
      const input = createAthleticsInput(i * 33, 0.55);
      session.update(input, 33);
    }

    expect(scored).toBe(false);
  });

  it('detects a jump from oscillating hip height series', () => {
    let scoreCount = 0;
    const config = createMockConfig({
      onScore: () => { scoreCount++; },
    });
    const session = new AthleticsSession(config);
    session.start();

    // Simulate multiple jumps: period ~2s so cooldown (800ms) is satisfied
    for (let i = 0; i < 200; i++) {
      const t = i * 33 / 1000;
      // Jump cycle every ~2 seconds
      const phase = (t % 2) / 2;
      const hipHeight = phase < 0.3 ? 0.55 : phase < 0.5 ? 0.43 : 0.55;
      const input = createAthleticsInput(i * 33, hipHeight);
      session.update(input, 33);
    }

    expect(scoreCount).toBeGreaterThan(0);
  });
});
