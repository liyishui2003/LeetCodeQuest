import { API_BASE } from '../config';
import React, { useState } from 'react';

// ============================================================
// 数据中心 - 题目管理 & 数据备份
// ============================================================
function DataCenterPage() {
  // ── 批量导入题目 ──────────────────────────────────────────
  const [importIds, setImportIds] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const handleImport = async () => {
    const ids = importIds
      .split(/[\s,，、]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(Number)
      .filter(n => n > 0);
    if (ids.length === 0) {
      setImportResult({ type: 'error', text: '请输入有效的题目 ID（数字，用空格或逗号分隔）' });
      return;
    }
    setImporting(true);
    setImportResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/problems/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problemIds: ids }),
      });
      const data = await res.json();
      if (res.ok) {
        const lines = [data.message];
        if (data.success?.length) lines.push(`成功：${data.success.map(p => p.title || p.slug).join('、')}`);
        if (data.skipped?.length) lines.push(`跳过（已存在）：${data.skipped.map(p => p.title || p.slug).join('、')}`);
        if (data.failed?.length)  lines.push(`失败：${data.failed.map(p => `${p.id}（${p.reason}）`).join('、')}`);
        setImportResult({ type: data.failed?.length === ids.length ? 'error' : 'success', text: lines.join('\n') });
        if (data.success?.length) setImportIds('');
      } else {
        setImportResult({ type: 'error', text: data.error || '导入失败' });
      }
    } catch {
      setImportResult({ type: 'error', text: '网络错误，请确认后端服务已启动' });
    } finally {
      setImporting(false);
    }
  };

  // ── 导入数据还原 ──────────────────────────────────────────
  const [importingData, setImportingData] = useState(false);
  const [importDataResult, setImportDataResult] = useState(null);

  const handleImportData = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      setImportingData(true);
      setImportDataResult(null);
      try {
        const json = JSON.parse(ev.target.result);
        const res = await fetch(`${API_BASE}/api/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(json),
        });
        const data = await res.json();
        if (res.ok) {
          const r = data.report?.restored || {};
          const lines = [data.message];
          if (r.user_settings)    lines.push(`· 用户设置已还原`);
          if (r.user_progress)    lines.push(`· 做题进度：${r.user_progress} 条`);
          if (r.user_memory)      lines.push(`· AI 记忆：${r.user_memory} 条`);
          if (r.user_error_log)   lines.push(`· 错误记录：${r.user_error_log} 条`);
          setImportDataResult({ type: 'success', text: lines.join('\n') });
        } else {
          setImportDataResult({ type: 'error', text: data.error || '导入失败' });
        }
      } catch (err) {
        setImportDataResult({ type: 'error', text: `解析失败：${err.message}` });
      } finally {
        setImportingData(false);
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // ── 导出全量数据 ──────────────────────────────────────────
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState(null);

  const handleExport = async () => {
    setExporting(true);
    setExportMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/export`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setExportMsg({ type: 'error', text: d.error || '导出失败' });
        return;
      }
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      a.href     = url;
      a.download = `leetcodequest_export_${date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportMsg({ type: 'success', text: '导出成功，文件已下载' });
      setTimeout(() => setExportMsg(null), 3000);
    } catch {
      setExportMsg({ type: 'error', text: '网络错误，请确认后端服务已启动' });
    } finally {
      setExporting(false);
    }
  };

  // ---------- 通用样式 ----------
  const cardStyle = {
    background: '#fff',
    border: '2px solid',
    borderColor: '#808080 #fff #fff #808080',
    padding: 20,
  };
  const sectionTitleStyle = (color = '#000000') => ({
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 15,
    color,
    borderBottom: '1px solid #ccc',
    paddingBottom: 8,
  });
  const labelStyle = {
    display: 'block',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 5,
    color: '#333',
  };
  const inputStyle = {
    width: '100%',
    padding: '6px 8px',
    fontSize: 12,
    border: '2px solid',
    borderColor: '#808080 #fff #fff #808080',
    background: '#fff',
    outline: 'none',
    boxSizing: 'border-box',
  };
  const hintStyle = { fontSize: 11, color: '#888', lineHeight: 1.6, marginTop: 10 };

  const msgBox = (msg) => msg ? (
    <div style={{
      fontSize: 11, whiteSpace: 'pre-line',
      color: msg.type === 'success' ? '#333333' : '#444444',
      padding: '6px 10px',
      background: msg.type === 'success' ? '#e8e8e8' : '#f0f0f0',
      border: `1px solid ${msg.type === 'success' ? '#cccccc' : '#dddddd'}`,
      borderRadius: 3, lineHeight: 1.6,
    }}>{msg.text}</div>
  ) : null;

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      background: '#ece9d8',
      fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    }}>
      {/* 标题栏 */}
      <div style={{
        height: 28,
        background: 'linear-gradient(180deg, #2a2a2a 0%, #1a1a1a 55%, #111111 100%)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 10px',
        flexShrink: 0,
      }}>
        <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>数据中心</span>
      </div>

      {/* 内容区域 */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '20px 30px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}>

        {/* ── 批量导入题目 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle('#000000')}>批量导入 LeetCode 题目</div>
          <div style={{
            background: '#f0f0f0', border: '1px solid #cccccc',
            borderRadius: 3, padding: '10px 12px',
            fontSize: 11, color: '#333333', lineHeight: 1.8, marginBottom: 14,
          }}>
            填写 LeetCode 题目编号（如 <strong>1, 2, 3</strong> 或 <strong>1 2 3</strong>），系统将自动从 LeetCode CN 抓取题目内容并添加到关卡地图。<br />
            需要先在「设置 → LeetCode 认证」中配置有效的 Cookie。单次最多导入 50 道。
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>题目 ID（空格、逗号均可分隔）</label>
            <textarea
              rows={3}
              value={importIds}
              onChange={e => setImportIds(e.target.value)}
              placeholder="例如：1 2 3 21 70  或  1,2,3,21,70"
              style={{ ...inputStyle, resize: 'vertical', fontFamily: 'Courier New', fontSize: 12 }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <button
              onClick={handleImport}
              disabled={importing || !importIds.trim()}
              style={{
                height: 30, padding: '0 18px', fontSize: 12,
                cursor: (importing || !importIds.trim()) ? 'not-allowed' : 'pointer',
                background: (importing || !importIds.trim())
                  ? 'linear-gradient(180deg, #d4d0c8 0%, #c0bcb4 100%)'
                  : 'linear-gradient(180deg, #555555 0%, #333333 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                color: '#fff', fontWeight: 'bold', fontFamily: 'Tahoma, sans-serif',
                opacity: (importing || !importIds.trim()) ? 0.7 : 1,
              }}
            >
              {importing ? '导入中...' : '开始导入'}
            </button>
            {msgBox(importResult)}
          </div>
        </div>

        {/* ── 数据备份 & 还原 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle('#000000')}>数据备份 &amp; 还原</div>

          {/* 导出区 */}
          <div style={{
            background: '#f5f5f5', border: '1px solid #bdbdbd',
            borderRadius: 3, padding: '14px 16px', marginBottom: 16,
          }}>
            <div style={{ fontSize: 12, fontWeight: 'bold', color: '#333333', marginBottom: 8 }}>导出全量数据</div>
            <div style={{
              fontSize: 11, color: '#424242', lineHeight: 1.8, marginBottom: 12,
            }}>
              将下载一个 <code style={{ background: '#eeeeee', padding: '1px 4px' }}>.json</code> 文件，包含：<br />
              · 所有题目及进度（是否完成、完成时间）<br />
              · 提交历史记录（最近 500 条）<br />
              · AI 学习记忆（Memory / 错误模式画像）<br />
              · 用户设置（昵称、头像等）
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                onClick={handleExport}
                disabled={exporting}
                style={{
                  height: 30, padding: '0 18px', fontSize: 12,
                  cursor: exporting ? 'wait' : 'pointer',
                  background: exporting
                    ? 'linear-gradient(180deg, #d4d0c8 0%, #c0bcb4 100%)'
                    : 'linear-gradient(180deg, #555555 0%, #333333 100%)',
                  border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                  color: '#fff', fontWeight: 'bold', fontFamily: 'Tahoma, sans-serif',
                }}
              >
                {exporting ? '导出中...' : '下载全量数据'}
              </button>
              {exportMsg && (
                <span style={{
                  fontSize: 11,
                  color: exportMsg.type === 'success' ? '#333333' : '#444444',
                  padding: '4px 8px',
                  background: exportMsg.type === 'success' ? '#e8e8e8' : '#f0f0f0',
                  border: `1px solid ${exportMsg.type === 'success' ? '#cccccc' : '#dddddd'}`,
                  borderRadius: 3,
                }}>{exportMsg.text}</span>
              )}
            </div>
          </div>

          {/* 导入还原区 */}
          <div style={{
            background: '#f0f0f0', border: '1px solid #cccccc',
            borderRadius: 3, padding: '14px 16px',
          }}>
            <div style={{ fontSize: 12, fontWeight: 'bold', color: '#333333', marginBottom: 8 }}>导入还原备份</div>
            <div style={{
              fontSize: 11, color: '#444444', lineHeight: 1.8, marginBottom: 12,
            }}>
              选择由本应用导出的 <code style={{ background: '#e0e0e0', padding: '1px 4px' }}>leetcodequest_export_*.json</code> 文件，系统将自动还原：<br />
              · 昵称、头像、番茄钟设置（不覆盖 LeetCode Cookie 和 API Key）<br />
              · 做题进度（已完成状态） · AI 学习记忆 &amp; 错误记录<br />
              已存在的数据将被覆盖，认证凭证不受影响。
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <label style={{
                display: 'inline-block', height: 30, padding: '0 18px', lineHeight: '30px',
                fontSize: 12, cursor: importingData ? 'wait' : 'pointer',
                background: importingData
                  ? 'linear-gradient(180deg, #d4d0c8 0%, #c0bcb4 100%)'
                  : 'linear-gradient(180deg, #555555 0%, #333333 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                color: '#fff', fontWeight: 'bold', fontFamily: 'Tahoma, sans-serif',
                userSelect: 'none',
              }}>
                {importingData ? '导入中...' : '选择 JSON 文件导入'}
                <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleImportData} disabled={importingData} />
              </label>
              {msgBox(importDataResult)}
            </div>
          </div>

          <div style={hintStyle}>
            💡 建议定期导出备份，迁移设备时可通过导入还原所有数据。
          </div>
        </div>

      </div>
    </div>
  );
}

export default DataCenterPage;
