import type { GameDefinition } from '../engine/GameDefinition';

interface GameCardProps {
  game: GameDefinition;
  bestScore?: number;
  onSelect: () => void;
}

export function GameCard({ game, bestScore, onSelect }: GameCardProps) {
  return (
    <button
      onClick={onSelect}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: 24,
        borderRadius: 'var(--radius-lg)',
        background: '#fff',
        boxShadow: 'var(--shadow-soft)',
        border: `3px solid ${game.accentColor}`,
        width: '100%',
        maxWidth: 280,
        textAlign: 'center',
        gap: 8,
      }}
      aria-label={`Play ${game.title}`}
    >
      <span style={{ fontSize: '2rem' }} aria-hidden="true">
        {game.id === 'rowboat' ? '🚣' : game.id === 'windowwash' ? '🧽' : game.id === 'goalie' ? '⚽' : '🏃'}
      </span>
      <span style={{ fontSize: '1.2rem', fontWeight: 700, color: game.accentColor }}>
        {game.title}
      </span>
      <span style={{ fontSize: '0.9rem', color: 'var(--ink)', opacity: 0.7 }}>
        {game.tagline}
      </span>
      {bestScore !== undefined && (
        <span style={{ fontSize: '0.8rem', color: 'var(--success)', fontWeight: 600 }}>
          Best: {bestScore}
        </span>
      )}
    </button>
  );
}
