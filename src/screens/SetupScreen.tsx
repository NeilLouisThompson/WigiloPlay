import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame, DemoMotionSource } from '../app/GameProvider';
import { CameraMotionSource } from '../tracking/sources/CameraMotionSource';
import { SafetyNotice } from '../components/SafetyNotice';
import { BigButton } from '../components/BigButton';

export function SetupScreen() {
  const navigate = useNavigate();
  const { safetyAcknowledged, setSafetyAcknowledged, setMotionSource, setLatestInput } = useGame();
  const [status, setStatus] = useState<'safety' | 'camera' | 'framing' | 'denied'>('safety');
  const [framingConfidence, setFramingConfidence] = useState(0);
  const [framingTimer, setFramingTimer] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Connect stream to video element when available
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      void videoRef.current.play();
    }
    return () => {
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [stream, status]);

  const startCamera = useCallback(async () => {
    setStatus('camera');
    try {
      const source = new CameraMotionSource();
      await source.start();
      setMotionSource(source);

      // Get stream for preview
      const srcVideo = source.getVideoElement();
      if (srcVideo && srcVideo.srcObject) {
        setStream(srcVideo.srcObject as MediaStream);
      }
      setStatus('framing');

      let stableTime = 0;
      const unsub = source.subscribe((input) => {
        setLatestInput(input);
        setFramingConfidence(input.confidence);
        if (input.confidence > 0.5) {
          stableTime += 16;
          setFramingTimer(stableTime);
          if (stableTime >= 2000) {
            unsub();
            navigate('/play');
          }
        } else {
          stableTime = 0;
          setFramingTimer(0);
        }
      });
    } catch {
      setStatus('denied');
    }
  }, [navigate, setMotionSource, setLatestInput]);

  const startDemo = useCallback(() => {
    const source = new DemoMotionSource();
    setMotionSource(source);
    void source.start();
    source.subscribe((input) => { setLatestInput(input); });
    navigate('/play');
  }, [navigate, setMotionSource, setLatestInput]);

  if (!safetyAcknowledged || status === 'safety') {
    return (
      <SafetyNotice onAcknowledge={() => { setSafetyAcknowledged(true); setStatus('camera'); }} />
    );
  }

  if (status === 'denied') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: 32, textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem' }}>No camera? No problem!</h2>
        <p style={{ maxWidth: 360, lineHeight: 1.6, opacity: 0.7 }}>
          You can still play using our demo mode.
        </p>
        <BigButton onClick={startDemo}>Play without camera</BigButton>
        <button onClick={startCamera} style={{ opacity: 0.6, marginTop: 8 }}>Try camera again</button>
      </div>
    );
  }

  if (status === 'framing') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: 32, textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem' }}>Stand where we can see you</h2>
        <div style={{
          width: 300,
          height: 420,
          border: framingConfidence > 0.5 ? '4px solid var(--success)' : '3px dashed var(--line)',
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          position: 'relative',
          background: '#111',
          transition: 'border-color 0.3s',
        }}>
          {/* Live camera preview */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
          />
          {/* Human silhouette guide */}
          <svg
            viewBox="0 0 200 400"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 2, pointerEvents: 'none', opacity: framingConfidence > 0.5 ? 0.15 : 0.45, transition: 'opacity 0.5s' }}
          >
            <circle cx="100" cy="55" r="26" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" />
            <ellipse cx="100" cy="165" rx="38" ry="68" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" />
            <line x1="62" y1="125" x2="32" y2="200" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="138" y1="125" x2="168" y2="200" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="82" y1="230" x2="72" y2="345" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
            <line x1="118" y1="230" x2="128" y2="345" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
          </svg>
          {framingConfidence > 0.5 && (
            <div style={{ position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)', background: 'rgba(56,168,115,0.9)', color: '#fff', padding: '6px 16px', borderRadius: 20, fontWeight: 600, fontSize: '0.9rem', zIndex: 3 }}>
              Great! Hold still... {Math.round(framingTimer / 20)}%
            </div>
          )}
        </div>
        {framingConfidence <= 0.5 && (
          <p style={{ opacity: 0.7, maxWidth: 320 }}>Step back so your whole body fits inside the outline.</p>
        )}
        <button onClick={startDemo} style={{ opacity: 0.6 }}>Skip — use demo mode</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: 32, textAlign: 'center' }}>
      <h2 style={{ fontSize: '1.5rem' }}>Ready to move?</h2>
      <p style={{ opacity: 0.7, maxWidth: 360, lineHeight: 1.6 }}>
        The camera stays on your device. We only read your movement.
      </p>
      <BigButton onClick={startCamera} color="var(--success)">Turn on camera</BigButton>
      <button onClick={startDemo} style={{ opacity: 0.6, marginTop: 8 }}>Play without camera</button>
    </div>
  );
}
