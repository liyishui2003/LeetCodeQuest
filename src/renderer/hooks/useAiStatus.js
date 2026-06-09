import { useState, useEffect, useCallback } from 'react';
import { getAiHealth } from '../services/aiService';

/**
 * AI 服务健康状态轮询
 * @returns {{ aiStatus: 'online'|'offline'|'checking', pingAI: Function }}
 */
export function useAiStatus(interval = 15000) {
  const [aiStatus, setAiStatus] = useState('checking');

  const pingAI = useCallback(async () => {
    try {
      const res = await getAiHealth();
      const data = await res.json();
      setAiStatus(data.status === 'ok' ? 'online' : 'offline');
    } catch {
      setAiStatus('offline');
    }
  }, []);

  useEffect(() => {
    pingAI();
    const id = setInterval(pingAI, interval);
    return () => clearInterval(id);
  }, [pingAI, interval]);

  return { aiStatus, pingAI };
}
