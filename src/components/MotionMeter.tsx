interface MotionMeterProps {
  energy: number;
  maxEnergy?: number;
}

export function MotionMeter({ energy, maxEnergy = 1 }: MotionMeterProps) {
  const pct = Math.min(100, (energy / maxEnergy) * 100);
  return (
    <div
      role="meter"
      aria-label="Movement energy"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{
        width: 8,
        height: 120,
        borderRadius: 4,
        background: 'var(--line)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          width: '100%',
          height: `${pct}%`,
          background: 'var(--success)',
          borderRadius: 4,
          transition: 'height 0.1s linear',
        }}
      />
    </div>
  );
}
