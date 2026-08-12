import { clear } from '../../engine/Renderer';

export function renderWindowWash(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  clear(ctx, width, height);
}
