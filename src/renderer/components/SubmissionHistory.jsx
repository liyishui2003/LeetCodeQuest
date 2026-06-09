import React from 'react';
import styles from './SubmissionHistory.module.css';

function SubmissionHistory({ submissions, selectedSubmission, onSelect }) {
  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusIcon = (status) => {
    return status === 'Accepted' ? '✅' : '❌';
  };

  return (
    <div className={styles.historyContainer}>
      <div className={styles.historyTitle}>📜 Submission History</div>
      
      <div className={styles.submissionList}>
        {submissions.length === 0 ? (
          <div className={styles.emptyState}>No submissions yet</div>
        ) : (
          submissions.map((sub, index) => (
            <div
              key={sub.id}
              className={`${styles.submissionItem} ${
                selectedSubmission?.id === sub.id ? styles.selected : ''
              }`}
              onClick={() => onSelect(sub)}
            >
              <div className={styles.submissionHeader}>
                <span className={styles.submissionIndex}>#{submissions.length - index}</span>
                <span className={styles.statusIcon}>{getStatusIcon(sub.status)}</span>
              </div>
              
              <div className={styles.submissionInfo}>
                <div className={styles.language}>{sub.language}</div>
                <div className={styles.date}>{formatDate(sub.created_at)}</div>
              </div>

              {sub.status === 'Accepted' && (
                <div className={styles.metrics}>
                  <span>⏱️ {sub.runtime_ms}ms</span>
                  <span>💾 {sub.memory_kb}KB</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default SubmissionHistory;
