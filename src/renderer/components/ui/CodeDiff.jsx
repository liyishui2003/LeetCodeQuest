import React from 'react';

const COLORS = {
  same:    { bg: '#fff',     color: '#333' },
  added:   { bg: '#f5f5f5', color: '#555555' },
  removed: { bg: '#f0f0f0', color: '#666666' },
  changed: { bg: '#f5f5f5', color: '#444444' },
};

/**
 * LCS（最长公共子序列）diff 算法
 * 返回 { type: 'same'|'added'|'removed', a, b }[]，保持两边对齐
 */
function lcsDiff(linesA, linesB) {
  const m = linesA.length, n = linesB.length;
  // 构建 LCS 长度表
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = linesA[i - 1] === linesB[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  // 回溯构造 diff
  const result = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && linesA[i - 1] === linesB[j - 1]) {
      result.push({ type: 'same', a: linesA[i - 1], b: linesB[j - 1] });
      i--; j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.push({ type: 'added', a: '', b: linesB[j - 1] });
      j--;
    } else {
      result.push({ type: 'removed', a: linesA[i - 1], b: '' });
      i--;
    }
  }
  return result.reverse();
}

/**
 * 基于 LCS 的逐行 Diff 视图
 */
export function CodeDiff({ codeA, codeB, labelA = '提交 A', labelB = '提交 B' }) {
  if (!codeA && !codeB) return null;
  if (!codeA || !codeB) {
    return (
      <div style={{ padding: 8, fontFamily: 'Courier New, monospace', fontSize: 11, color: '#555' }}>
        {codeA || codeB}
      </div>
    );
  }

  const linesA = codeA.split('\n');
  const linesB = codeB.split('\n');
  const diffRows = lcsDiff(linesA, linesB);

  return (
    <div style={{ fontFamily: 'Courier New, monospace', fontSize: 11, overflowX: 'auto' }}>
      {/* 表头 */}
      <div style={{ display: 'flex', borderBottom: '2px solid #888888' }}>
        <div style={{ flex: 1, padding: '4px 8px', background: '#d4d0c8', fontWeight: 'bold', color: '#000000', fontFamily: 'Tahoma', fontSize: 11 }}>
          ← {labelA}
        </div>
        <div style={{ width: 1, background: '#808080' }} />
        <div style={{ flex: 1, padding: '4px 8px', background: '#d4d0c8', fontWeight: 'bold', color: '#000000', fontFamily: 'Tahoma', fontSize: 11 }}>
          → {labelB}
        </div>
      </div>

      {diffRows.map((row, i) => (
        <div key={i} style={{ display: 'flex', minHeight: 16 }}>
          <div style={{
            flex: 1, padding: '1px 8px', whiteSpace: 'pre',
            background: (row.type === 'removed' || row.type === 'changed') ? COLORS.removed.bg : '#fff',
            color:      row.type === 'removed' ? COLORS.removed.color : row.type === 'changed' ? COLORS.changed.color : COLORS.same.color,
            borderBottom: '1px solid #f0f0f0',
          }}>
            <span style={{ userSelect: 'none', color: '#999', marginRight: 8 }}>{i + 1}</span>
            {row.type === 'removed' ? '- ' : ' '}{row.a}
          </div>
          <div style={{ width: 1, background: '#d4d0c8', flexShrink: 0 }} />
          <div style={{
            flex: 1, padding: '1px 8px', whiteSpace: 'pre',
            background: (row.type === 'added' || row.type === 'changed') ? COLORS.added.bg : '#fff',
            color:      (row.type === 'added' || row.type === 'changed') ? COLORS.added.color : COLORS.same.color,
            borderBottom: '1px solid #f0f0f0',
          }}>
            <span style={{ userSelect: 'none', color: '#999', marginRight: 8 }}>{i + 1}</span>
            {(row.type === 'added' || row.type === 'changed') ? '+ ' : ' '}{row.b}
          </div>
        </div>
      ))}

      {/* 图例 */}
      <div style={{ display: 'flex', gap: 16, padding: '4px 8px', background: '#f5f5f5', borderTop: '1px solid #d4d0c8', fontFamily: 'Tahoma', fontSize: 10 }}>
        <span style={{ color: COLORS.removed.color }}>■ 删除</span>
        <span style={{ color: COLORS.added.color   }}>■ 新增</span>
        <span style={{ color: COLORS.changed.color }}>■ 修改</span>
        <span style={{ color: '#999' }}>■ 相同</span>
      </div>
    </div>
  );
}
