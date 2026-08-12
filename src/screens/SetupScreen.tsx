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

  // When framing, mount the video element into the container
  useEffect(() => {
    if (status === 'framing' && videoContainerRef.current && cameraSourceRef.current) {
      const video = cameraSourceRef.current.getVideoElement();
      if (video) {
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'cover';
        video.style.transform = 'scaleX(-1)';
        video.style.borderRadius = '20px';
        videoContainerRef.current.innerHTML = '';
        videoContainerRef.current.appendChild(video);
      }
    }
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
          if (stableTime >= 1000) {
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
            width: 280,
            height: 380,
            border: framingConfidence > 0.5 ? '4px solid var(--success)' : '3px dashed var(--line)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            position: 'relative',
            background: '#000',
            transition: 'border-color 0.3s',
          }}
        />
        {framingConfidence > 0.5 ? (
          <p style={{ color: 'var(--success)', fontWeight: 600 }}>
            Hold still... {Math.round(framingTimer / 10)}%
          </p>
        ) : (
          <p style={{ opacity: 0.7, maxWidth: 320 }}>Step back so your whole body fits in the frame.</p>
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
