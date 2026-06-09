import React, { useState, useEffect } from 'react';

const FRAMES = ['  \\o/  ', '   |   ', '  / \\  '];

/**
 * AC 通过庆祝动画覆盖层
 */
export function AcCelebration({ onDone }) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    let count = 0;
    const id = setInterval(() => {
      setFrame(f => (f + 1) % FRAMES.length);
      count++;
      if (count >= 18) { clearInterval(id); onDone(); }
    }, 120);
    return () => clearInterval(id);
  }, [onDone]);

  const ascii = [
    `╔══════════════════════════════╗`,
    `║    ✅  A C C E P T E D  ✅   ║`,
    `║                              ║`,
    `║        ${FRAMES[frame]}              ║`,
    `║     GREAT JOB, CODER!        ║`,
    `╚══════════════════════════════╝`,
  ];

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9998,
      flexDirection: 'column', gap: 8,
    }}>
      <pre style={{
        fontFamily: 'Courier New, monospace',
        fontSize: 16,
        color: '#00ff88',
        textShadow: '0 0 10px #00ff88',
        background: '#0a0a0a',
        padding: '24px 32px',
        border: '2px solid #00ff88',
        borderRadius: 4,
        lineHeight: 1.8,
        userSelect: 'none',
      }}>
        {ascii.join('\n')}
      </pre>
      <button onClick={onDone} style={{
        fontSize: 11, padding: '4px 16px', cursor: 'pointer',
        background: '#d4d0c8', border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
        fontFamily: 'Tahoma, sans-serif',
      }}>关闭</button>
    </div>
  );
}
