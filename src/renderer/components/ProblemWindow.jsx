import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileTextOutlined } from '@ant-design/icons';
import styles from './ProblemWindow.module.css';

function ProblemWindow({
  problem,
  note = '',
  noteSaved = false,
  onNoteChange,
  timerSeconds = 0,
  bestSeconds = null,
  formatTime,
}) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('problem'); // 'problem' | 'note'

  if (!problem) return null;

  const fmtTime = formatTime || ((s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  });

  return (
    <div className={styles.windowFrame}>
      {/* 标题栏 */}
      <div className={styles.titleBar}>
        <div className={styles.titleLeft}>
          <FileTextOutlined className={styles.windowIcon} />
          <span className={styles.titleText}>LEETCODE PROBLEM</span>
        </div>
      </div>

      {/* Tab 切换栏 */}
      <div className={styles.tabBar}>
        <button
          className={`${styles.tab} ${activeTab === 'problem' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('problem')}
        >
          📋 题目描述
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'note' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('note')}
        >
          📓 思路笔记{note ? ' ●' : ''}
        </button>
      </div>

      {/* 内容区 */}
      {activeTab === 'problem' ? (
        /* ── 题目描述 ── */
        <div className={styles.contentWrapper}>
          <div className={styles.contentScrollArea}>
            {/* 1. 标题 */}
            <div className={styles.problemHeader}>
              Problem {problem.id}: {problem.title}
            </div>

            {/* 2. 描述 (纯文本) */}
            <div className={styles.textBlock}>
              {problem.description}
            </div>

            {/* 3. 示例 (紧凑布局) */}
            {problem.examples && problem.examples.map((ex, idx) => (
              <div key={idx} className={styles.exampleBlock}>
                <div>{ex.label}</div>
                <div className={styles.indent}>Input: {ex.input}</div>
                <div className={styles.indent}>Output: {ex.output}</div>
                {ex.explanation && (
                  <div className={styles.indent}>Explanation: {ex.explanation}</div>
                )}
              </div>
            ))}

            {/* 4. 约束条件 */}
            {problem.constraints && problem.constraints.length > 0 && (
              <div className={styles.textBlock}>
                <div>Constraints:</div>
                <ul className={styles.bulletList}>
                  {problem.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 5. Follow up */}
            {problem.followUp && (
              <div className={styles.textBlock}>
                Follow-up: {problem.followUp}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ── 笔记区 ── */
        <div className={styles.noteWrapper}>
          {/* 计时器状态栏 */}
          <div className={styles.timerBar}>
            <span className={styles.timerDisplay}>
              ⏱ {fmtTime(timerSeconds)}
            </span>
            {bestSeconds !== null && (
              <span className={styles.timerBest}>
                🏆 最佳: {fmtTime(bestSeconds)}
              </span>
            )}
          </div>

          {/* 笔记标题栏 */}
          <div className={styles.noteTitleRow}>
            <span>📓 思路笔记（{problem.title}）</span>
            <span className={styles.noteSaveStatus}>
              {noteSaved ? '✓ 已保存' : '自动保存'}
            </span>
          </div>

          {/* 笔记输入框 */}
          <textarea
            className={styles.noteTextarea}
            value={note}
            onChange={e => onNoteChange && onNoteChange(e.target.value)}
            placeholder={`记录解题思路、复杂度分析、踩坑记录...\n\n例如：\n- 思路：使用哈希表记录...（O(n)）\n- 坑：注意整数溢出...\n- 总结：此题属于双指针系列...`}
            spellCheck={false}
          />
        </div>
      )}
    </div>
  );
}

export default ProblemWindow;
