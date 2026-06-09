import React, { memo, useState, useEffect } from 'react';
import { Handle, Position } from 'reactflow';
import './RetroNode.css';

// ─── 认知心理学设计原则 ───────────────────────────────────────
// solved  → 绿光呼吸 + 首次AC时弹跳：即时强化反馈（操作性条件反射）
// unlocked→ 悬浮蓄力 + "点击挑战"提示：信息缺口理论，制造好奇心张力
// locked  → 微弱呼吸抖动：蔡格尼克效应，未完成任务持续吸引注意
// ─────────────────────────────────────────────────────────────

const RetroNode = memo(({ data }) => {
  const { title, difficulty, status } = data;
  const [justAc,  setJustAc]  = useState(false);
  const [hovered, setHovered] = useState(false);

  const isLocked = status === 'locked';
  const isSolved = status === 'solved';
  const isOpen   = status === 'unlocked';

  useEffect(() => {
    const key = `ac_bounce_${data.id}`;
    if (isSolved && !sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      setJustAc(true);
    }
  }, [isSolved, data.id]);

  const handleAnimEnd = () => setJustAc(false);

  const getDifficultyColor = (diff) => {
    const colors = { '简单': '#888', '中等': '#555', '困难': '#000' };
    return colors[diff] || '#666';
  };

  const nodeClass = ['retro-node', status, isSolved && justAc ? 'just-ac' : ''].filter(Boolean).join(' ');

  return (
    <div
      className={nodeClass}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onAnimationEnd={isSolved && justAc ? handleAnimEnd : undefined}
    >
      <Handle type="target" position={Position.Top} className="node-handle" />

      <div className="node-title-bar" style={{ background: isSolved ? '#222' : isLocked ? '#ccc' : '#111' }}>
        <div className="node-icon">{isSolved ? '✔' : isLocked ? '🔒' : '▶'}</div>
        <div className="node-title-text">#{data.id}</div>
      </div>

      <div className="node-content">
        <div className="node-problem-title">{title}</div>
        <div className="node-divider"></div>
        <div className="node-meta">
          <span className="node-difficulty" style={{ color: getDifficultyColor(difficulty) }}>■ {difficulty}</span>
          <span className="node-status">{isSolved ? '已完成' : isLocked ? '已锁定' : '可挑战'}</span>
        </div>
      </div>

      {isOpen && hovered && <div className="node-challenge-hint">点击挑战 →</div>}

      <Handle type="source" position={Position.Bottom} className="node-handle" />
    </div>
  );
});

export default RetroNode;
