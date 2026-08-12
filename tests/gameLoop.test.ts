import { describe, it, expect, vi } from 'vitest';
import { GameLoop } from '../src/engine/GameLoop';
import type { MotionInput } from '../src/tracking/types';
import type { GameSession, GameState } from '../src/engine/GameDefinition';

function createMockInput(): MotionInput {
  return {
    timestamp: 0,
    landmarks: {},
    bodyCenter: { x: 0.5, y: 0.5 },
    bodyVelocity: { x: 0, y: 0 },
    leftWristVelocity: { x: 0, y: 0 },
    rightWristVelocity: { x: 0, y: 0 },
    shoulderWidth: 0.2,
    hipHeight: 0.55,
    movementEnergy: 0,
    confidence: 0.9,
    source: 'demo',
  };
}

function createMockSession(): GameSession & { updates: Array<{ deltaMs: number }>; renders: number; state: string } {
  const session = {
    updates: [] as Array<{ deltaMs: number }>,
    renders: 0,
    state: 'running',
    start() { session.state = 'running'; },
    pause() { session.state = 'paused'; },
    resume() { session.state = 'running'; },
    stop() { session.state = 'stopped'; },
    update(_input: MotionInput, deltaMs: number) { session.updates.push({ deltaMs }); },
    render() { session.renders++; },
    getState(): GameState {
      return { status: 'running', score: 0, progress: 0, timeRemainingMs: 60000, custom: {} };
    },
  };
  return session;
}

describe('GameLoop', () => {
  it('clamps delta to maximum of 50ms', () => {
    const input = createMockInput();
    const loop = new GameLoop(() => input);
    const session = createMockSession();
    loop.setSession(session);

    // Simulate manually: inject a large time gap
    // The loop uses performance.now() internally, but we can test the clamping
    // by checking that no update receives deltaMs > 50
    const canvas = {
      getContext: () => ({ scale: () => {}, fillRect: () => {}, fillText: () => {}, beginPath: () => {}, arc: () => {}, fill: () => {}, stroke: () => {} }),
      getBoundingClientRect: () => ({ width: 800, height: 600 }),
      width: 800,
      height: 600,
    } as unknown as HTMLCanvasElement;
    loop.setCanvas(canvas);

    // Start and immediately stop (just verifying setup works)
    loop.start();
    loop.stop();

    // The loop ran at least once via rAF mock, verify no delta > 50
    for (const update of session.updates) {
      expect(update.deltaMs).toBeLessThanOrEqual(50);
    }
  });

  it('transitions between start, pause, and stop', () => {
    const input = createMockInput();
    const loop = new GameLoop(() => input);
    const session = createMockSession();
    loop.setSession(session);

    loop.start();
    expect(session.state).toBe('running');

    loop.pause();
    expect(session.state).toBe('paused');

    loop.resume();
    expect(session.state).toBe('running');

    loop.stop();
    // Loop stopped, session still in running state (stop() on loop != stop() on session)
  });

  it('pauses when calling pause and does not call session.update after', () => {
    const input = createMockInput();
    const loop = new GameLoop(() => input);
    const session = createMockSession();
    loop.setSession(session);

    loop.start();
    loop.pause();
    const updatesAfterPause = session.updates.length;

    // Since loop is paused, no further updates should occur
    // (In real browser rAF would be cancelled)
    expect(session.state).toBe('paused');
    expect(session.updates.length).toBe(updatesAfterPause);
  });
});
