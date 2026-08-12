import { describe, it, expect } from 'vitest';
import { DemoMotionSource } from '../src/tracking/sources/DemoMotionSource';
import { KeyboardMotionSource } from '../src/tracking/sources/KeyboardMotionSource';
import type { MotionInput } from '../src/tracking/types';

// Mock requestAnimationFrame/cancelAnimationFrame for Node environment
let rafCallbacks: Array<() => void> = [];
let rafId = 0;
globalThis.requestAnimationFrame = (cb: FrameRequestCallback): number => {
  rafId++;
  rafCallbacks.push(() => cb(performance.now()));
  return rafId;
};
globalThis.cancelAnimationFrame = (): void => {
  rafCallbacks = [];
};

function drainFrames(count: number): void {
  for (let i = 0; i < count; i++) {
    const cbs = [...rafCallbacks];
    rafCallbacks = [];
    for (const cb of cbs) cb();
  }
}

describe('DemoMotionSource', () => {
  it('emits well-formed input over 300 frames', async () => {
    const source = new DemoMotionSource();
    const inputs: MotionInput[] = [];
    source.subscribe((input) => inputs.push(input));
    await source.start();

    drainFrames(300);
    source.stop();

    expect(inputs.length).toBeGreaterThanOrEqual(100);

    for (const input of inputs) {
      // No NaN values
      expect(Number.isNaN(input.bodyCenter.x)).toBe(false);
      expect(Number.isNaN(input.bodyCenter.y)).toBe(false);
      expect(Number.isNaN(input.movementEnergy)).toBe(false);
      expect(Number.isNaN(input.shoulderWidth)).toBe(false);
      expect(Number.isNaN(input.hipHeight)).toBe(false);
      expect(Number.isNaN(input.confidence)).toBe(false);

      // Values in range
      expect(input.bodyCenter.x).toBeGreaterThanOrEqual(0);
      expect(input.bodyCenter.x).toBeLessThanOrEqual(1);
      expect(input.bodyCenter.y).toBeGreaterThanOrEqual(0);
      expect(input.bodyCenter.y).toBeLessThanOrEqual(1);
      expect(input.confidence).toBeGreaterThanOrEqual(0);
      expect(input.confidence).toBeLessThanOrEqual(1);
      expect(input.shoulderWidth).toBeGreaterThanOrEqual(0);

      // Monotonic timestamps
      expect(input.timestamp).toBeGreaterThan(0);

      // Source tag
      expect(input.source).toBe('demo');
    }

    // Check monotonic timestamps
    for (let i = 1; i < inputs.length; i++) {
      expect(inputs[i].timestamp).toBeGreaterThanOrEqual(inputs[i - 1].timestamp);
    }
  });
});

describe('KeyboardMotionSource', () => {
  it('emits well-formed input over 300 frames', async () => {
    // Mock window events
    const listeners: Record<string, Array<(e: KeyboardEvent) => void>> = {};
    globalThis.window = {
      addEventListener: (event: string, cb: (e: KeyboardEvent) => void) => {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(cb);
      },
      removeEventListener: () => {},
    } as unknown as Window & typeof globalThis;

    const source = new KeyboardMotionSource();
    const inputs: MotionInput[] = [];
    source.subscribe((input) => inputs.push(input));
    await source.start();

    drainFrames(300);
    source.stop();

    expect(inputs.length).toBeGreaterThanOrEqual(100);

    for (const input of inputs) {
      expect(Number.isNaN(input.bodyCenter.x)).toBe(false);
      expect(Number.isNaN(input.bodyCenter.y)).toBe(false);
      expect(Number.isNaN(input.movementEnergy)).toBe(false);
      expect(input.bodyCenter.x).toBeGreaterThanOrEqual(0);
      expect(input.bodyCenter.x).toBeLessThanOrEqual(1);
      expect(input.bodyCenter.y).toBeGreaterThanOrEqual(0);
      expect(input.bodyCenter.y).toBeLessThanOrEqual(1);
      expect(input.source).toBe('keyboard');
      expect(input.timestamp).toBeGreaterThan(0);
    }

    // Monotonic timestamps
    for (let i = 1; i < inputs.length; i++) {
      expect(inputs[i].timestamp).toBeGreaterThanOrEqual(inputs[i - 1].timestamp);
    }
  });
});
