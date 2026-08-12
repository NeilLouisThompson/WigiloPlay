export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type LandmarkName =
  | 'nose'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftWrist'
  | 'rightWrist'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee'
  | 'leftAnkle'
  | 'rightAnkle';

export type PoseLandmarks = Partial<Record<LandmarkName, Landmark>>;

export interface Vector2 {
  x: number;
  y: number;
}

export interface MotionInput {
  timestamp: number;
  landmarks: PoseLandmarks;
  bodyCenter: Vector2;
  bodyVelocity: Vector2;
  leftWrist?: Vector2;
  rightWrist?: Vector2;
  leftWristVelocity: Vector2;
  rightWristVelocity: Vector2;
  shoulderWidth: number;
  hipHeight: number;
  movementEnergy: number;
  confidence: number;
  source: 'camera' | 'demo' | 'keyboard';
}
