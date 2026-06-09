import React, { useState, useEffect } from 'react';
import {
  BulbOutlined,
  InfoCircleFilled,
  QuestionCircleFilled,
  LeftOutlined,
  RightOutlined,
  LockOutlined,
} from '@ant-design/icons';
import styles from './BottomPanel.module.css';

/**
 * 提示面板：Hint 按钮 + Modal（解锁/浏览）
 */
export function HintPanel({ unlockedHints = [], hasMoreHints = false, onUnlockHint }) {
  const [showModal,    setShowModal]    = useState(false);
  const [modalStep,    setModalStep]    = useState('view');
  const [viewingIndex, setViewingIndex] = useState(0);

  useEffect(() => {
    if (unlockedHints.length > 0) setViewingIndex(unlockedHints.length - 1);
  }, [unlockedHints.length]);

  const handleMainHintClick = () => {
    if (unlockedHints.length === 0) {
      setModalStep('confirm_unlock');
    } else {
      setModalStep('view');
      setViewingIndex(unlockedHints.length - 1);
    }
    setShowModal(true);
  };

  const handleConfirmUnlock = async () => {
    if (onUnlockHint) {
      await onUnlockHint();
      setModalStep('view');
    }
  };

  return (
    <>
      <div className={styles.hintSection}>
        <button className={styles.hintBtn} onClick={handleMainHintClick}>
          <BulbOutlined className={styles.bulbIcon} />
          <span>HINT {unlockedHints.length > 0 ? `(${unlockedHints.length})` : ''}</span>
        </button>
      </div>

      {showModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalWindow}>
            <div className={styles.modalTitleBar}>
              <span className={styles.modalTitle}>
                {modalStep === 'confirm_unlock' ? 'Confirmation' : `Hint #${viewingIndex + 1}`}
              </span>
              <div className={styles.modalCloseBtn} onClick={() => setShowModal(false)}>×</div>
            </div>

            <div className={styles.modalContent}>
              {modalStep === 'confirm_unlock' && (
                <>
                  <QuestionCircleFilled style={{ fontSize: '32px', color: '#e6b800', marginBottom: '10px' }} />
                  <div style={{ fontWeight: 'bold' }}>Unlock a new hint?</div>
                  <div style={{ marginTop: '5px', color: '#666', fontSize: '12px' }}>
                    This might affect your final score.
                  </div>
                  <div className={styles.modalActions}>
                    <button className={styles.modalBtn} onClick={handleConfirmUnlock}>Yes</button>
                    <button className={styles.modalBtn} onClick={() => {
                      if (unlockedHints.length > 0) setModalStep('view');
                      else setShowModal(false);
                    }}>No</button>
                  </div>
                </>
              )}

              {modalStep === 'view' && (
                <>
                  <InfoCircleFilled style={{ fontSize: '32px', color: '#444444', marginBottom: '10px' }} />
                  <div style={{
                    border: '1px solid #808080', padding: '10px', background: '#fff',
                    textAlign: 'left', minHeight: '60px', marginBottom: '10px',
                    fontFamily: 'monospace',
                  }}>
                    {unlockedHints[viewingIndex]}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <button
                      className={styles.modalBtn}
                      disabled={viewingIndex === 0}
                      onClick={() => setViewingIndex(v => v - 1)}
                      style={{ opacity: viewingIndex === 0 ? 0.5 : 1 }}
                    >
                      <LeftOutlined />
                    </button>

                    {viewingIndex === unlockedHints.length - 1 && hasMoreHints ? (
                      <button
                        className={styles.modalBtn}
                        style={{ width: 'auto', padding: '0 10px' }}
                        onClick={() => setModalStep('confirm_unlock')}
                      >
                        <LockOutlined /> Unlock Next
                      </button>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#888' }}>
                        {viewingIndex + 1} / {unlockedHints.length}
                      </span>
                    )}

                    <button
                      className={styles.modalBtn}
                      disabled={viewingIndex === unlockedHints.length - 1}
                      onClick={() => setViewingIndex(v => v + 1)}
                      style={{ opacity: viewingIndex === unlockedHints.length - 1 ? 0.5 : 1 }}
                    >
                      <RightOutlined />
                    </button>
                  </div>

                  <div className={styles.modalActions} style={{ marginTop: '15px' }}>
                    <button className={styles.modalBtn} onClick={() => setShowModal(false)}>Close</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
