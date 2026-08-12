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
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const cameraSourceRef = useRef<CameraMotionSource | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Create a separate preview video from the same stream (don't steal the source's video)
  useEffect(() => {
    if (status === 'framing' && videoContainerRef.current && cameraSourceRef.current) {
      const sourceVideo = cameraSourceRef.current.getVideoElement();
      if (sourceVideo && sourceVideo.srcObject) {
        const preview = document.createElement('video');
        preview.srcObject = sourceVideo.srcObject;
        preview.playsInline = true;
        preview.muted = true;
        preview.style.width = '100%';
        preview.style.height = '100%';
        preview.style.objectFit = 'cover';
        preview.style.transform = 'scaleX(-1)';
        preview.style.borderRadius = '20px';
        videoContainerRef.current.innerHTML = '';
        videoContainerRef.current.appendChild(preview);
        void preview.play();
        previewVideoRef.current = preview;
      }
    }
    return () => {
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = null;
        previewVideoRef.current = null;
      }
    };
  }, [status]);

  const startCamera = useCallback(async () => {
    setStatus('camera');
    try {
      const source = new CameraMotionSource();
      await source.start();
      cameraSourceRef.current = source;
      setMotionSource(source);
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
          You can still play using our demo mode. The games will move on their own so you can see how they work.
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
        <div
          ref={videoContainerRef}
          style={{
            width: 300,
            height: 420,
            border: framingConfidence > 0.5 ? '4px solid var(--success)' : '3px dashed var(--line)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            position: 'relative',
            background: '#111',
            transition: 'border-color 0.3s',
          }}
        >
          {/* Human silhouette overlay — stand inside this shape */}
          <svg
            viewBox="0 0 200 400"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              zIndex: 2,
              pointerEvents: 'none',
              opacity: framingConfidence > 0.5 ? 0.15 : 0.5,
              transition: 'opacity 0.5s',
            }}
          >
            {/* Head */}
            <circle cx="100" cy="60" r="28" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" />
            {/* Body */}
            <ellipse cx="100" cy="170" rx="40" ry="70" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" />
            {/* Left arm */}
            <line x1="60" y1="130" x2="30" y2="200" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
            {/* Right arm */}
            <line x1="140" y1="130" x2="170" y2="200" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
            {/* Left leg */}
            <line x1="80" y1="235" x2="70" y2="350" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
            {/* Right leg */}
            <line x1="120" y1="235" x2="130" y2="350" stroke="#fff" strokeWidth="3" strokeDasharray="8 4" strokeLinecap="round" />
          </svg>
          {framingConfidence > 0.5 && (
            <div style={{
              position: 'absolute',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(56, 168, 115, 0.9)',
              color: '#fff',
              padding: '6px 16px',
              borderRadius: 20,
              fontWeight: 600,
              fontSize: '0.9rem',
              zIndex: 3,
            }}>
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

  // Camera permission request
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
