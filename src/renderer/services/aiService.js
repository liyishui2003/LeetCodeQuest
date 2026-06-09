import { get, post, del, API_BASE } from './api';

// AI 服务健康检查（通过 Express 代理）
export const getAiHealth = () => get('/api/ai/health', { base: API_BASE, timeout: 5000 });

// AI 代码分析（通过 Express 代理）
export const analyzeCode = (payload) =>
  post('/api/ai/analyze', payload, { base: API_BASE, timeout: 60000 });

export const chatWithAi = (payload) =>
  post('/api/ai/chat', payload, { base: API_BASE, timeout: 120000 });

export const getSessionHistory = (sessionId) =>
  get(`/api/ai/session/${sessionId}`);

export const clearSession = (sessionId) =>
  del(`/api/ai/session/${sessionId}`);
