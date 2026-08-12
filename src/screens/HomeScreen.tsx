import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { getAllGames } from '../engine/GameRegistry';
import { GameCard } from '../components/GameCard';
import type { GameId } from '../engine/GameDefinition';

export function HomeScreen() {
  const navigate = useNavigate();
  const { setSelectedGame, bestScores, twoPlayer, setTwoPlayer } = useGame();
  const games = getAllGames();

  const handleSelect = (id: GameId) => {
    setSelectedGame(id);
    navigate('/setup');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 16px', gap: 24, flex: 1, overflowY: 'auto' }}>
      <h1 style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--ink)' }}>WigiloPlay</h1>
      <p style={{ fontSize: '1.1rem', opacity: 0.7, textAlign: 'center' }}>Move your body to play!</p>

      {/* 1P / 2P toggle */}
      <div style={{ display: 'flex', gap: 8, background: 'var(--line)', padding: 4, borderRadius: 999 }}>
        <button
          onClick={() => setTwoPlayer(false)}
          style={{
            padding: '10px 24px', borderRadius: 999, fontWeight: 700,
            background: !twoPlayer ? 'var(--accent-row)' : 'transparent',
            color: !twoPlayer ? '#fff' : 'var(--ink)',
          }}
        >
          👤 1 Player
        </button>
        <button
          onClick={() => setTwoPlayer(true)}
          style={{
            padding: '10px 24px', borderRadius: 999, fontWeight: 700,
            background: twoPlayer ? 'var(--accent-goalie)' : 'transparent',
            color: twoPlayer ? '#fff' : 'var(--ink)',
          }}
        >
          👥 2 Players
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, width: '100%', maxWidth: 640, padding: '0 8px' }}>
        {games.map(game => (
          <GameCard
            key={game.id}
            game={game}
            bestScore={bestScores[game.id]}
            onSelect={() => handleSelect(game.id)}
          />
        ))}
      </div>
      <button
        onClick={() => navigate('/parent')}
        style={{ marginTop: 'auto', opacity: 0.5, fontSize: '0.9rem', padding: '12px 24px' }}
      >
        Grown-ups
      </button>
    </div>
  );
}
