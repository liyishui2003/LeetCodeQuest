import { useState, useEffect, useCallback, useRef } from 'react';
import { getUserSettings } from '../services/userService';

/**
 * 死磕模式：倒计时 + 路由拦截 + 主进程通信
 * @returns {{
 *   grindMode, grindLeft, grindMaxSecs, grindCloseWarning,
 *   enableGrind, releaseGrind, handleGrindToggle
 * }}
 */
export function useGrindMode() {
  const [grindMode, setGrindMode]           = useState(false);
  const [grindLeft, setGrindLeft]           = useState(5 * 60);
  const [grindCloseWarning, setGrindCloseWarning] = useState(false);
  const [grindMaxSecs, setGrindMaxSecs]     = useState(5 * 60);
  const grindTimerRef = useRef(null);

  // 启动时拉取用户配置
  useEffect(() => {
    getUserSettings()
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (!data) return;
        const secs = (data.grind_duration_minutes || 5) * 60;
        setGrindMaxSecs(secs);
        setGrindLeft(secs);
      })
      .catch(() => {});
  }, []);

  const showWarning = useCallback(() => {
    setGrindCloseWarning(true);
    setTimeout(() => setGrindCloseWarning(false), 3000);
  }, []);

  const releaseGrind = useCallback(() => {
    setGrindMode(false);
    clearInterval(grindTimerRef.current);
    if (window.electronAPI) window.electronAPI.releaseGrindLock();
  }, []);

  const enableGrind = useCallback(() => {
    setGrindMode(true);
    setGrindLeft(grindMaxSecs);
    if (window.electronAPI) window.electronAPI.setGrindLock(true);
  }, [grindMaxSecs]);

  const handleGrindToggle = useCallback(() => {
    if (!grindMode) {
      enableGrind();
    } else {
      showWarning();
    }
  }, [grindMode, enableGrind, showWarning]);

  // 倒计时
  useEffect(() => {
    if (!grindMode) return;
    grindTimerRef.current = setInterval(() => {
      setGrindLeft(prev => {
        if (prev <= 1) { releaseGrind(); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(grindTimerRef.current);
  }, [grindMode, releaseGrind]);

  // 路由拦截（HashRouter）
  useEffect(() => {
    if (!grindMode) return;
    const blockHash = () => { window.location.hash = '#/problem'; showWarning(); };
    const blockPop  = () => { window.history.pushState(null, '', window.location.href); showWarning(); };
    window.history.pushState(null, '', window.location.href);
    window.addEventListener('hashchange', blockHash);
    window.addEventListener('popstate',   blockPop);
    return () => {
      window.removeEventListener('hashchange', blockHash);
      window.removeEventListener('popstate',   blockPop);
    };
  }, [grindMode, showWarning]);

  // 监听主进程关窗被阻止事件
  useEffect(() => {
    const handler = () => showWarning();
    if (window.electronAPI) window.electronAPI.onCloseBlocked(handler);
    return () => {
      if (window.electronAPI) window.electronAPI.offCloseBlocked(handler);
    };
  }, [showWarning]);

  return {
    grindMode, grindLeft, grindMaxSecs, grindCloseWarning,
    enableGrind, releaseGrind, handleGrindToggle, showGrindWarning: showWarning,
  };
}
