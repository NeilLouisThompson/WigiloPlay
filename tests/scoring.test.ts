import { describe, it, expect } from 'vitest';
import { ScoreManager } from '../src/scoring/ScoreManager';

describe('ScoreManager', () => {
  it('accumulates score', () => {
    const mgr = new ScoreManager();
    mgr.addScore({ points: 10, reason: 'test' });
    mgr.addScore({ points: 5, reason: 'bonus' });
    expect(mgr.score).toBe(15);
  });

  it('tracks streak', () => {
    const mgr = new ScoreManager();
    mgr.addScore({ points: 10, reason: 'a' });
    mgr.addScore({ points: 10, reason: 'b' });
    expect(mgr.streak).toBe(2);
    expect(mgr.bestStreak).toBe(2);
  });

  it('breaks streak correctly', () => {
    const mgr = new ScoreManager();
    mgr.addScore({ points: 10, reason: 'a' });
    mgr.addScore({ points: 10, reason: 'b' });
    mgr.breakStreak();
    expect(mgr.streak).toBe(0);
    expect(mgr.bestStreak).toBe(2);
  });

  it('never goes below zero', () => {
    const mgr = new ScoreManager();
    mgr.addScore({ points: -100, reason: 'impossible' });
    expect(mgr.score).toBe(0);
  });

  it('tracks actions completed', () => {
    const mgr = new ScoreManager();
    mgr.addScore({ points: 10, reason: 'a' });
    mgr.addScore({ points: 10, reason: 'b' });
    mgr.addScore({ points: 10, reason: 'c' });
    expect(mgr.actionsCompleted).toBe(3);
  });

  it('reset clears everything', () => {
    const mgr = new ScoreManager();
    mgr.addScore({ points: 10, reason: 'a' });
    mgr.reset();
    expect(mgr.score).toBe(0);
    expect(mgr.streak).toBe(0);
    expect(mgr.bestStreak).toBe(0);
    expect(mgr.actionsCompleted).toBe(0);
  });
});
