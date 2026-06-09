import React from 'react';

const TOOL_META = {
  analyze_complexity:    { icon: '📊', label: '复杂度分析', color: '#555555' },
  check_edge_cases:      { icon: '🔍', label: '边界检测',   color: '#666666' },
  search_knowledge_base: { icon: '🧠', label: '知识库检索', color: '#555555' },
  get_user_error_pattern:{ icon: '📈', label: '错误模式',   color: '#666666' },
};

/**
 * Agent 工具调用徽章列表
 */
export function ToolCallBadges({ toolCalls = [] }) {
  if (!toolCalls || toolCalls.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6, padding: '4px 0' }}>
      <span style={{ fontSize: 10, color: '#808080', alignSelf: 'center', marginRight: 2 }}>
        🔧 工具调用:
      </span>
      {toolCalls.map((tc, i) => {
        const meta = TOOL_META[tc.tool] || { icon: '⚙️', label: tc.tool, color: '#555' };
        return (
          <span key={i} title={tc.reason || ''} style={{
            fontSize: 9, padding: '2px 6px',
            background: '#f0f0f0',
            border: `1px solid ${meta.color}`,
            color: meta.color, borderRadius: 2, cursor: 'default',
            fontFamily: 'Tahoma, sans-serif',
          }}>
            {meta.icon} {meta.label}
          </span>
        );
      })}
    </div>
  );
}
