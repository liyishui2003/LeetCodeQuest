import React from 'react';
import ReactMarkdown from 'react-markdown';
import styles from './ReviewReport.module.css';

function ReviewReport({ report }) {
  return (
    <div className={styles.reportContainer}>
      <div className={styles.reportContent}>
        <ReactMarkdown>{report}</ReactMarkdown>
      </div>
    </div>
  );
}

export default ReviewReport;
