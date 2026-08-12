import type { ReactNode } from 'react';

interface BigButtonProps {
  children: ReactNode;
  onClick: () => void;
  color?: string;
  disabled?: boolean;
}

export function BigButton({ children, onClick, color = 'var(--accent-row)', disabled = false }: BigButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px 32px',
        fontSize: '1.25rem',
        fontWeight: 700,
        color: '#fff',
        background: color,
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-soft)',
        opacity: disabled ? 0.5 : 1,
        transition: 'transform 0.1s',
        minHeight: 56,
      }}
      aria-disabled={disabled}
    >
      {children}
    </button>
  );
}
