import React, { useState, useRef, useEffect, useCallback } from 'react';
import styles from './SplitPane.module.css';

/**
 * VS Code 风格可拖曳分割面板
 * direction: 'horizontal'（左右分割）｜ 'vertical'（上下分割）
 * defaultSize: 默认大小（px，水平分割时指左侧宽度，垂直分割时指上方高度）
 * minSize / maxSize: 最小/最大限制（px）
 * persistKey: 若传入，则将大小持久化到 localStorage
 */
function SplitPane({
  left, right, // 或 top / bottom（统一用 left/right prop 名）
  direction = 'horizontal',
  defaultSize = 400,
  minSize = 200,
  maxSize = 1200,
  persistKey,
  className = '',
}) {
  const containerRef = useRef(null);
  const [dividerPos, setDividerPos] = useState(() => {
    if (persistKey) {
      const saved = localStorage.getItem(persistKey);
      if (saved) return Number(saved);
    }
    return defaultSize;
  });
  const [dragging, setDragging] = useState(false);
  const [containerSize, setContainerSize] = useState(0);

  // 持久化
  useEffect(() => {
    if (persistKey) localStorage.setItem(persistKey, String(dividerPos));
  }, [dividerPos, persistKey]);

  // 观察容器大小变化
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const size = direction === 'horizontal' ? entry.contentRect.width : entry.contentRect.height;
        setContainerSize(size);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [direction]);

  const isHorizontal = direction === 'horizontal';
  const sizeProp = isHorizontal ? 'width' : 'height';

  const handleMouseDown = useCallback((e) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleMouseMove = useCallback((e) => {
    if (!dragging || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    let newPos;
    if (isHorizontal) {
      newPos = e.clientX - rect.left;
    } else {
      newPos = e.clientY - rect.top;
    }
    const max = Math.min(maxSize, containerSize - 20);
    setDividerPos(Math.max(minSize, Math.min(max, newPos)));
  }, [dragging, isHorizontal, containerSize, minSize, maxSize]);

  const handleMouseUp = useCallback(() => {
    setDragging(false);
  }, []);

  useEffect(() => {
    if (dragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [dragging, handleMouseMove, handleMouseUp, isHorizontal]);

  return (
    <div
      ref={containerRef}
      className={`${styles.splitPane} ${isHorizontal ? styles.horizontal : styles.vertical} ${className}`}
    >
      <div className={styles.pane} style={{ [sizeProp]: dividerPos, flexShrink: 0 }}>
        {left}
      </div>
      <div
        className={`${styles.divider} ${dragging ? styles.dividerActive : ''}`}
        onMouseDown={handleMouseDown}
      />
      <div className={styles.pane} style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
        {right}
      </div>
    </div>
  );
}

export default SplitPane;
