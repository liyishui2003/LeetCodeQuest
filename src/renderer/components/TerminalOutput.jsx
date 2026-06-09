import React from 'react';
import { CodeOutlined } from '@ant-design/icons';
import styles from './TerminalOutput.module.css';

/**
 * 行内 Markdown → HTML 解析
 */
const parseInlineMarkdown = (line) => {
  let html = line
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  if (/^\s*│/.test(html)) {
    return `<code class="${styles.aiCode}">${html}</code>`;
  }
  if (/^▌/.test(html)) {
    return `<span class="${styles.aiHeading}">${html}</span>`;
  }

  html = html.replace(/`([^`]+)`/g, `<code class="${styles.aiCode}">$1</code>`);
  html = html.replace(/\*\*(.+?)\*\*/g, `<strong class="${styles.aiBold}">$1</strong>`);
  html = html.replace(/\*([^*]+)\*/g, `<em class="${styles.aiEm}">$1</em>`);
  return html;
};

function TerminalOutput({ logs = [] }) {

  const getPrefix = (type) => {
    if (type === 'AI')      return '';
    if (type === 'RAG')     return '';
    if (type === 'RAGSub')  return '';
    if (type === 'Success') return '✓ ';
    if (type === 'Error')   return '✗ ';
    if (type === 'Warn')    return '! ';
    return '> ';
  };

  const renderLog = (log, index) => {
    // AI 空行
    if (log.type === 'AI' && log.message.trim() === '') {
      return <div key={index} className={styles.logAIBlank} />;
    }

    // AI 主体
    if (log.type === 'AI') {
      return (
        <div
          key={index}
          className={styles.logAI}
          dangerouslySetInnerHTML={{ __html: parseInlineMarkdown(log.message) }}
        />
      );
    }

    // RAG 主条目
    if (log.type === 'RAG') {
      return (
        <div key={index} className={styles.logRAG}>
          {log.message}
        </div>
      );
    }

    // RAG 子信息
    if (log.type === 'RAGSub') {
      return (
        <div key={index} className={styles.logRAGSub}>
          {log.message}
        </div>
      );
    }

    // ── Agent 工作流卡片 ──
    if (log.type === 'Workflow') {
      const { toolSteps = [], ragDocs = [], ragMode, ragMessage, quality, retryCount, ragEnabled, styleResult } = log;
      const qualityColor = quality === null ? '#888'
        : quality >= 8 ? '#00dd00'
        : quality >= 7 ? '#ffcc00'
        : '#ff6666';
      const verdictLabel = quality === null ? '—'
        : quality >= 7 ? 'PASS' : 'REFINE';
      const ragModeLabel = ragMode === 'vector' ? '向量' : ragMode === 'fallback' ? '关键词' : ragMode || '';

      return (
        <div key={index} className={styles.workflowCard}>
          <div className={styles.workflowHeader}>
            <span className={styles.workflowTitle}>⚙ AGENT WORKFLOW</span>
            {quality !== null && (
              <span className={styles.workflowVerdict} style={{ color: qualityColor }}>
                {retryCount > 0 ? `精炼×${retryCount} → ` : ''}{verdictLabel} {quality}/10
              </span>
            )}
          </div>

          {toolSteps.length > 0 && (
            <div className={styles.workflowSteps}>
              {toolSteps.map((step, i) => (
                <div key={i} className={styles.workflowStep}>
                  <span className={styles.stepNum}>{i + 1}</span>
                  <span className={styles.stepIcon}>{step.icon}</span>
                  <span className={styles.stepLabel}>{step.label}</span>
                  {step.result && <span className={styles.stepResult}>{step.result}</span>}
                </div>
              ))}
            </div>
          )}

          {ragEnabled && ragDocs.length > 0 && (
            <div className={styles.workflowRag}>
              <div className={styles.ragHeader}>
                🔍 知识库 {ragModeLabel && `(${ragModeLabel})`}
                {ragMessage && <span className={styles.ragMsg}> · {ragMessage}</span>}
              </div>
              {ragDocs.map((doc, i) => {
                const pct = Math.round(doc.relevance * 100);
                return (
                  <div key={i} className={styles.ragDoc}>
                    <span className={styles.ragDocName}>{doc.title}</span>
                    <div className={styles.ragBar}>
                      <div className={styles.ragBarFill} style={{ width: `${pct}%` }} />
                    </div>
                    <span className={styles.ragPct}>{pct}%</span>
                  </div>
                );
              })}
            </div>
          )}
          {ragEnabled && ragDocs.length === 0 && ragMessage && (
            <div className={styles.workflowRag}>
              <div className={styles.ragHeader}>🔍 {ragMessage}</div>
            </div>
          )}

          {styleResult && (
            <div className={styles.workflowStyle}>
              <div className={styles.styleHeader}>
                <span>📐 风格审查</span>
                <span className={styles.styleGrade} style={{
                  color: styleResult.grade === 'A' ? '#00dd00'
                       : styleResult.grade === 'B' ? '#ffcc00' : '#ff6666'
                }}>
                  {styleResult.grade} · {styleResult.score}/100
                </span>
              </div>
              {styleResult.issues?.length > 0 ? (
                styleResult.issues.map((issue, i) => (
                  <div key={i} className={styles.styleIssue}>
                    <span className={styles.styleIssueIcon}>!</span>
                    <span className={styles.styleIssueText}>{issue}</span>
                    {styleResult.suggestions?.[i] && (
                      <span className={styles.styleSuggest}> → {styleResult.suggestions[i]}</span>
                    )}
                  </div>
                ))
              ) : (
                <div className={styles.stylePass}>代码风格规范，无明显问题</div>
              )}
            </div>
          )}
        </div>
      );
    }

    // 普通日志
    return (
      <div key={index} className={styles[`log${log.type}`] || styles.logInfo}>
        {getPrefix(log.type)}{log.message}
      </div>
    );
  };

  return (
    <div className={styles.terminalFrame}>
      <div className={styles.terminalHeader}>
        <CodeOutlined style={{ fontSize: '10px', marginRight: '4px' }} />
        <span className={styles.terminalLabel}>Build / Output</span>
      </div>
      <div className={styles.terminalContent}>
        {logs.length === 0 && (
          <div className={styles.logInfo}>Ready.</div>
        )}
        {logs.map(renderLog)}
      </div>
    </div>
  );
}

export default TerminalOutput;
