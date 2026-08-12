const cache = new Map<string, HTMLImageElement>();

export function loadSprite(path: string): HTMLImageElement {
  if (cache.has(path)) return cache.get(path)!;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = path;
  cache.set(path, img);
  return img;
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha = 1,
): void {
  if (!img.complete || img.naturalWidth === 0) return;
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - width / 2, y - height / 2, width, height);
  if (alpha < 1) ctx.globalAlpha = 1;
}
