import { useState, useRef, useCallback } from 'react';
import { saveNote } from '../services/problemService';

/**
 * 笔记防抖自动保存（1.5s）
 * @param {number|null} problemId
 * @returns {{ note, noteSaved, handleNoteChange, setNote }}
 */
export function useNoteAutoSave(problemId) {
  const [note, setNote]           = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const timerRef = useRef(null);

  const handleNoteChange = useCallback((val) => {
    setNote(val);
    setNoteSaved(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      if (!problemId) return;
      try {
        await saveNote(problemId, val);
        setNoteSaved(true);
        setTimeout(() => setNoteSaved(false), 2000);
      } catch { /* 忽略保存失败 */ }
    }, 1500);
  }, [problemId]);

  return { note, noteSaved, handleNoteChange, setNote };
}
