import { useState, useCallback } from 'react';
import { getAiHealth } from '../services/aiService';

const INITIAL = {
  checking: true,
  online:   false,
  mode:     'disabled',
  message:  '正在检测 AI 知识库状态...',
};

/**
 * RAG / AI 健康检测（手动触发或挂载时触发）
 * @returns {{ ragHealth, fetchRagHealth }}
 */
export function useRagHealth() {
  const [ragHealth, setRagHealth] = useState(INITIAL);

  const fetchRagHealth = useCallback(async () => {
    setRagHealth(prev => ({ ...prev, checking: true }));
    try {
      const res    = await getAiHealth();
      if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
      const health = await res.json();

      const serviceOnline  = health.status === 'ok';
      const llmAvailable   = health.llm_available === true;
      const mode           = health.rag_mode || 'disabled';
      let   message        = '';

      if (!serviceOnline) {
        message = '✗ AI 服务异常';
      } else if (!llmAvailable) {
        message = mode === 'fallback'
          ? `⚡ 降级模式（无API Key）· ${health.fallback_kb_size || 0} 条知识`
          : '⚠ 未配置 DEEPSEEK_API_KEY，LLM 不可用';
      } else if (mode === 'vector') {
        message = `✓ 向量检索 · ${health.kb_size || 0} 条知识`;
      } else if (mode === 'fallback') {
        message = `⚡ 关键词模式 · ${health.fallback_kb_size || 0} 条知识`;
      } else {
        message = '在线 · 知识库不可用';
      }

      setRagHealth({
        checking: false,
        online:   serviceOnline,
        mode:     !llmAvailable ? 'no-key' : mode,
        message,
        llmAvailable,
      });
    } catch {
      setRagHealth({
        checking: false,
        online:   false,
        mode:     'offline',
        message:  '✗ AI 服务离线，知识库功能暂不可用',
      });
    }
  }, []);

  return { ragHealth, fetchRagHealth };
}
