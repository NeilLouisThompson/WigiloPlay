import type { ScoreEvent } from '../engine/GameDefinition';

export class ScoreManager {
  private _score = 0;
  private _streak = 0;
  private _bestStreak = 0;
  private _actionsCompleted = 0;

  get score(): number { return this._score; }
  get streak(): number { return this._streak; }
  get bestStreak(): number { return this._bestStreak; }
  get actionsCompleted(): number { return this._actionsCompleted; }

  addScore(event: ScoreEvent): void {
    this._score = Math.max(0, this._score + event.points);
    this._streak++;
    this._actionsCompleted++;
    if (this._streak > this._bestStreak) {
      this._bestStreak = this._streak;
    }
  }

  breakStreak(): void {
    this._streak = 0;
  }

  reset(): void {
    this._score = 0;
    this._streak = 0;
    this._bestStreak = 0;
    this._actionsCompleted = 0;
  }
}
