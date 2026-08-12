import type { PoseLandmarks, Vector2 } from './types';

export function smooth(prev: number, next: number, factor = 0.75): number {
  return prev * factor + next * (1 - factor);
}

export function smoothVector(prev: Vector2, next: Vector2, factor = 0.75): Vector2 {
  return {
    x: smooth(prev.x, next.x, factor),
    y: smooth(prev.y, next.y, factor),
  };
}

export function computeBodyCenter(landmarks: PoseLandmarks): Vector2 {
  const points: Vector2[] = [];
  if (landmarks.leftShoulder) points.push(landmarks.leftShoulder);
  if (landmarks.rightShoulder) points.push(landmarks.rightShoulder);
  if (landmarks.leftHip) points.push(landmarks.leftHip);
  if (landmarks.rightHip) points.push(landmarks.rightHip);
  if (points.length === 0) return { x: 0.5, y: 0.5 };
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export function computeShoulderWidth(landmarks: PoseLandmarks): number {
  if (!landmarks.leftShoulder || !landmarks.rightShoulder) return 0;
  return Math.abs(landmarks.leftShoulder.x - landmarks.rightShoulder.x);
}

export function computeHipHeight(landmarks: PoseLandmarks): number {
  const leftHip = landmarks.leftHip;
  const rightHip = landmarks.rightHip;
  if (!leftHip && !rightHip) return 0.5;
  if (leftHip && rightHip) return (leftHip.y + rightHip.y) / 2;
  return (leftHip ?? rightHip)!.y;
}

export function computeMovementEnergy(prev: PoseLandmarks, next: PoseLandmarks): number {
  let totalDelta = 0;
  let count = 0;
  const keys = Object.keys(next) as (keyof PoseLandmarks)[];
  for (const key of keys) {
    const p = prev[key];
    const n = next[key];
    if (p && n) {
      const dx = n.x - p.x;
      const dy = n.y - p.y;
      totalDelta += Math.sqrt(dx * dx + dy * dy);
      count++;
    }
  }
  return count > 0 ? totalDelta / count : 0;
}

export function velocity(prev: Vector2, next: Vector2, deltaMs: number): Vector2 {
  if (deltaMs <= 0) return { x: 0, y: 0 };
  return {
    x: (next.x - prev.x) / deltaMs,
    y: (next.y - prev.y) / deltaMs,
  };
}
