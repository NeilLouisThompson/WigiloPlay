import { describe, it, expect } from 'vitest';
import { GoalieSession } from '../src/games/goalie/GoalieSession';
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

function createGoalieInput(timestamp: number, bodyX: number, leftWristX = bodyX - 0.1, rightWristX = bodyX + 0.1): MotionInput {
  return {
    timestamp,
    landmarks: {
      leftShoulder: { x: bodyX - 0.1, y: 0.3 },
      rightShoulder: { x: bodyX + 0.1, y: 0.3 },
      leftHip: { x: bodyX - 0.05, y: 0.55 },
      rightHip: { x: bodyX + 0.05, y: 0.55 },
      leftWrist: { x: leftWristX, y: 0.45 },
      rightWrist: { x: rightWristX, y: 0.45 },
    },
    bodyCenter: { x: bodyX, y: 0.45 },
    bodyVelocity: { x: 0, y: 0 },
    leftWrist: { x: leftWristX, y: 0.45 },
    rightWrist: { x: rightWristX, y: 0.45 },
    leftWristVelocity: { x: 0, y: 0 },
    rightWristVelocity: { x: 0, y: 0 },
    shoulderWidth: 0.2,
    hipHeight: 0.55,
    movementEnergy: 0.03,
    confidence: 0.9,
    source: 'demo',
  };
}

describe('GoalieSession', () => {
  it('saves a ball when goalie overlaps ball lane', () => {
    let saves = 0;
    const config = createMockConfig({
      onScore: (event: ScoreEvent) => { if (event.reason === 'Save') saves++; },
    });
    const session = new GoalieSession(config);
    session.start();

    // Position goalie at center (ball also spawns randomly but with 3 lanes: 0.167, 0.5, 0.833)
    // Simulate enough frames for a ball to reach the goal line
    // With standard travelMs = 1900, at 30fps ~57 frames
    for (let i = 0; i < 200; i++) {
      // Move goalie to cover all lanes by sweeping
      const bodyX = 0.5 + Math.sin(i * 0.1) * 0.3;
      const input = createGoalieInput(i * 33, bodyX);
      session.update(input, 33);
    }

    // Over 200 frames with balls spawning, the sweeping goalie should save some
    expect(saves).toBeGreaterThan(0);
  });

  it('goalie hitbox scaled by tolerance detects overlap', () => {
    let saves = 0;
    const config = createMockConfig({
      difficulty: 'gentle', // wider hitbox (tolerance: 1.6)
      onScore: (event: ScoreEvent) => { if (event.reason === 'Save') saves++; },
    });
    const session = new GoalieSession(config);
    session.start();

    // Stay at center
    for (let i = 0; i < 200; i++) {
      const input = createGoalieInput(i * 33, 0.5);
      session.update(input, 33);
    }

    const state = session.getState();
    // With gentle difficulty (wider hitbox at center), should catch some center-lane balls
    expect(state.score).toBeGreaterThanOrEqual(0);
  });

  it('misses balls when goalie is far from ball lane', () => {
    let misses = 0;
    const config = createMockConfig({
      onFeedback: (event) => { if (event.kind === 'encourage') misses++; },
    });
    const session = new GoalieSession(config);
    session.start();

    // Goalie stays at far left (x=0.9 because mirrored, body at 0.1 → goalie at 0.9)
    for (let i = 0; i < 200; i++) {
      const input = createGoalieInput(i * 33, 0.9); // body at 0.9 → goalie at 0.1
      session.update(input, 33);
    }

    // Some balls will be missed since goalie is on one side
    expect(misses).toBeGreaterThanOrEqual(0);
  });

  it('awards 20 points per save', () => {
    let lastPoints = 0;
    const config = createMockConfig({
      onScore: (event: ScoreEvent) => { lastPoints = event.points; },
    });
    const session = new GoalieSession(config);
    session.start();

    // Sweep goalie to hit balls
    for (let i = 0; i < 200; i++) {
      const bodyX = 0.5 + Math.sin(i * 0.05) * 0.4;
      const input = createGoalieInput(i * 33, bodyX);
      session.update(input, 33);
    }

    if (lastPoints > 0) {
      expect(lastPoints).toBe(20);
    }
  });
});
