import type { MotionInput, Vector2 } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { ATHLETICS_CONFIG, ATHLETICS_DIFFICULTY } from './athleticsConfig';
import type { AthleticsChallenge } from './athleticsConfig';
import { getSuccessMessage } from '../../scoring/feedback';
import { loadSprite, drawSprite } from '../../engine/SpriteLoader';

const kangarooImg = loadSprite('/wigiloplay/characters/kangaroo-jumper.png');
const bunnyImg = loadSprite('/wigiloplay/characters/bunny-medal.png');

export class AthleticsSession implements GameSession {
  private config: GameSessionConfig;
  private state: GameState;
  private cameraActive: boolean;
  private elapsedMs = 0;
  private currentChallenge: AthleticsChallenge = 'jump';
  private challengeIndex = 0;
  private challengeTimer = 0;
  private actionDetected = false;
  private hipHeightHistory: number[] = [];
  private bodyCenterHistory: Vector2[] = [];
  private threshold: number;
  private lastActionTime = 0;

  constructor(config: GameSessionConfig) {
    this.config = config;
    this.cameraActive = config.cameraActive;
    this.threshold = ATHLETICS_DIFFICULTY[config.difficulty].threshold;
    this.state = {
      status: 'idle',
      score: 0,
      progress: 0,
      timeRemainingMs: config.durationMs,
      custom: { challenge: 'jump', actionsCompleted: 0 },
    };
  }

  start(): void {
    this.state.status = 'running';
    this.elapsedMs = 0;
    this.challengeIndex = 0;
    this.currentChallenge = ATHLETICS_CONFIG.challenges[0];
    this.challengeTimer = 0;
  }

  pause(): void { this.state.status = 'paused'; }
  resume(): void { this.state.status = 'running'; }

  stop(): void {
    this.state.status = 'finished';
    this.config.onFinish(this.state);
  }

  update(input: MotionInput, deltaMs: number): void {
    if (this.state.status !== 'running') return;

    this.elapsedMs += deltaMs;
    this.state.timeRemainingMs = Math.max(0, this.config.durationMs - this.elapsedMs);

    if (this.state.timeRemainingMs <= 0) {
      this.stop();
      return;
    }

    // Update challenge rotation
    this.challengeTimer += deltaMs;
    if (this.challengeTimer >= ATHLETICS_CONFIG.challengeDurationMs) {
      this.nextChallenge();
    }

    // Track history
    this.hipHeightHistory.push(input.hipHeight);
    if (this.hipHeightHistory.length > 30) this.hipHeightHistory.shift();
    this.bodyCenterHistory.push(input.bodyCenter);
    if (this.bodyCenterHistory.length > 30) this.bodyCenterHistory.shift();

    // Detect action based on current challenge
    let detected = false;
    const cooldown = this.elapsedMs - this.lastActionTime > 800;

    if (!cooldown) {
      this.state.custom = { challenge: this.currentChallenge, actionsCompleted: this.state.custom['actionsCompleted'] as number };
      return;
    }

    switch (this.currentChallenge) {
      case 'jump':
        detected = this.detectJump();
        break;
      case 'reach':
        detected = this.detectReach(input);
        break;
      case 'sidestep':
        detected = this.detectSideStep() !== null;
        break;
      case 'stretch':
        detected = this.detectStretch(input);
        break;
    }

    if (detected && !this.actionDetected) {
      this.actionDetected = true;
      this.lastActionTime = this.elapsedMs;
      this.state.score += ATHLETICS_CONFIG.pointsPerAction;
      const event: ScoreEvent = { points: ATHLETICS_CONFIG.pointsPerAction, reason: `${this.currentChallenge} completed` };
      this.config.onScore(event);
      const feedback: FeedbackEvent = { kind: 'success', message: getSuccessMessage(), timestamp: this.elapsedMs };
      this.state.lastFeedback = feedback;
      this.config.onFeedback(feedback);
      // Allow repeated actions
      setTimeout(() => { this.actionDetected = false; }, 500);
    }

    this.state.progress = this.elapsedMs / this.config.durationMs;
    this.state.custom = {
      challenge: this.currentChallenge,
      actionsCompleted: (this.state.custom['actionsCompleted'] as number) || 0,
    };
  }

