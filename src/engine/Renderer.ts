export function clear(ctx: CanvasRenderingContext2D, width: number, height: number, color = '#f6faf7'): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  radius: number, fill: string,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawCircle(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number, fill: string,
): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string, x: number, y: number,
  opts: { size?: number; color?: string; align?: CanvasTextAlign; font?: string } = {},
): void {
  const { size = 16, color = '#16323f', align = 'center', font = 'system-ui' } = opts;
  ctx.font = `bold ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function setupCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return ctx;
}
