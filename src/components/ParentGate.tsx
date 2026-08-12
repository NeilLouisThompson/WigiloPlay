import { useState, useRef, useCallback } from 'react';

interface ParentGateProps {
  onUnlock: () => void;
}

export function ParentGate({ onUnlock }: ParentGateProps) {
  const [mode, setMode] = useState<'choice' | 'hold' | 'math'>('choice');
  const [holdProgress, setHoldProgress] = useState(0);
  const [mathAnswer, setMathAnswer] = useState('');
  const [mathProblem] = useState(() => {
    const a = Math.floor(Math.random() * 8) + 2;
    const b = Math.floor(Math.random() * 8) + 2;
    return { a, b, answer: a + b };
  });
  const holdInterval = useRef<ReturnType<typeof setInterval>>(null);

  const startHold = useCallback(() => {
    let elapsed = 0;
    holdInterval.current = setInterval(() => {
      elapsed += 100;
      setHoldProgress(elapsed / 3000);
      if (elapsed >= 3000) {
        if (holdInterval.current) clearInterval(holdInterval.current);
        onUnlock();
      }
    }, 100);
  }, [onUnlock]);

  const endHold = useCallback(() => {
    if (holdInterval.current) clearInterval(holdInterval.current);
    setHoldProgress(0);
  }, []);

  const checkMath = useCallback(() => {
    if (parseInt(mathAnswer, 10) === mathProblem.answer) {
      onUnlock();
    }
  }, [mathAnswer, mathProblem, onUnlock]);

  if (mode === 'choice') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 32 }}>
        <h2 style={{ fontSize: '1.5rem' }}>Grown-ups only</h2>
        <p style={{ opacity: 0.7, textAlign: 'center' }}>Choose a way to continue</p>
        <button
          onClick={() => setMode('hold')}
          style={{ padding: '12px 24px', background: 'var(--accent-row)', color: '#fff', borderRadius: 'var(--radius-md)', fontWeight: 600 }}
        >
          Hold button for 3 seconds
        </button>
        <button
          onClick={() => setMode('math')}
          style={{ padding: '12px 24px', background: 'var(--accent-goalie)', color: '#fff', borderRadius: 'var(--radius-md)', fontWeight: 600 }}
        >
          Answer a question
        </button>
      </div>
    );
  }

  if (mode === 'hold') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 32 }}>
        <h2 style={{ fontSize: '1.5rem' }}>Hold the button</h2>
        <button
          onPointerDown={startHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
          style={{
            padding: '20px 40px',
            background: `linear-gradient(90deg, var(--success) ${holdProgress * 100}%, var(--line) ${holdProgress * 100}%)`,
            borderRadius: 'var(--radius-lg)',
            fontWeight: 700,
            fontSize: '1.1rem',
          }}
          aria-label="Hold for 3 seconds to unlock"
        >
          Hold here
        </button>
        <button onClick={() => setMode('choice')} style={{ opacity: 0.6 }}>Back</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 32 }}>
      <h2 style={{ fontSize: '1.5rem' }}>What is {mathProblem.a} + {mathProblem.b}?</h2>
      <input
        type="number"
        value={mathAnswer}
        onChange={(e) => setMathAnswer(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') checkMath(); }}
        style={{ fontSize: '1.5rem', width: 100, textAlign: 'center', padding: 8, borderRadius: 8, border: '2px solid var(--line)' }}
        aria-label="Answer"
      />
      <button
        onClick={checkMath}
        style={{ padding: '12px 24px', background: 'var(--success)', color: '#fff', borderRadius: 'var(--radius-md)', fontWeight: 600 }}
      >
        Check
      </button>
      <button onClick={() => setMode('choice')} style={{ opacity: 0.6 }}>Back</button>
    </div>
  );
}
