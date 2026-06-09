import { API_BASE, AI_BASE } from '../config';
import React, { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Pomodoro 番茄钟组件 — 横向单行布局
 * 时长从 user_settings API 动态读取
 */
function Timer() {
  // 从 API 加载的配置（秒）
  const [workSecs,  setWorkSecs]  = useState(25 * 60);
  const [breakSecs, setBreakSecs] = useState(5  * 60);
  const [configLoaded, setConfigLoaded] = useState(false);

  const [phase,   setPhase]   = useState('work'); // 'work' | 'break'
  const [left,    setLeft]    = useState(25 * 60);
  const [round,   setRound]   = useState(1);
  const [running, setRunning] = useState(false);

  const [toast, setToast] = useState(null);
  const toastRef          = useRef(null);

  // ── 从后端拉取番茄钟配置 ──
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/user-settings`);
        if (!res.ok) return;
        const data = await res.json();
        const work  = (data.pomodoro_work_minutes  || 25) * 60;
        const brk   = (data.pomodoro_break_minutes ||  5) * 60;
        setWorkSecs(work);
        setBreakSecs(brk);
        // 只有还没开始计时时才重置显示值
        setLeft(prev => (prev === 25 * 60 ? work : prev));
      } catch {
        // 网络失败静默降级，使用默认 25/5
      } finally {
        setConfigLoaded(true);
      }
    };
    load();
  }, []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(null), 5000);
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setLeft(prev => {
        if (prev <= 1) {
          if (phase === 'work') {
            const brk = breakSecs;
            showToast(`🍅 专注时间结束！休息 ${Math.round(brk / 60)} 分钟。`);
            setPhase('break');
            setLeft(brk);
          } else {
            showToast(`☕ 休息结束！开始第 ${round + 1} 轮专注。`);
            setPhase('work');
            setRound(r => r + 1);
            setLeft(workSecs);
            setRunning(false);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, phase, round, workSecs, breakSecs, showToast]);

  const fmt2 = (n) => n.toString().padStart(2, '0');
  const timeStr = `${fmt2(Math.floor(left / 60))}:${fmt2(left % 60)}`;

  const total    = phase === 'work' ? workSecs : breakSecs;
  const progress = total > 0 ? 1 - left / total : 0;

  const color = phase === 'work' ? '#ff6600' : '#00cc44';

  // 重置
  const reset = () => {
    setRunning(false);
    setPhase('work');
    setLeft(workSecs);
    setRound(1);
  };

  // XP 小按钮 —— 运行态只变色，边框不变，避免推挤旁边元素
  const btn = (active) => ({
    height: 20,
    minWidth: 22,
    padding: '0 5px',
    fontSize: 10,
    fontFamily: 'Tahoma, sans-serif',
    fontWeight: 'bold',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    lineHeight: '20px',
    background: active ? '#c0d0e8' : '#d4d0c8',
    borderTop:    '1px solid #ffffff',
    borderLeft:   '1px solid #ffffff',
    borderRight:  '1px solid #808080',
    borderBottom: '1px solid #808080',
    color: active ? '#000000' : '#000',
    boxShadow: '1px 1px 0 #000',
  });

  const workMin  = Math.round(workSecs  / 60);
  const breakMin = Math.round(breakSecs / 60);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative' }}>

      {/* 🍅 图标，hover 展示配置 */}
      <span
        style={{ fontSize: 12, flexShrink: 0, cursor: 'default' }}
        title={`番茄钟：专注 ${workMin} 分钟 / 休息 ${breakMin} 分钟`}
      >🍅</span>

      {/* 时间屏 */}
      <div style={{
        fontFamily: '"Courier New", monospace',
        fontSize: 13,
        fontWeight: 'bold',
        color,
        background: '#000',
        padding: '0 6px',
        borderTop:    '1px solid #808080',
        borderLeft:   '1px solid #808080',
        borderRight:  '1px solid #e0e0e0',
        borderBottom: '1px solid #e0e0e0',
        letterSpacing: '1px',
        textShadow: `0 0 4px ${color}aa`,
        lineHeight: '20px',
        height: 22,
        minWidth: 40,
        textAlign: 'center',
        boxSizing: 'border-box',
      }}>{timeStr}</div>

      {/* 进度条 */}
      <div style={{
        width: 72, height: 7,
        background: '#808080',
        borderTop:    '1px solid #606060',
        borderLeft:   '1px solid #606060',
        borderRight:  '1px solid #d8d8d8',
        borderBottom: '1px solid #d8d8d8',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        <div style={{
          width: `${progress * 100}%`,
          height: '100%',
          background: phase === 'work'
            ? 'linear-gradient(90deg, #22aa44 0%, #33cc55 60%, #44dd66 100%)'
            : 'linear-gradient(90deg, #199933 0%, #22bb44 60%, #33cc55 100%)',
          transition: 'width 1s linear',
        }} />
      </div>

      {/* ▶/⏸ 开始/暂停 */}
      <button style={btn(running)} onClick={() => setRunning(r => !r)} title={running ? '暂停' : '开始'}>
        {running ? '⏸' : '▶'}
      </button>

      {/* ↺ 重置 */}
      <button
        style={btn(false)}
        onClick={reset}
        title={`重置（专注 ${workMin} 分钟）`}
      >↺</button>

      {/* 当前阶段标签 */}
      <span style={{
        fontSize: 9,
        color: color,
        fontFamily: 'Tahoma, sans-serif',
        flexShrink: 0,
        fontWeight: 'bold',
        letterSpacing: 0.5,
      }}>
        {phase === 'work' ? '' : '休息'}
      </span>

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'absolute',
          bottom: 'calc(100% + 8px)',
          right: 0,
          minWidth: 190,
          background: '#f5f5f5',
          border: '2px solid',
          borderColor: '#fff #808080 #808080 #fff',
          boxShadow: '2px 2px 5px rgba(0,0,0,0.35)',
          fontFamily: 'Tahoma, sans-serif',
          fontSize: 11,
          zIndex: 9999,
        }}>
          <div style={{
            height: 16,
            background: 'linear-gradient(180deg,#2a2a2a,#1a1a1a)',
            display: 'flex', alignItems: 'center',
            padding: '0 6px', justifyContent: 'space-between',
          }}>
            <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 9 }}>🍅 番茄钟提醒</span>
            <button onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 10, padding: 0 }}>✕</button>
          </div>
          <div style={{ padding: '6px 8px', lineHeight: 1.6, color: '#000' }}>{toast}</div>
        </div>
      )}
    </div>
  );
}

export default Timer;
