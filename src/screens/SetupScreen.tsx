import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { FrameDiffMotionSource } from '../tracking/sources/FrameDiffMotionSource';

export function SetupScreen() {
  const navigate = useNavigate();
  const { setMotionSource, setLatestInput, twoPlayer } = useGame();
  const [countdown, setCountdown] = useState(5);
  const [cameraReady, setCameraReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const source = new FrameDiffMotionSource();
    source.start().then(() => {
      setMotionSource(source);
      const stream = source.getStream();
      if (videoRef.current && stream) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play();
      }
      setCameraReady(true);
      source.subscribe((input) => setLatestInput(input));
    }).catch(() => {
      // Camera denied — go straight to play with demo
      navigate('/play');
    });
  }, [setMotionSource, setLatestInput, navigate]);

  // Countdown timer
  useEffect(() => {
    if (!cameraReady) return;
    if (countdown <= 0) {
      navigate('/play');
      return;
    }
    const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cameraReady, countdown, navigate]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* Live camera feed */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', opacity: cameraReady ? 1 : 0 }}
      />

      {/* Silhouette overlay — 1 or 2 players */}
      {twoPlayer ? (
        <>
          <svg viewBox="0 0 200 400" style={{ position: 'absolute', left: '10%', width: '25%', maxWidth: 150, height: '65%', maxHeight: 380, opacity: 0.5, pointerEvents: 'none' }}>
            <circle cx="100" cy="55" r="26" fill="none" stroke="#4d90fe" strokeWidth="4" strokeDasharray="8 4" />
            <ellipse cx="100" cy="165" rx="38" ry="68" fill="none" stroke="#4d90fe" strokeWidth="4" strokeDasharray="8 4" />
            <line x1="62" y1="125" x2="32" y2="200" stroke="#4d90fe" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="138" y1="125" x2="168" y2="200" stroke="#4d90fe" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="82" y1="230" x2="72" y2="345" stroke="#4d90fe" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="118" y1="230" x2="128" y2="345" stroke="#4d90fe" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <text x="100" y="395" textAnchor="middle" fill="#4d90fe" fontSize="24" fontWeight="bold">P1</text>
          </svg>
          <svg viewBox="0 0 200 400" style={{ position: 'absolute', right: '10%', width: '25%', maxWidth: 150, height: '65%', maxHeight: 380, opacity: 0.5, pointerEvents: 'none' }}>
            <circle cx="100" cy="55" r="26" fill="none" stroke="#f36f56" strokeWidth="4" strokeDasharray="8 4" />
            <ellipse cx="100" cy="165" rx="38" ry="68" fill="none" stroke="#f36f56" strokeWidth="4" strokeDasharray="8 4" />
            <line x1="62" y1="125" x2="32" y2="200" stroke="#f36f56" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="138" y1="125" x2="168" y2="200" stroke="#f36f56" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="82" y1="230" x2="72" y2="345" stroke="#f36f56" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="118" y1="230" x2="128" y2="345" stroke="#f36f56" strokeWidth="4" strokeDasharray="8 4" strokeLinecap="round" />
            <text x="100" y="395" textAnchor="middle" fill="#f36f56" fontSize="24" fontWeight="bold">P2</text>
          </svg>
        </>
      ) : (
        <svg viewBox="0 0 200 400" style={{ position: 'absolute', width: '40%', maxWidth: 200, height: '70%', maxHeight: 400, opacity: 0.4, pointerEvents: 'none' }}>
          <circle cx="100" cy="55" r="26" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" />
          <ellipse cx="100" cy="165" rx="38" ry="68" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" />
          <line x1="62" y1="125" x2="32" y2="200" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
          <line x1="138" y1="125" x2="168" y2="200" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
          <line x1="82" y1="230" x2="72" y2="345" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
          <line x1="118" y1="230" x2="128" y2="345" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
        </svg>
      )}

      {/* Countdown */}
      <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, zIndex: 5 }}>
        {cameraReady ? (
          <>
            <div style={{ fontSize: '6rem', fontWeight: 900, color: '#fff', textShadow: '0 4px 20px rgba(0,0,0,0.6)' }}>
              {countdown}
            </div>
            <p style={{ color: '#fff', fontSize: '1.2rem', textShadow: '0 2px 8px rgba(0,0,0,0.6)', textAlign: 'center' }}>
              Stand in the outline — game starts soon!
            </p>
          </>
        ) : (
          <p style={{ color: '#fff', fontSize: '1.2rem' }}>Starting camera...</p>
        )}
      </div>
    </div>
  );
}
