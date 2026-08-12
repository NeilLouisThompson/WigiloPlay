import type { MotionInput } from './types';
import type { MotionInputSource } from './sources/MotionInputSource';

export class PoseTracker {
  private source: MotionInputSource | null = null;
  private unsubscribe: (() => void) | null = null;
  private latestInput: MotionInput | null = null;

  async setSource(source: MotionInputSource): Promise<void> {
    await this.stop();
    this.source = source;
    this.unsubscribe = source.subscribe((input) => {
      this.latestInput = input;
    });
    await source.start();
  }

  async stop(): Promise<void> {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    if (this.source) {
      this.source.stop();
      this.source = null;
    }
    this.latestInput = null;
  }

  getLatestInput(): MotionInput | null {
    return this.latestInput;
  }

  getSource(): MotionInputSource | null {
    return this.source;
  }
}
