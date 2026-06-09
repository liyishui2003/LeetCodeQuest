import React from 'react';
import { FileTextOutlined } from '@ant-design/icons';
import Editor from 'react-simple-code-editor';
import hljs from 'highlight.js';
import 'highlight.js/styles/vs.css';
import styles from './CodeViewer.module.css';

// hljs 别名映射：确保所有语言 key 都能被正确识别
const HLJS_LANG_MAP = {
  python:     'python',
  python3:    'python',
  java:       'java',
  cpp:        'cpp',
  'c++':      'cpp',
  c:          'c',
  javascript: 'javascript',
  js:         'javascript',
  typescript: 'typescript',
  ts:         'typescript',
  go:         'go',
  golang:     'go',
  csharp:     'csharp',
  'c#':       'csharp',
};

function CodeViewer({ code, onCodeChange, language = 'python' }) {

  const highlightCode = (input) => {
    if (!input || !input.trim()) return input;
    // 规范化语言名
    const lang = HLJS_LANG_MAP[language] || HLJS_LANG_MAP[language.toLowerCase()] || 'plaintext';
    try {
      const result = hljs.highlight(input, { language: lang, ignoreIllegals: true });
      return result.value;
    } catch {
      // 降级：尝试自动检测
      try {
        return hljs.highlightAuto(input).value;
      } catch {
        return input;
      }
    }
  };

  return (
    <div className={styles.windowFrame}>
      {/* 标题栏 */}
      <div className={styles.titleBar}>
        <div className={styles.titleLeft}>
          <FileTextOutlined className={styles.windowIcon} />
          <span className={styles.titleText}>SOURCE CODE VIEW - [Editable]</span>
        </div>
        <div className={styles.windowControls}>
          <button className={styles.controlBtn}>
            <div className={styles.btnIconClose}>×</div>
          </button>
        </div>
      </div>

      {/* 代码编辑器 */}
      <div className={styles.codePane}>
        <div className={styles.scrollArea}>
          <Editor
            value={code}
            onValueChange={onCodeChange}
            highlight={highlightCode}
            padding={12}
            className={styles.editorContainer}
            style={{
              fontFamily: '"Courier New", Courier, monospace',
              fontSize: 13,
              minHeight: '100%',
              backgroundColor: '#ffffff',
            }}
            textareaClassName={styles.editorTextarea}
          />
        </div>
      </div>
    </div>
  );
}

export default CodeViewer;
