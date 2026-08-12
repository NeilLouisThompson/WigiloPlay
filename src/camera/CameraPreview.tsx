import { useEffect, useRef } from 'react';

interface CameraPreviewProps {
  stream: MediaStream | null;
  visible: boolean;
}

export function CameraPreview({ stream, visible }: CameraPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  if (!visible || !stream) return null;

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      style={{
        position: 'absolute',
        bottom: 16,
        right: 16,
        width: 120,
        height: 90,
        borderRadius: 12,
        objectFit: 'cover',
        transform: 'scaleX(-1)',
        opacity: 0.85,
        zIndex: 10,
      }}
    />
  );
}
