import { useState, useEffect, useRef } from 'react';

/**
 * 题目计时器：每次 key 变更时重置
 * @param {string} key - 通常传 problemSlug，slug 变化时自动重置计时
 * @returns {{ timerSeconds: number, formatTime: Function }}
 */
export function useTimer(key) {
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    setTimerSeconds(0);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimerSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [key]);

  const formatTime = (s) => {
    const h   = Math.floor(s / 3600);
    const m   = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return [h, m, sec].map(n => String(n).padStart(2, '0')).join(':');
  };

  return { timerSeconds, formatTime };
}