  private nextChallenge(): void {
    this.challengeIndex = (this.challengeIndex + 1) % ATHLETICS_CONFIG.challenges.length;
    this.currentChallenge = ATHLETICS_CONFIG.challenges[this.challengeIndex];
    this.challengeTimer = 0;
    this.actionDetected = false;
  }

  private detectJump(): boolean {
    if (this.hipHeightHistory.length < 10) return false;
    const recent = this.hipHeightHistory.slice(-5);
    const baseline = this.hipHeightHistory.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
    const current = recent.reduce((a, b) => a + b, 0) / recent.length;
    // Hip moves UP (y decreases) → jump
    return (baseline - current) > 0.04 * this.threshold;
  }

  private detectReach(input: MotionInput): boolean {
    const lw = input.leftWrist;
    const rw = input.rightWrist;
    if (!lw || !rw) return false;
    // Wrist above shoulder level (low y = high position)
    const targetY = 0.2;
    return lw.y < targetY || rw.y < targetY;
  }

  private detectSideStep(): 'left' | 'right' | null {
    if (this.bodyCenterHistory.length < 10) return null;
    const start = this.bodyCenterHistory[0];
    const end = this.bodyCenterHistory[this.bodyCenterHistory.length - 1];
    const delta = end.x - start.x;
    if (Math.abs(delta) > 0.08 * this.threshold) {
      return delta > 0 ? 'right' : 'left';
    }
    return null;
  }

  private detectStretch(input: MotionInput): boolean {
    const lw = input.leftWrist;
    const rw = input.rightWrist;
    if (!lw || !rw) return false;
    const wristSpan = Math.abs(lw.x - rw.x);
    return wristSpan > input.shoulderWidth * 1.8 * this.threshold;
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.cameraActive) {
      ctx.clearRect(0, 0, width, height);
    } else {
      // Stadium background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#4FC3F7');
      bgGrad.addColorStop(0.7, '#81C784');
      bgGrad.addColorStop(1, '#66BB6A');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Track
    ctx.fillStyle = '#D7CCC8';
    ctx.fillRect(0, height * 0.75, width, height * 0.2);
    // Track lines
    ctx.strokeStyle = '#BCAAA4';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, height * 0.75 + i * (height * 0.2 / 4));
      ctx.lineTo(width, height * 0.75 + i * (height * 0.2 / 4));
      ctx.stroke();
    }

    // Challenge instruction
    const instructions: Record<AthleticsChallenge, string> = {
      jump: 'Jump the puddles!',
      reach: 'Reach the stars!',
      sidestep: 'Step the lily pads!',
      stretch: 'Stretch to the sky!',
    };
    ctx.fillStyle = '#16323f';
    ctx.font = 'bold 24px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(instructions[this.currentChallenge], width / 2, height * 0.15);

    // Target zones based on challenge
    switch (this.currentChallenge) {
      case 'jump': {
        // Puddles
        ctx.fillStyle = 'rgba(33, 150, 243, 0.4)';
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.82, 40, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'reach': {
        // Stars at top
        ctx.fillStyle = '#FFD700';
        ctx.font = '32px system-ui';
        ctx.fillText('⭐', width * 0.3, height * 0.25);
        ctx.fillText('⭐', width * 0.7, height * 0.25);
        break;
      }
      case 'sidestep': {
        // Lily pads
        ctx.fillStyle = '#4CAF50';
        ctx.beginPath();
        ctx.ellipse(width * 0.25, height * 0.8, 25, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(width * 0.75, height * 0.8, 25, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'stretch': {
        // Targets at sides
        ctx.fillStyle = '#FF9800';
        ctx.beginPath();
        ctx.arc(width * 0.1, height * 0.4, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(width * 0.9, height * 0.4, 20, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    // Character sprites
    const jumpBob = this.currentChallenge === 'jump' ? Math.abs(Math.sin(this.elapsedMs * 0.006)) * -20 : 0;
    drawSprite(ctx, kangarooImg, width * 0.25, height * 0.7 + jumpBob, 100, 100);
    drawSprite(ctx, bunnyImg, width * 0.75, height * 0.7 + Math.sin(this.elapsedMs * 0.004) * 4, 90, 90);

    // Action confirmation flash
    if (this.actionDetected) {
      ctx.fillStyle = 'rgba(56, 168, 115, 0.15)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#38a873';
      ctx.font = 'bold 32px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('✓', width / 2, height * 0.45);
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
