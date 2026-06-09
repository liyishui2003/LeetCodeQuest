import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageOutlined, DeleteOutlined, SendOutlined } from '@ant-design/icons';
import { ToolCallBadges } from './ToolCallBadges';
import { chatWithAi, getSessionHistory, clearSession } from '../services/aiService';

// ── 行内 Markdown 渲染 ────────────────────────────────────────
function renderMarkdownLine(text) {
  if (!text) return '';
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code style="background:#f0f0f0;padding:1px 4px;font-family:monospace;font-size:11px">$1</code>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

// ── RAG 引用卡片 ──────────────────────────────────────────────
function RagRefCard({ docs }) {
  const [expanded, setExpanded] = React.useState(false);
  if (!docs || docs.length === 0) return null;
  return (
    <div style={{ marginTop: 6, borderTop: '1px dashed #b0d8b0', paddingTop: 5 }}>
      <div
        onClick={() => setExpanded(v => !v)}
        style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', userSelect: 'none' }}
      >
        <span style={{ fontSize: 9, color: '#5a8a5a' }}>📚 参考了 {docs.length} 条知识</span>
        <span style={{ fontSize: 9, color: '#5a8a5a' }}>{expanded ? '▲' : '▼'}</span>
      </div>
      {expanded && (
        <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {docs.map((doc, i) => (
            <div key={i} style={{
              background: '#fff', border: '1px solid #c8e0c8',
              borderLeft: '3px solid #5a8a5a', padding: '4px 7px', fontSize: 10,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                <span style={{ color: '#444444', fontWeight: 'bold' }}>{doc.title}</span>
                <span style={{
                  fontSize: 9, padding: '0 4px',
                  background: doc.relevance >= 0.7 ? '#e8e8e8' : doc.relevance >= 0.4 ? '#f0f0f0' : '#f5f5f5',
                  color:      doc.relevance >= 0.7 ? '#333333' : doc.relevance >= 0.4 ? '#555555' : '#666666',
                  border: '1px solid', borderColor: doc.relevance >= 0.7 ? '#cccccc' : doc.relevance >= 0.4 ? '#dddddd' : '#e0e0e0',
                }}>
                  {(doc.relevance * 100).toFixed(0)}% 相关
                </span>
              </div>
              {doc.tags && <div style={{ color: '#888', fontSize: 9 }}>🏷️ {doc.tags}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 单条气泡 ──────────────────────────────────────────────────
function ChatBubble({ msg }) {
  const isUser   = msg.role === 'user';
  const isSystem = msg.role === 'system';

  if (isSystem) {
    return (
      <div style={{ textAlign: 'center', fontSize: 10, color: '#808080', padding: '4px 0', fontStyle: 'italic' }}>
        — {msg.content} —
      </div>
    );
  }

  // 从 toolCalls 里提取 RAG 命中的知识条目
  const ragDocs = !isUser && msg.toolCalls
    ? (msg.toolCalls.find(tc => tc.tool === 'search_knowledge_base')?.result?.docs || []).filter(d => d.relevance >= 0.3)
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: isUser ? 'row-reverse' : 'row', gap: 6, marginBottom: 8, alignItems: 'flex-start' }}>
      <div style={{
        width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
        background: isUser ? '#444444' : '#555555',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, color: '#fff',
      }}>
        {isUser ? '你' : '🤖'}
      </div>

      <div style={{
        maxWidth: '78%', background: isUser ? '#dce8ff' : '#f0fff0',
        border: '1px solid', borderColor: isUser ? '#99b8f0' : '#90cc90',
        padding: '6px 10px', fontSize: 11, fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
        lineHeight: 1.7, wordBreak: 'break-word',
      }}>
        {!isUser && msg.toolCalls && <ToolCallBadges toolCalls={msg.toolCalls} />}

        {(msg.content || '').split('\n').map((line, i) => (
          <div key={i}
            dangerouslySetInnerHTML={{ __html: renderMarkdownLine(line) || '&nbsp;' }}
            style={{ minHeight: line.trim() ? undefined : 8 }}
          />
        ))}

        {/* RAG 引用卡片：内嵌在气泡底部 */}
        {ragDocs.length > 0 && <RagRefCard docs={ragDocs} />}

        {/* 底部元信息：质量分 + 精炼次数 + 时间 */}
        <div style={{ marginTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {!isUser && msg.qualityScore !== undefined ? (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{
                fontSize: 9, padding: '0 4px',
                background: msg.qualityScore >= 8 ? '#e8e8e8' : msg.qualityScore >= 5 ? '#f0f0f0' : '#f5f5f5',
                color:      msg.qualityScore >= 8 ? '#333333' : msg.qualityScore >= 5 ? '#555555' : '#666666',
                border: '1px solid', borderColor: msg.qualityScore >= 8 ? '#cccccc' : msg.qualityScore >= 5 ? '#dddddd' : '#e0e0e0',
              }}>
                质量 {msg.qualityScore}/10
              </span>
              {msg.retryCount > 0 && (
                <span style={{ fontSize: 9, color: '#888' }}>🔄 精炼 {msg.retryCount}×</span>
              )}
            </div>
          ) : <span />}
          <span style={{ fontSize: 9, color: '#aaa' }}>{msg.time}</span>
        </div>
      </div>
    </div>
  );
}

const QUICK_PROMPTS = [
  { label: '💡 给我提示', text: '给我一个方向性提示，不要直接告诉我答案' },
  { label: '📊 复杂度',   text: '帮我分析这段代码的时间复杂度和空间复杂度' },
  { label: '🔍 边界',     text: '这道题有哪些边界条件需要注意？' },
  { label: '🔄 优化',     text: '当前解法可以怎么优化？' },
];

/**
 * AI 多轮对话面板（浮层）
 *
 * Props:
 *   visible       - 是否展示
 *   onClose       - 关闭回调
 *   problem       - { id, slug, title }
 *   currentCode   - 当前代码
 *   sessionId     - 会话 ID
 *   ragEnabled    - 是否开启 RAG
 */
export function ChatPanel({ visible, onClose, problem, currentCode, sessionId, ragEnabled }) {
  const [chatMessages,  setChatMessages]  = useState([]);
  const [inputText,     setInputText]     = useState('');
  const [isSending,     setIsSending]     = useState(false);
  const [ragMode,       setRagMode]       = useState('hybrid');
  const [minimized,     setMinimized]     = useState(false);
  const chatBottomRef = useRef(null);
  const inputRef      = useRef(null);

  // 自动滚底
  useEffect(() => {
    if (visible && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, visible]);

  // 打开时加载历史
  useEffect(() => {
    if (visible && sessionId && chatMessages.length === 0) {
      getSessionHistory(sessionId)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (!data) return;
          const msgs = (data.messages || [])
            .filter(m => m.role === 'user' || m.role === 'assistant')
            .map(m => ({ role: m.role === 'assistant' ? 'ai' : 'user', content: m.content, time: '' }));
          if (msgs.length > 0) {
            setChatMessages([{ role: 'system', content: '📖 已加载历史对话', time: '' }, ...msgs]);
          }
        })
        .catch(() => {});
    }
  }, [visible]);  // eslint-disable-line react-hooks/exhaustive-deps

  const handleSend = useCallback(async () => {
    if (!inputText.trim() || isSending) return;
    if (!problem) {
      setChatMessages(prev => [...prev, { role: 'system', content: '题目数据未加载，请稍后重试', time: '' }]);
      return;
    }

    const userMsg = inputText.trim();
    setInputText('');
    setIsSending(true);
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg, time: now }]);
    setChatMessages(prev => [...prev, { role: 'ai', content: '🤖 思考中...', time: '', isLoading: true }]);

    try {
      const res  = await chatWithAi({
        sessionId:   sessionId || `chat_${problem.slug}`,
        problemSlug: problem.slug,
        problemId:   String(problem.id),
        code:        currentCode,
        message:     userMsg,
        ragEnabled,
        ragMode,
      });
      const data = await res.json();

      const aiTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      setChatMessages(prev => {
        const updated = prev.filter(m => !m.isLoading);
        return [...updated, {
          role: 'ai',
          content:      res.ok ? (data.ai_response || '（无回复）') : (data.error || 'AI 服务异常'),
          time:         aiTime,
          toolCalls:    data.tool_calls || [],
          qualityScore: data.quality_score,
          retryCount:   data.retry_count,
        }];
      });
    } catch {
      setChatMessages(prev => {
        const updated = prev.filter(m => !m.isLoading);
        return [...updated, { role: 'ai', content: '⚠️ 网络错误，无法连接 AI 服务', time: '' }];
      });
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  }, [inputText, isSending, problem, currentCode, sessionId, ragEnabled, ragMode]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleClearChat = async () => {
    setChatMessages([]);
    if (sessionId) {
      try { await clearSession(sessionId); } catch { /* 忽略 */ }
    }
  };

  if (!visible) return null;

  const aiMsgCount = chatMessages.filter(m => m.role === 'ai').length;

  return (
    <div style={{
      position: 'fixed', bottom: 48, right: 0,
      width: 380,
      // 最小化时只剩标题栏高度，展开时 480
      height: minimized ? 'auto' : 480,
      background: '#ece9d8',
      border: '2px solid', borderColor: '#fff #404040 #404040 #fff',
      boxShadow: '-4px -4px 12px rgba(0,0,0,0.25)',
      display: 'flex', flexDirection: 'column',
      zIndex: 500, fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
      overflow: 'hidden',
      transition: 'height 0.15s ease',
    }}>
      {/* 标题栏 — 双击也可以折叠 */}
      <div
        onDoubleClick={() => setMinimized(v => !v)}
        style={{
          height: 24, flexShrink: 0,
          background: minimized
            ? 'linear-gradient(180deg, #404040 0%, #606060 100%)'
            : 'linear-gradient(180deg, #2a2a2a 0%, #1a1a1a 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 8px', cursor: 'default',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <MessageOutlined style={{ color: '#fff', fontSize: 11 }} />
          <span style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>🤖 AI 导师 — 多轮对话</span>
          {!minimized && <span style={{ fontSize: 9, color: '#888888' }}>· Memory · Tool Use</span>}
          {minimized && aiMsgCount > 0 && (
            <span style={{ fontSize: 9, color: '#ddd', background: 'rgba(255,255,255,0.15)', padding: '0 5px' }}>
              {aiMsgCount} 条回复
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {!minimized && (
            <button onClick={handleClearChat} title="清除对话记忆" style={{
              width: 18, height: 18, fontSize: 10, cursor: 'pointer',
              background: '#d4d0c8', border: '1px solid #808080',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <DeleteOutlined />
            </button>
          )}
          {/* 最小化/还原按钮 */}
          <button
            onClick={() => setMinimized(v => !v)}
            title={minimized ? '还原' : '最小化'}
            style={{
              width: 18, height: 18, fontSize: 11, cursor: 'pointer',
              background: '#d4d0c8', border: '1px solid #808080',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 'bold', lineHeight: 1,
            }}
          >
            {minimized ? '▲' : '▬'}
          </button>
          <button onClick={onClose} style={{
            width: 18, height: 18, fontSize: 11, cursor: 'pointer',
            background: '#666666', color: '#fff', border: 'none', fontWeight: 'bold',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>✕</button>
        </div>
      </div>

      {/* 最小化时不渲染以下内容 */}
      {minimized ? null : (
      <>

      {/* 副标题栏：session id */}
      {sessionId && (
        <div style={{
          flexShrink: 0, padding: '2px 10px', background: '#d4d0c8',
          borderBottom: '1px solid #808080', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span style={{ fontSize: 9, color: '#888' }}>🧠 记忆 · 🔧 工具分析 · 📚 知识库</span>
          <span style={{ fontSize: 9, color: '#aaa' }}>#{sessionId.slice(-6)}</span>
        </div>
      )}

      {/* 消息列表 */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 10px', background: '#fafaf8' }}>
        {chatMessages.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 8, color: '#888' }}>
            <span style={{ fontSize: 32 }}>🤖</span>
            <span style={{ fontSize: 12, fontWeight: 'bold' }}>AI 导师已就绪</span>
            <span style={{ fontSize: 11, color: '#aaa', textAlign: 'center' }}>
              提问任何关于当前题目的问题<br/>我会记住我们的整个对话
            </span>
          </div>
        )}
        {chatMessages.map((msg, i) => <ChatBubble key={i} msg={msg} />)}
        <div ref={chatBottomRef} />
      </div>

      {/* 快捷提问 */}
      <div style={{
        flexShrink: 0, padding: '4px 8px', background: '#d4d0c8',
        borderTop: '1px solid #808080', display: 'flex', gap: 4, flexWrap: 'wrap',
      }}>
        {QUICK_PROMPTS.map((qp, i) => (
          <button key={i} onClick={() => { setInputText(qp.text); inputRef.current?.focus(); }} style={{
            fontSize: 9, padding: '2px 7px', background: '#ece9d8',
            border: '1px solid', borderColor: '#fff #808080 #808080 #fff',
            cursor: 'pointer', fontFamily: 'Tahoma, sans-serif',
          }} title={qp.text}>
            {qp.label}
          </button>
        ))}
      </div>

      {/* 输入框 */}
      <div style={{
        flexShrink: 0, padding: '6px 8px', background: '#d4d0c8',
        borderTop: '1px solid #808080', display: 'flex', gap: 6, alignItems: 'flex-end',
      }}>
        <textarea
          ref={inputRef}
          value={inputText}
          onChange={e => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="输入问题… (Enter 发送，Shift+Enter 换行)"
          disabled={isSending}
          style={{
            flex: 1, resize: 'none', height: 52, padding: '5px 7px', fontSize: 11,
            border: '2px solid', borderColor: '#808080 #fff #fff #808080',
            background: isSending ? '#f0f0f0' : '#fff',
            fontFamily: 'Tahoma, sans-serif', outline: 'none',
          }}
        />
        <button
          onClick={handleSend}
          disabled={isSending || !inputText.trim()}
          style={{
            width: 38, height: 52, flexShrink: 0, fontSize: 16,
            cursor: isSending ? 'wait' : 'pointer',
            background: (isSending || !inputText.trim())
              ? 'linear-gradient(180deg, #d4d0c8, #c0bcb4)'
              : 'linear-gradient(180deg, #444444, #222222)',
            color: '#fff', border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {isSending ? '⌛' : <SendOutlined />}
        </button>
      </div>

      {/* 关闭 minimized 条件渲染 */}
      </>
      )}
    </div>
  );
}
