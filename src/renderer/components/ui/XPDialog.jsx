import React from 'react';

/**
 * Windows XP 风格对话框（替代 alert/confirm）
 */
export function XPDialog({ title, message, icon = '⚠️', onClose, buttons = ['确定'] }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
    }}>
      <div style={{
        background: '#ece9d8',
        border: '3px solid',
        borderColor: '#fff #404040 #404040 #fff',
        boxShadow: '4px 4px 10px rgba(0,0,0,0.6)',
        minWidth: 320,
        maxWidth: 480,
        fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
      }}>
        {/* 标题栏 */}
        <div style={{
          background: 'linear-gradient(180deg,#444444 0%,#333333 55%,#222222 100%)',
          height: 28, padding: '0 8px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span style={{ color: '#fff', fontSize: 12, fontWeight: 'bold', textShadow: '1px 1px 1px rgba(0,0,0,.5)' }}>
            {title}
          </span>
          <button onClick={onClose} style={{
            width: 21, height: 21, fontSize: 10, fontWeight: 'bold', cursor: 'pointer',
            background: 'linear-gradient(180deg,#e05050 0%,#c03030 100%)',
            border: '1px solid', borderColor: '#fff #404040 #404040 #fff',
            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>✕</button>
        </div>
        {/* 内容 */}
        <div style={{ padding: '20px 20px 12px', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 32, flexShrink: 0 }}>{icon}</span>
          <p style={{ fontSize: 12, color: '#000', lineHeight: 1.7, margin: 0 }}>{message}</p>
        </div>
        {/* 按钮区 */}
        <div style={{ padding: '8px 16px 14px', display: 'flex', justifyContent: 'center', gap: 8 }}>
          {buttons.map((btn, i) => (
            <button key={i} onClick={onClose} style={{
              minWidth: 72, height: 23, fontSize: 11, cursor: 'pointer',
              background: 'linear-gradient(180deg,#f0ece4 0%,#d4d0c8 100%)',
              border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
              fontFamily: 'Tahoma, sans-serif',
            }}>
              {btn}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
