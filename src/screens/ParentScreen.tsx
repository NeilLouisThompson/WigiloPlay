import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../app/GameProvider';
import { ParentGate } from '../components/ParentGate';
import { resetSettings } from '../storage/localStore';
import type { Difficulty } from '../engine/GameDefinition';

export function ParentScreen() {
  const navigate = useNavigate();
  const { difficulty, setDifficulty, durationMs, setDurationMs, soundEnabled, setSoundEnabled, showPreview, setShowPreview } = useGame();
  const [unlocked, setUnlocked] = useState(false);

  if (!unlocked) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
        <ParentGate onUnlock={() => setUnlocked(true)} />
        <button onClick={() => navigate('/')} style={{ marginTop: 24, opacity: 0.5 }}>Back</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', padding: '32px 24px', gap: 24, maxWidth: 480, margin: '0 auto', width: '100%' }}>
      <h1 style={{ fontSize: '1.8rem' }}>Settings</h1>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontWeight: 600 }}>Difficulty</span>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as Difficulty)}
          style={{ padding: 10, borderRadius: 8, border: '2px solid var(--line)', fontSize: '1rem' }}
        >
          <option value="gentle">Gentle</option>
          <option value="standard">Standard</option>
          <option value="energetic">Energetic</option>
        </select>
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontWeight: 600 }}>Session length</span>
        <select
          value={durationMs}
          onChange={(e) => setDurationMs(Number(e.target.value))}
          style={{ padding: 10, borderRadius: 8, border: '2px solid var(--line)', fontSize: '1rem' }}
        >
          <option value={60000}>60 seconds</option>
          <option value={90000}>90 seconds</option>
          <option value={120000}>120 seconds</option>
        </select>
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} />
        <span>Sound effects</span>
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={showPreview} onChange={(e) => setShowPreview(e.target.checked)} />
        <span>Show camera preview</span>
      </label>

      <div style={{ marginTop: 16, padding: 16, background: 'var(--line)', borderRadius: 'var(--radius-md)' }}>
        <h3 style={{ marginBottom: 8, fontSize: '1rem' }}>Privacy</h3>
        <p style={{ fontSize: '0.9rem', lineHeight: 1.5, opacity: 0.8 }}>
          No video or movement data ever leaves this device. The camera is used only to detect motion locally.
          No data is sent to any server. There are no accounts and no analytics.
        </p>
      </div>

      <button
        onClick={() => { resetSettings(); navigate('/'); }}
        style={{ padding: '12px 20px', background: '#e57373', color: '#fff', borderRadius: 'var(--radius-md)', fontWeight: 600, alignSelf: 'flex-start' }}
      >
        Reset all data
      </button>

      <button onClick={() => navigate('/')} style={{ padding: '12px 24px', alignSelf: 'flex-start', opacity: 0.6 }}>
        Back to games
      </button>
    </div>
  );
}
