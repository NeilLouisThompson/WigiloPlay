interface SafetyNoticeProps {
  onAcknowledge: () => void;
}

export function SafetyNotice({ onAcknowledge }: SafetyNoticeProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: 32, textAlign: 'center' }}>
      <h2 style={{ fontSize: '1.5rem', color: 'var(--ink)' }}>Before you play</h2>
      <p style={{ fontSize: '1.1rem', maxWidth: 400, lineHeight: 1.6 }}>
        Make space around you. Keep away from furniture and other people.
      </p>
      <p style={{ fontSize: '0.95rem', opacity: 0.7, maxWidth: 400 }}>
        The camera stays on your device. We only read movement.
      </p>
      <button
        onClick={onAcknowledge}
        style={{
          padding: '14px 28px',
          background: 'var(--success)',
          color: '#fff',
          borderRadius: 'var(--radius-lg)',
          fontWeight: 700,
          fontSize: '1.1rem',
        }}
      >
        I understand
      </button>
    </div>
  );
}
