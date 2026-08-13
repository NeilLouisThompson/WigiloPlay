import type { MotionInput, Vector2 } from '../../tracking/types';
import type { GameSession, GameSessionConfig, GameState, FeedbackEvent, ScoreEvent } from '../../engine/GameDefinition';
import { ATHLETICS_CONFIG, ATHLETICS_DIFFICULTY } from './athleticsConfig';
import type { AthleticsChallenge } from './athleticsConfig';
import { getSuccessMessage } from '../../scoring/feedback';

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
    if (this.hipHeightHistory.length < 15) return false;
    const recent = this.hipHeightHistory.slice(-3);
    const older = this.hipHeightHistory.slice(-15, -10);
    const baseline = older.reduce((a, b) => a + b, 0) / older.length;
    const current = recent.reduce((a, b) => a + b, 0) / recent.length;
    // Require a substantial upward hip motion — real jump, not jitter
    return (baseline - current) > 0.08;
  }

  private detectReach(input: MotionInput): boolean {
    const lw = input.leftWrist;
    const rw = input.rightWrist;
    if (!lw || !rw) return false;
    // Require sustained arms-up AND high movement energy
    return (lw.y < 0.25 || rw.y < 0.25) && input.movementEnergy > 0.03;
  }

  private detectSideStep(): 'left' | 'right' | null {
    if (this.bodyCenterHistory.length < 15) return null;
    const start = this.bodyCenterHistory[0];
    const end = this.bodyCenterHistory[this.bodyCenterHistory.length - 1];
    const delta = end.x - start.x;
    // Require substantial lateral movement
    if (Math.abs(delta) > 0.15) {
      return delta > 0 ? 'right' : 'left';
    }
    return null;
  }

  private detectStretch(input: MotionInput): boolean {
    const lw = input.leftWrist;
    const rw = input.rightWrist;
    if (!lw || !rw) return false;
    const wristSpan = Math.abs(lw.x - rw.x);
    // Require arms clearly spread wide AND active movement
    return wristSpan > 0.5 && input.movementEnergy > 0.02;
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.cameraActive) {
      ctx.clearRect(0, 0, width, height);
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#4FC3F7');
      bgGrad.addColorStop(0.7, '#81C784');
      bgGrad.addColorStop(1, '#66BB6A');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Challenge instruction with big bold styling
    const instructions: Record<AthleticsChallenge, { text: string; icon: string; color: string }> = {
      jump: { text: 'JUMP!', icon: '🦘', color: '#E53935' },
      reach: { text: 'REACH UP!', icon: '⭐', color: '#FFB300' },
      sidestep: { text: 'STEP SIDE!', icon: '👈👉', color: '#7B1FA2' },
      stretch: { text: 'STRETCH WIDE!', icon: '🤸', color: '#0288D1' },
    };
    const challenge = instructions[this.currentChallenge];

    // Timer ring for current challenge
    const challengeProgress = this.challengeTimer / ATHLETICS_CONFIG.challengeDurationMs;
    ctx.strokeStyle = challenge.color;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.12, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * challengeProgress);
    ctx.stroke();

    // Challenge text with background pill
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(width / 2 - 160, height * 0.04, 320, 50, 25);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(`${challenge.icon} ${challenge.text} ${challenge.icon}`, width / 2, height * 0.08);

    // Big animated target zones
    const pulse = Math.sin(this.elapsedMs * 0.005) * 0.2 + 1;
    switch (this.currentChallenge) {
      case 'jump': {
        // Puddle at bottom with arrow up
        ctx.fillStyle = 'rgba(33, 150, 243, 0.5)';
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.85, 100 * pulse, 25 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        // Up arrow
        ctx.fillStyle = '#E53935';
        ctx.font = `bold ${60 * pulse}px system-ui`;
        ctx.fillText('⬆', width * 0.5, height * 0.7);
        break;
      }
      case 'reach': {
        // Big stars at top
        ctx.font = `${50 * pulse}px system-ui`;
        ctx.fillText('⭐', width * 0.25, height * 0.25);
        ctx.fillText('⭐', width * 0.5, height * 0.18);
        ctx.fillText('⭐', width * 0.75, height * 0.25);
        // Arrow up
        ctx.fillStyle = '#FFB300';
        ctx.font = 'bold 40px system-ui';
        ctx.fillText('🙌 Hands up! 🙌', width * 0.5, height * 0.42);
        break;
      }
      case 'sidestep': {
        // Big arrows left and right
        ctx.fillStyle = 'rgba(123, 31, 162, 0.4)';
        ctx.beginPath();
        ctx.arc(width * 0.15, height * 0.5, 60 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(width * 0.85, height * 0.5, 60 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `bold ${70 * pulse}px system-ui`;
        ctx.fillText('👈', width * 0.15, height * 0.52);
        ctx.fillText('👉', width * 0.85, height * 0.52);
        break;
      }
      case 'stretch': {
        // Targets on sides
        ctx.fillStyle = 'rgba(2, 136, 209, 0.4)';
        ctx.beginPath();
        ctx.arc(width * 0.08, height * 0.4, 50 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(width * 0.92, height * 0.4, 50 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 36px system-ui';
        ctx.fillStyle = '#0288D1';
        ctx.fillText('← stretch arms →', width * 0.5, height * 0.55);
        break;
      }
    }

    // Running computer opponents along the bottom
    const trackY = height * 0.88;
    const runners = ['🐕', '🐈', '🐇'];
    for (let i = 0; i < runners.length; i++) {
      const speed = 0.3 + i * 0.15;
      const runnerX = ((this.elapsedMs * speed * 0.001) % 1.2 - 0.1) * width;
      ctx.font = '32px system-ui';
      ctx.fillText(runners[i], runnerX, trackY + i * 20);
    }

    // Action confirmation
    if (this.actionDetected) {
      ctx.fillStyle = `rgba(56, 168, 115, 0.2)`;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 60px system-ui';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#38a873';
      ctx.shadowBlur = 15;
      ctx.fillText('✓ NICE!', width / 2, height * 0.45);
      ctx.shadowBlur = 0;
    }
  }

  getState(): GameState {
    return { ...this.state };
  }
}
