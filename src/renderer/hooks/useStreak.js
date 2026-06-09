import { useState, useEffect, useCallback } from 'react';
import { getStreak } from '../services/userService';
import { getProblemsMap } from '../services/problemService';
import { getUnsolvedWrongProblems } from '../services/problemService';
import { getUserSettings } from '../services/userService';

/**
 * Streak / 进度 / 用户配置 / 错题数 统一轮询
 */
export function useStreak(interval = 30000) {
  const [streak, setStreak]           = useState(0);
  const [solved, setSolved]           = useState(0);
  const [total, setTotal]             = useState(15);
  const [wrongCount, setWrongCount]   = useState(0);
  const [userSettings, setUserSettings] = useState({
    nickname: 'Player 1',
    avatar: '🧑‍💻',
    grind_duration_minutes: 300,
    pomodoro_work_minutes: 25,
    pomodoro_break_minutes: 5,
    email: '',
    smtp_auth_code: '',
    reminder_enabled: 0,
    reminder_hour: 9,
    reminder_minute: 0,
  });

  const fetchAll = useCallback(async () => {
    try {
      const [streakRes, mapRes, settingsRes, wrongRes] = await Promise.all([
        getStreak(),
        getProblemsMap(),
        getUserSettings(),
        getUnsolvedWrongProblems(),
      ]);

      if (streakRes.ok) {
        const data = await streakRes.json();
        setStreak(data.streak || 0);
        setSolved(data.solved || 0);
      }
      if (mapRes.ok) {
        const mapData = await mapRes.json();
        setTotal((mapData.nodes || []).length || 15);
      }
      if (settingsRes.ok) {
        const settings = await settingsRes.json();
        setUserSettings(prev => ({ ...prev, ...settings }));
      }
      if (wrongRes.ok) {
        const wrongData = await wrongRes.json();
        setWrongCount(wrongData.length || 0);
      }
    } catch { /* 忽略网络错误 */ }
  }, []);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, interval);
    return () => clearInterval(id);
  }, [fetchAll, interval]);

  return { streak, solved, total, wrongCount, userSettings, setUserSettings, fetchAll };
}
