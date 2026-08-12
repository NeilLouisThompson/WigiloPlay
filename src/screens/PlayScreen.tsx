import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { getGame } from '../engine/GameRegistry';
import { GameLoop } from '../engine/GameLoop';
import { setupCanvas } from '../engine/Renderer';
import { MotionMeter } from '../components/MotionMeter';
import { formatTime } from '../utils/time';
import { DemoMotionSource } from '../tracking/sources/DemoMotionSource';
import type { FrameDiffMotionSource } from '../tracking/sources/FrameDiffMotionSource';
import type { GameSession, GameState, FeedbackEvent } from '../engine/GameDefinition';
import type { MotionInput } from '../tracking/types';

export function PlayScreen() {
  const navigate = useNavigate();
  const { selectedGame, difficulty, durationMs, motionSource, setMotionSource, latestInput, setLatestInput, setLastResult, recordScore } = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const loopRef = useRef<GameLoop | null>(null);
  const sessionRef = useRef<GameSession | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [paused, setPaused] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackEvent | null>(null);
  const [showVideo, setShowVideo] = useState(false);
  const latestInputRef = useRef<MotionInput | null>(latestInput);
  const startedRef = useRef(false);

  useEffect(() => {
    latestInputRef.current = latestInput;
  }, [latestInput]);

  useEffect(() => {
    if (!selectedGame || !canvasRef.current || startedRef.current) return;
    startedRef.current = true;

    let source = motionSource;
    if (!source) {
      source = new DemoMotionSource();
      setMotionSource(source);
      void source.start();
    }

    const isCameraActive = source.kind === 'camera';

    // Wire live video element for camera mode
    if (isCameraActive && videoRef.current) {
      const camSource = source as FrameDiffMotionSource;
      const srcStream = camSource.getStream();
      if (srcStream) {
        videoRef.current.srcObject = srcStream;
        void videoRef.current.play();
        setShowVideo(true);
      }
    }

    const game = getGame(selectedGame);
    const session = game.createSession({
      difficulty,
      durationMs,
      cameraActive: isCameraActive,
      onScore: () => { setGameState(session.getState()); },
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

    // If camera: give the video element directly to the game loop for built-in motion detection
    if (isCameraActive && videoRef.current) {
      loop.enableVideoDetection(videoRef.current);
    }

    session.start();
    loop.start();

    const unsub = source.subscribe((input) => {
      latestInputRef.current = input;
    });
    return () => {
      unsub();
      loop.stop();
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [selectedGame, difficulty, durationMs, motionSource, navigate, setLastResult, recordScore, setMotionSource, setLatestInput]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (sessionRef.current) setGameState(sessionRef.current.getState());
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const handlePause = useCallback(() => {
    loopRef.current?.pause();
    sessionRef.current?.pause();
    setPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    loopRef.current?.resume();
    sessionRef.current?.resume();
    setPaused(false);
  }, []);

  const handleRestart = useCallback(() => {
    if (loopRef.current) loopRef.current.stop();
    if (sessionRef.current) sessionRef.current.stop();
    startedRef.current = false;
    setPaused(false);
    navigate('/play');
  }, [navigate]);

  const handleExit = useCallback(() => {
    if (loopRef.current) loopRef.current.stop();
    if (motionSource) motionSource.stop();
    navigate('/');
  }, [navigate, motionSource]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#000' }}>
      {/* Live camera video layer — always updating */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scaleX(-1)',
          display: showVideo ? 'block' : 'none',
        }}
      />

      {/* Game canvas layer — transparent where no game content */}
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />

      {/* HUD */}
      <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 12, alignItems: 'center', zIndex: 5 }}>
        <span style={{ fontWeight: 700, fontSize: '1.4rem', color: '#fff', textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}>
          {gameState?.score ?? 0}
        </span>
        <span style={{ fontSize: '1rem', color: '#fff', textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}>
          {formatTime(gameState?.timeRemainingMs ?? durationMs)}
        </span>
      </div>

      {/* Motion meter */}
      <div style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', zIndex: 5 }}>
        <MotionMeter energy={latestInput?.movementEnergy ?? 0} maxEnergy={0.15} />
      </div>

      {/* Pause button */}
      <button
        onClick={handlePause}
        style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(0,0,0,0.5)', color: '#fff', borderRadius: 16, padding: '10px 18px', fontWeight: 700, fontSize: '1.2rem', zIndex: 5 }}
        aria-label="Pause game"
      >
        ⏸
      </button>

      {/* Feedback announcement */}
      {feedback && (
        <div
          aria-live="polite"
          style={{ position: 'absolute', top: '25%', left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,0.95)', padding: '14px 28px', borderRadius: 20, fontWeight: 700, fontSize: '1.5rem', color: feedback.kind === 'success' ? 'var(--success)' : 'var(--ink)', zIndex: 5, boxShadow: '0 4px 20px rgba(0,0,0,0.2)' }}
        >
          {feedback.message}
        </div>
      )}

      {/* Pause overlay */}
      {paused && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, zIndex: 10 }}>
          <h2 style={{ color: '#fff', fontSize: '2.5rem' }}>Paused</h2>
          <button onClick={handleResume} style={{ padding: '14px 32px', background: 'var(--success)', color: '#fff', borderRadius: 'var(--radius-lg)', fontWeight: 700, fontSize: '1.2rem' }}>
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
