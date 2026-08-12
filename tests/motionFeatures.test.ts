import { describe, it, expect } from 'vitest';
import { smooth, velocity, computeBodyCenter, computeShoulderWidth, computeHipHeight, computeMovementEnergy, smoothVector } from '../src/tracking/MotionFeatures';
import type { PoseLandmarks, Vector2 } from '../src/tracking/types';

describe('smooth', () => {
  it('returns weighted average', () => {
    expect(smooth(0.8, 0.2, 0.75)).toBeCloseTo(0.65);
  });

  it('with factor 0 returns next value', () => {
    expect(smooth(0.8, 0.2, 0)).toBeCloseTo(0.2);
  });

  it('with factor 1 returns previous value', () => {
    expect(smooth(0.8, 0.2, 1)).toBeCloseTo(0.8);
  });

  it('handles constant signal (no change)', () => {
    expect(smooth(0.5, 0.5, 0.75)).toBeCloseTo(0.5);
  });

  it('handles step change from 0 to 1', () => {
    let val = 0;
    for (let i = 0; i < 20; i++) val = smooth(val, 1, 0.75);
    expect(val).toBeGreaterThan(0.99);
  });

  it('handles noisy sine smoothly', () => {
    let prev = 0;
    const outputs: number[] = [];
    for (let i = 0; i < 100; i++) {
      const noisy = Math.sin(i * 0.1) + (Math.random() - 0.5) * 0.2;
      prev = smooth(prev, noisy, 0.75);
      outputs.push(prev);
    }
    // Smoothed values should be less volatile than raw noise
    const diffs = outputs.slice(1).map((v, i) => Math.abs(v - outputs[i]));
    const maxDiff = Math.max(...diffs);
    expect(maxDiff).toBeLessThan(0.3);
  });
});

describe('velocity', () => {
  it('computes correct velocity', () => {
    const prev: Vector2 = { x: 0, y: 0 };
    const next: Vector2 = { x: 1, y: 2 };
    const v = velocity(prev, next, 100);
    expect(v.x).toBeCloseTo(0.01);
    expect(v.y).toBeCloseTo(0.02);
  });

  it('returns zero for zero delta', () => {
    const v = velocity({ x: 0, y: 0 }, { x: 1, y: 1 }, 0);
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
  });

  it('returns zero for same position', () => {
    const v = velocity({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, 16);
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
  });

  it('handles negative delta (returns zero)', () => {
    const v = velocity({ x: 0, y: 0 }, { x: 1, y: 1 }, -10);
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
  });

  it('handles empty series context (single sample)', () => {
    const v = velocity({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, 16);
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
  });
});

describe('computeBodyCenter', () => {
  it('averages available landmarks', () => {
    const landmarks: PoseLandmarks = {
      leftShoulder: { x: 0.3, y: 0.4 },
      rightShoulder: { x: 0.7, y: 0.4 },
      leftHip: { x: 0.35, y: 0.6 },
      rightHip: { x: 0.65, y: 0.6 },
    };
    const center = computeBodyCenter(landmarks);
    expect(center.x).toBeCloseTo(0.5);
    expect(center.y).toBeCloseTo(0.5);
  });

  it('returns 0.5, 0.5 for empty landmarks', () => {
    const center = computeBodyCenter({});
    expect(center.x).toBe(0.5);
    expect(center.y).toBe(0.5);
  });
});

describe('computeShoulderWidth', () => {
  it('computes width between shoulders', () => {
    const landmarks: PoseLandmarks = {
      leftShoulder: { x: 0.3, y: 0.4 },
      rightShoulder: { x: 0.7, y: 0.4 },
    };
    expect(computeShoulderWidth(landmarks)).toBeCloseTo(0.4);
  });

  it('returns 0 when shoulders missing', () => {
    expect(computeShoulderWidth({})).toBe(0);
  });
});

describe('computeHipHeight', () => {
  it('averages hip Y positions', () => {
    const landmarks: PoseLandmarks = {
      leftHip: { x: 0.4, y: 0.6 },
      rightHip: { x: 0.6, y: 0.7 },
    };
    expect(computeHipHeight(landmarks)).toBeCloseTo(0.65);
  });

  it('returns 0.5 when no hips', () => {
    expect(computeHipHeight({})).toBe(0.5);
  });
});

describe('computeMovementEnergy', () => {
  it('returns 0 for identical frames', () => {
    const landmarks: PoseLandmarks = { nose: { x: 0.5, y: 0.2 } };
    expect(computeMovementEnergy(landmarks, landmarks)).toBe(0);
  });

  it('detects movement', () => {
    const prev: PoseLandmarks = { nose: { x: 0.5, y: 0.2 } };
    const next: PoseLandmarks = { nose: { x: 0.6, y: 0.3 } };
    expect(computeMovementEnergy(prev, next)).toBeGreaterThan(0);
  });

  it('returns 0 for empty landmarks', () => {
    expect(computeMovementEnergy({}, {})).toBe(0);
  });
});

describe('smoothVector', () => {
  it('smooths both components', () => {
    const result = smoothVector({ x: 0, y: 0 }, { x: 1, y: 1 }, 0.75);
    expect(result.x).toBeCloseTo(0.25);
    expect(result.y).toBeCloseTo(0.25);
  });
});
