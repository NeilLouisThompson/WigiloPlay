import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { getGame } from '../engine/GameRegistry';
import { GameLoop } from '../engine/GameLoop';
import { setupCanvas } from '../engine/Renderer';
import { MotionMeter } from '../components/MotionMeter';
import { formatTime } from '../utils/time';
import { DemoMotionSource } from '../tracking/sources/DemoMotionSource';
import { FrameDiffMotionSource } from '../tracking/sources/FrameDiffMotionSource';
import type { GameSession, GameState, FeedbackEvent } from '../engine/GameDefinition';
import type { MotionInput } from '../tracking/types';

export function PlayScreen() {
  const navigate = useNavigate();
  const { selectedGame, difficulty, durationMs, motionSource, setMotionSource, latestInput, setLatestInput, setLastResult, recordScore, twoPlayer } = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const loopRef = useRef<GameLoop | null>(null);
  const sessionRef = useRef<GameSession | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [paused, setPaused] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackEvent | null>(null);
  const [showInstruction, setShowInstruction] = useState(true);
  const latestInputRef = useRef<MotionInput | null>(latestInput);

  useEffect(() => { latestInputRef.current = latestInput; }, [latestInput]);

  // Hide instruction overlay after 4 seconds
  useEffect(() => {
    setShowInstruction(true);
    const t = setTimeout(() => setShowInstruction(false), 4000);
    return () => clearTimeout(t);
  }, [selectedGame]);

  // Wire stream to video element and enable video detection whenever both are ready
  useEffect(() => {
    if (!motionSource || motionSource.kind !== 'camera' || !videoRef.current) return;
    const cam = motionSource as FrameDiffMotionSource;
    const stream = cam.getStream();
    if (!stream) return;
    if (videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
      void videoRef.current.play();
    }
    if (loopRef.current) {
      loopRef.current.enableVideoDetection(videoRef.current);
    }
  });

  // Main game setup — runs once per selectedGame change
  useEffect(() => {
    if (!selectedGame || !canvasRef.current) return;

    let source = motionSource;
    if (!source) {
      source = new DemoMotionSource();
      setMotionSource(source);
      void source.start();
    }

    const isCameraActive = source.kind === 'camera';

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

    if (isCameraActive && videoRef.current) {
      const stream = (source as FrameDiffMotionSource).getStream();
      if (stream && videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play();
      }
      loop.enableVideoDetection(videoRef.current);
    }

    if (twoPlayer) {
      loop.enableTwoPlayer();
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
  }, [selectedGame, difficulty, durationMs, motionSource, navigate, setLastResult, recordScore, setMotionSource, setLatestInput, twoPlayer]);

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
        }}
      />
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
      {twoPlayer ? (
        <>
          <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 5, background: 'rgba(43, 127, 255, 0.85)', color: '#fff', padding: '8px 16px', borderRadius: 12, fontWeight: 800, fontSize: '1.2rem' }}>
            P1: {Math.round((gameState?.score ?? 0) / 2)}
          </div>
          <div style={{ position: 'absolute', top: 12, right: 60, zIndex: 5, background: 'rgba(243, 111, 86, 0.85)', color: '#fff', padding: '8px 16px', borderRadius: 12, fontWeight: 800, fontSize: '1.2rem' }}>
            P2: {Math.round((gameState?.score ?? 0) / 2)}
          </div>
          <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 5, background: 'rgba(0,0,0,0.6)', color: '#fff', padding: '6px 14px', borderRadius: 12, fontWeight: 700 }}>
            {formatTime(gameState?.timeRemainingMs ?? durationMs)}
          </div>
        </>
      ) : (
        <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 12, alignItems: 'center', zIndex: 5 }}>
          <span style={{ fontWeight: 700, fontSize: '1.4rem', color: '#fff', textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}>
            {gameState?.score ?? 0}
          </span>
          <span style={{ fontSize: '1rem', color: '#fff', textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}>
            {formatTime(gameState?.timeRemainingMs ?? durationMs)}
          </span>
        </div>
      )}
      <div style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', zIndex: 5 }}>
        <MotionMeter energy={latestInput?.movementEnergy ?? 0} maxEnergy={0.15} />
      </div>
      <button
        onClick={handlePause}
        style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(0,0,0,0.5)', color: '#fff', borderRadius: 16, padding: '10px 18px', fontWeight: 700, fontSize: '1.2rem', zIndex: 5 }}
        aria-label="Pause game"
      >
        ⏸
      </button>
      {showInstruction && selectedGame && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 20,
            background: 'linear-gradient(135deg, rgba(43,127,255,0.95), rgba(122,84,216,0.95))',
            color: '#fff',
            padding: '32px 48px',
            borderRadius: 32,
            fontWeight: 900,
            fontSize: '2.2rem',
            textAlign: 'center',
            boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
            maxWidth: '80%',
            animation: 'wigiloPulse 1s ease-out',
          }}
        >
          <div style={{ fontSize: '3rem', marginBottom: 12 }}>
            {selectedGame === 'rowboat' ? '🚣' : selectedGame === 'windowwash' ? '🧽' : selectedGame === 'goalie' ? '⚽' : '🏃'}
          </div>
          {getGame(selectedGame).instruction}
        </div>
      )}
      {feedback && (
        <div
          aria-live="polite"
          style={{ position: 'absolute', top: '25%', left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,0.95)', padding: '14px 28px', borderRadius: 20, fontWeight: 700, fontSize: '1.5rem', color: feedback.kind === 'success' ? 'var(--success)' : 'var(--ink)', zIndex: 5, boxShadow: '0 4px 20px rgba(0,0,0,0.2)' }}
        >
          {feedback.message}
        </div>
      )}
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
