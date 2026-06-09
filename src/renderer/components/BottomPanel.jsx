import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { HintPanel }  from './HintPanel';
import { ChatPanel }  from './ChatPanel';
import styles from './BottomPanel.module.css';

function BottomPanel({
  unlockedHints = [],
  hasMoreHints  = false,
  onUnlockHint,
  grindMode     = false,
  onGrindBlocked,
  problem       = null,
  currentCode   = '',
  sessionId     = '',
  ragEnabled    = false,
  showHistory   = false,
  onToggleHistory,
}) {
  const navigate  = useNavigate();
  const [showChat, setShowChat] = useState(false);

  const handleBackClick = () => {
    if (grindMode) { onGrindBlocked?.(); return; }
    navigate('/main');
  };

  return (
    <>
      {/* ── 底部工具栏 ── */}
      <div className={styles.panelContainer}>
        {/* Hint 按钮 + Modal（子组件内聚）*/}
        <HintPanel
          unlockedHints={unlockedHints}
          hasMoreHints={hasMoreHints}
          onUnlockHint={onUnlockHint}
        />

        {/* AI 对话切换按钮 */}
        <div className={styles.hintSection}>
          <button
            className={styles.hintBtn}
            onClick={() => setShowChat(v => !v)}
            title="多轮 AI 对话"
            style={showChat ? { background: '#444444', color: '#fff', borderColor: '#222 #fff #fff #222' } : {}}
          >
            <MessageOutlined style={{ marginRight: 4 }} />
            <span>AI 对话</span>
          </button>
        </div>

        {/* 提交历史切换按钮 */}
        <div className={styles.hintSection}>
          <button
            className={styles.hintBtn}
            onClick={onToggleHistory}
            title="查看提交历史"
            style={showHistory ? { background: '#444444', color: '#fff', borderColor: '#222 #fff #fff #222' } : {}}
          >
            <span style={{ marginRight: 4 }}>📜</span>
            <span>提交历史</span>
          </button>
        </div>

        <div className={styles.toolbarSpacer} />

        {/* 返回按钮 */}
        <div className={styles.backSection}>
          <button className={styles.backBtn} onClick={handleBackClick}>
            <ArrowLeftOutlined style={{ marginRight: '6px' }} />
            <span>BACK</span>
          </button>
        </div>
      </div>

      {/* ── AI 对话浮层（子组件内聚）── */}
      <ChatPanel
        visible={showChat}
        onClose={() => setShowChat(false)}
        problem={problem}
        currentCode={currentCode}
        sessionId={sessionId}
        ragEnabled={ragEnabled}
      />
    </>
  );
}

export default BottomPanel;
