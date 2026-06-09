import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CaretRightOutlined, FileTextOutlined } from '@ant-design/icons';
import Timer from './Timer';
import styles from './ControlPanel.module.css';

// 语言列表：[提交用 key, 显示名（短）, 编辑器语言]
export const LANG_OPTIONS = [
  { key: 'python3',    label: 'Py3',  editor: 'python'      },
  { key: 'java',       label: 'Java', editor: 'java'        },
  { key: 'cpp',        label: 'C++',  editor: 'cpp'         },
  { key: 'javascript', label: 'JS',   editor: 'javascript'  },
  { key: 'golang',     label: 'Go',   editor: 'go'          },
];

// 每行显示几个语言按钮
const LANG_ROW_SIZE = 5;

function ControlPanel({
  onSubmit,
  isSubmitting,
  problemId,
  problemSlug,
  problemTitle,
  ragEnabled,
  onRagToggle,
  onRagRefresh,
  selectedLang = 'python3',
  onLangChange,
  grindMode = false,
  onGrindToggle,
  grindMaxSecs = 300 * 60,
  onReview,
}) {
  const navigate = useNavigate();
  const [langOpen, setLangOpen] = useState(false);

  const handleReview = () => {
    if (grindMode) return;
    onReview && onReview();
  };

  // 当前语言显示名
  const curLangLabel = (LANG_OPTIONS.find(o => o.key === selectedLang) || LANG_OPTIONS[0]).label;

  // 语言按钮（XP 风格，选中 = 凹陷）
  const xpLangBtn = (opt) => {
    const active = selectedLang === opt.key;
    return (
      <button
        key={opt.key}
        className={`${styles.langBtn} ${active ? styles.langBtnActive : ''}`}
        onClick={() => { onLangChange && onLangChange(opt.key); setLangOpen(false); }}
        title={opt.key}
      >
        {opt.label}
      </button>
    );
  };

  return (
    <div className={styles.panelContainer}>
      {/* 导航路径 */}
      <div className={styles.breadcrumb}>
        <button
          className={styles.submitBtn}
          onClick={() => { if (!grindMode) navigate('/main'); }}
          title={grindMode ? '死磕模式中，无法离开' : '返回主界面'}
          disabled={grindMode}
        >
          🏠 主页
        </button>
      </div>

      <div className={styles.separator}></div>

      {/* 提交 / 复盘 */}
      <div className={styles.centerSection}>
        <button
          className={styles.submitBtn}
          onClick={onSubmit}
          disabled={isSubmitting}
        >
          <CaretRightOutlined className={styles.playIcon} />
          <span>Submit</span>
        </button>

        <button
          className={styles.reviewBtn}
          onClick={handleReview}
          disabled={grindMode}
          title={grindMode ? '💀 死磕模式中，无法离开' : ''}
          style={grindMode ? { opacity: 0.4, cursor: 'not-allowed' } : {}}
        >
          <FileTextOutlined className={styles.reviewIcon} />
          <span>Review</span>
        </button>
      </div>

      <div className={styles.separator}></div>

      {/* ── 语言选择（XP 按钮组，点击展开/收起） ── */}
      <div className={styles.langGroup}>
        {/* 触发按钮：显示当前语言 */}
        <button
          className={`${styles.langTrigger} ${langOpen ? styles.langTriggerOpen : ''}`}
          onClick={() => setLangOpen(v => !v)}
          title="选择语言"
        >
          <span className={styles.langTriggerLabel}>Lang:</span>
          <span className={styles.langTriggerCur}>{curLangLabel}</span>
          <span className={styles.langTriggerArrow}>{langOpen ? '▲' : '▼'}</span>
        </button>

        {/* 展开的按钮网格（绝对定位浮层） */}
        {langOpen && (
          <div className={styles.langDropdown}>
            <div className={styles.langGrid}>
              {LANG_OPTIONS.map(xpLangBtn)}
            </div>
          </div>
        )}
      </div>

      <div className={styles.separator}></div>

      {/* 死磕模式按钮 */}
      <button
        className={`${styles.grindBtn} ${grindMode ? styles.grindBtnActive : ''}`}
        onClick={onGrindToggle}
        title={grindMode
          ? `💀 死磕模式进行中：本题未 AC 前无法离开`
          : `开启死磕模式：锁定本题 ${Math.round(grindMaxSecs / 60)} 分钟，直到 AC 或超时`}
      >
        {grindMode ? '🔒 死磕中' : '💀 死磕'}
      </button>

      <div className={styles.separator}></div>

      {/* 右侧番茄钟 */}
      <div className={styles.rightSection}>
        <Timer />
      </div>
    </div>
  );
}

export default ControlPanel;
