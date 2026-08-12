import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { getGame } from '../engine/GameRegistry';
import { GameLoop } from '../engine/GameLoop';
import { setupCanvas } from '../engine/Renderer';
import { MotionMeter } from '../components/MotionMeter';
import { formatTime } from '../utils/time';
import { DemoMotionSource } from '../tracking/sources/DemoMotionSource';
import type { GameSession, GameState, FeedbackEvent } from '../engine/GameDefinition';
import type { MotionInput } from '../tracking/types';

export function PlayScreen() {
  const navigate = useNavigate();
  const { selectedGame, difficulty, durationMs, motionSource, setMotionSource, latestInput, setLatestInput, setLastResult, recordScore } = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<GameLoop | null>(null);
  const sessionRef = useRef<GameSession | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [paused, setPaused] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackEvent | null>(null);
  const latestInputRef = useRef<MotionInput | null>(latestInput);
  const startedRef = useRef(false);

  useEffect(() => {
    latestInputRef.current = latestInput;
  }, [latestInput]);

  useEffect(() => {
    if (!selectedGame || !canvasRef.current || startedRef.current) return;
    startedRef.current = true;

    // Ensure we have a motion source — fallback to demo if none available
    let source = motionSource;
    if (!source) {
      source = new DemoMotionSource();
      setMotionSource(source);
      void source.start();
    }

    const game = getGame(selectedGame);
    const isCameraActive = source.kind === 'camera';
    const session = game.createSession({
      difficulty,
      durationMs,
      cameraActive: isCameraActive,
      onScore: () => {
        setGameState(session.getState());
      },
      onFeedback: (event) => {
        setFeedback(event);
        setGameState(session.getState());
        setTimeout(() => setFeedback(null), 1500);
      },
      onFinish: (finalState) => {
        setLastResult(finalState);
        recordScore(selectedGame, finalState.score);
        loop.stop();
        navigate('/result');
      },
    });
    sessionRef.current = session;

    const canvas = canvasRef.current;
    setupCanvas(canvas);
    const loop = new GameLoop(() => latestInputRef.current);
    loop.setCanvas(canvas);
    loop.setSession(session);
    loopRef.current = loop;

    // If camera source, pipe the video into the game loop as background
    if (source.kind === 'camera') {
      const camSource = source as import('../tracking/sources/CameraMotionSource').CameraMotionSource;
      const video = camSource.getVideoElement();
      if (video && video.paused) {
        void video.play();
      }
      loop.setVideo(video);
    }

    session.start();
    loop.start();

    const unsub = source.subscribe((input) => {
      latestInputRef.current = input;
      setLatestInput(input);
    });
    return () => {
      unsub();
      loop.stop();
    };
  }, [selectedGame, difficulty, durationMs, motionSource, navigate, setLastResult, recordScore, setMotionSource, setLatestInput]);

  // Update displayed state periodically
  useEffect(() => {
    const interval = setInterval(() => {
      if (sessionRef.current) {
        setGameState(sessionRef.current.getState());
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const handlePause = useCallback(() => {
    if (loopRef.current) {
      loopRef.current.pause();
      sessionRef.current?.pause();
      setPaused(true);
    }
  }, []);

  const handleResume = useCallback(() => {
    if (loopRef.current) {
      loopRef.current.resume();
      sessionRef.current?.resume();
      setPaused(false);
    }
  }, []);

  const handleRestart = useCallback(() => {
    if (loopRef.current && sessionRef.current) {
      loopRef.current.stop();
      sessionRef.current.stop();
      startedRef.current = false;
      setPaused(false);
      navigate('/play');
    }
  }, [navigate]);

  const handleExit = useCallback(() => {
    if (loopRef.current) loopRef.current.stop();
    if (motionSource) motionSource.stop();
    navigate('/');
  }, [navigate, motionSource]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />

      {/* HUD */}
      <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 12, alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: '1.2rem', color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.5)' }}>
          {gameState?.score ?? 0}
        </span>
        <span style={{ fontSize: '0.9rem', color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.5)' }}>
          {formatTime(gameState?.timeRemainingMs ?? durationMs)}
        </span>
      </div>

      {/* Motion meter */}
      <div style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)' }}>
        <MotionMeter energy={latestInput?.movementEnergy ?? 0} maxEnergy={0.15} />
      </div>

      {/* Pause button */}
      <button
        onClick={handlePause}
        style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(0,0,0,0.3)', color: '#fff', borderRadius: 12, padding: '8px 16px', fontWeight: 600 }}
        aria-label="Pause game"
      >
        ⏸
      </button>

      {/* Feedback announcement */}
      {feedback && (
        <div
          aria-live="polite"
          style={{ position: 'absolute', top: '30%', left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,0.9)', padding: '12px 24px', borderRadius: 16, fontWeight: 700, fontSize: '1.3rem', color: feedback.kind === 'success' ? 'var(--success)' : 'var(--ink)' }}
        >
          {feedback.message}
        </div>
      )}

      {/* Pause overlay */}
      {paused && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <h2 style={{ color: '#fff', fontSize: '2rem' }}>Paused</h2>
          <button onClick={handleResume} style={{ padding: '14px 28px', background: 'var(--success)', color: '#fff', borderRadius: 'var(--radius-lg)', fontWeight: 700, fontSize: '1.1rem' }}>
            Resume
          </button>
          <button onClick={handleRestart} style={{ padding: '12px 24px', background: 'var(--accent-row)', color: '#fff', borderRadius: 'var(--radius-md)', fontWeight: 600 }}>
            Restart
          </button>
          <button onClick={handleExit} style={{ padding: '12px 24px', background: 'rgba(255,255,255,0.2)', color: '#fff', borderRadius: 'var(--radius-md)', fontWeight: 600 }}>
            Exit
          </button>
        </div>
      )}
    </div>
  );
}
