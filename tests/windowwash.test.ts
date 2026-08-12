import { describe, it, expect } from 'vitest';
import { WindowWashSession } from '../src/games/windowwash/WindowWashSession';
import type { MotionInput } from '../src/tracking/types';
import type { GameSessionConfig } from '../src/engine/GameDefinition';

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

function createWashInput(timestamp: number, leftX: number, leftY: number, rightX: number, rightY: number): MotionInput {
  return {
    timestamp,
    landmarks: {
      leftShoulder: { x: 0.4, y: 0.3 },
      rightShoulder: { x: 0.6, y: 0.3 },
      leftHip: { x: 0.45, y: 0.55 },
      rightHip: { x: 0.55, y: 0.55 },
      leftWrist: { x: leftX, y: leftY },
      rightWrist: { x: rightX, y: rightY },
    },
    bodyCenter: { x: 0.5, y: 0.45 },
    bodyVelocity: { x: 0, y: 0 },
    leftWrist: { x: leftX, y: leftY },
    rightWrist: { x: rightX, y: rightY },
    leftWristVelocity: { x: 0, y: 0 },
    rightWristVelocity: { x: 0, y: 0 },
    shoulderWidth: 0.2,
    hipHeight: 0.55,
    movementEnergy: 0.05,
    confidence: 0.9,
    source: 'demo',
  };
}

describe('WindowWashSession', () => {
  it('increases coverage as wrists sweep across grid', () => {
    const config = createMockConfig();
    const session = new WindowWashSession(config);
    session.start();

    // Sweep left wrist across the grid
    for (let i = 0; i < 100; i++) {
      const x = (i / 100);
      const y = 0.5;
      const input = createWashInput(i * 33, x, y, x, y);
      session.update(input, 33);
    }

    const coverage = session.computeCoverage();
    expect(coverage).toBeGreaterThan(0.1);
  });

  it('triggers completion at 88% coverage', () => {
    let milestoneTriggered = false;
    const config = createMockConfig({
      onFeedback: (event) => {
        if (event.kind === 'milestone') milestoneTriggered = true;
      },
    });
    const session = new WindowWashSession(config);
    session.start();

    // Systematically cover the entire grid
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 12; col++) {
        const x = (col + 0.5) / 12;
        const y = (row + 0.5) / 8;
        const input = createWashInput(row * 12 + col, x, y, x, y);
        session.update(input, 33);
      }
    }

    expect(milestoneTriggered).toBe(true);
  });

  it('awards points for newly cleaned cells', () => {
    let totalPoints = 0;
    const config = createMockConfig({
      onScore: (event) => { totalPoints += event.points; },
    });
    const session = new WindowWashSession(config);
    session.start();

    const input = createWashInput(0, 0.5, 0.5, 0.5, 0.5);
    session.update(input, 33);

    expect(totalPoints).toBeGreaterThan(0);
  });

  it('does not double-count already cleaned cells', () => {
    let scoreEvents = 0;
    const config = createMockConfig({
      onScore: () => { scoreEvents++; },
    });
    const session = new WindowWashSession(config);
    session.start();

    const input = createWashInput(0, 0.5, 0.5, 0.5, 0.5);
    session.update(input, 33);
    const firstCount = scoreEvents;

    session.update(input, 33);
    expect(scoreEvents).toBe(firstCount);
  });
});
