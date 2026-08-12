import type { MotionInput } from '../types';

export interface MotionInputSource {
  readonly kind: 'camera' | 'demo' | 'keyboard';
  start(): Promise<void>;
  stop(): void;
  subscribe(listener: (input: MotionInput) => void): () => void;
}
