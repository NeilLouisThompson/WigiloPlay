import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { BigButton } from '../components/BigButton';

export function ResultScreen() {
  const navigate = useNavigate();
  const { lastResult } = useGame();

  const score = lastResult?.score ?? 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24, padding: 32, flex: 1, textAlign: 'center' }}>
      <h1 style={{ fontSize: '2.5rem', color: 'var(--success)' }}>Well done!</h1>
      <div style={{ fontSize: '3rem', fontWeight: 800 }} aria-live="polite">
        {score}
      </div>
      <p style={{ fontSize: '1.1rem', opacity: 0.7 }}>points scored</p>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
        <BigButton onClick={() => navigate('/play')} color="var(--success)">
          Play again
        </BigButton>
        <BigButton onClick={() => navigate('/')} color="var(--accent-row)">
          Choose another game
        </BigButton>
      </div>
    </div>
  );
}
