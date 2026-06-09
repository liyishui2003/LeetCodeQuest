import React, { useState, useRef } from 'react';
import styles from './CodeUploader.module.css';

function CodeUploader({ onCodeUpload }) {
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef(null);

  const handleButtonClick = () => {
    fileInputRef.current.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFileName(file.name);
      // 读取文件逻辑...
      const reader = new FileReader();
      reader.onload = (ev) => {
        // 简单的语言检测逻辑
        const ext = file.name.split('.').pop();
        const langMap = { py: 'python', js: 'javascript', java: 'java', cpp: 'cpp' };
        onCodeUpload(ev.target.result, langMap[ext] || 'text');
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className={styles.uploaderWrapper}>
      {/* 隐藏的原生 input */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        style={{ display: 'none' }} 
        accept=".py,.js,.java,.cpp,.c"
      />
      
      {/* 模拟的文本显示区 (Input field) */}
      <div className={styles.fakeInput}>
        {fileName || ""}
      </div>

      {/* 模拟的按钮 (Button) */}
      <button className={styles.retroButton} onClick={handleButtonClick}>
        Select File...
      </button>
    </div>
  );
}

export default CodeUploader;
