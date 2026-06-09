import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllNotes } from '../../services/problemService';

export function NotesCenter() {
  const navigate = useNavigate();
  const [notes,    setNotes]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    getAllNotes()
      .then(res => res.ok ? res.json() : [])
      .then(data => {
        setNotes(data);
        if (data.length > 0) setSelected(data[0].problem_id);
      })
      .catch(() => setNotes([]))
      .finally(() => setLoading(false));
  }, []);

  const selectedNote = notes.find(n => n.problem_id === selected);

  return (
    <div style={{
      width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
      background: '#ece9d8', fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    }}>
      {/* 标题栏 */}
      <div style={{
        height: 28, background: 'linear-gradient(180deg,#2a2a2a 0%,#444444 100%)',
        display: 'flex', alignItems: 'center', padding: '0 10px', flexShrink: 0,
      }}>
        <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>📓 笔记中心 — 所有题目思路</span>
      </div>

      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#555', fontSize: 12 }}>
          加载中...
        </div>
      ) : notes.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#888' }}>
          <span style={{ fontSize: 36 }}>📝</span>
          <span style={{ fontSize: 12 }}>暂无笔记</span>
          <span style={{ fontSize: 11, color: '#aaa' }}>在题目页面切换到「📓 思路笔记」Tab 即可记录</span>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {/* 左侧题目列表 */}
          <div style={{
            width: 200, flexShrink: 0,
            background: '#d4d0c8',
            borderRight: '2px solid', borderColor: '#808080 #fff #fff #808080',
            overflowY: 'auto',
          }}>
            {notes.map(n => (
              <div
                key={n.problem_id}
                onClick={() => setSelected(n.problem_id)}
                style={{
                  padding: '7px 10px', cursor: 'pointer',
                  borderBottom: '1px solid #c0bdb5',
                  background: selected === n.id ? '#555555' : 'transparent',
                  color: selected === n.id ? '#fff' : '#000',
                  fontSize: 11,
                  fontWeight: selected === n.id ? 'bold' : 'normal',
                }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: 2 }}>#{n.problem_id} {n.title || n.slug}</div>
                <div style={{
                  fontSize: 10,
                  color: selected === n.id ? '#ccc' : '#666',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {(n.content || '').slice(0, 30) || '（空笔记）'}
                </div>
              </div>
            ))}
          </div>

          {/* 右侧笔记内容 */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            {selectedNote ? (
              <>
                <div style={{
                  flexShrink: 0, height: 32, background: '#d4d0c8',
                  borderBottom: '1px solid #808080',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0 12px',
                }}>
                  <span style={{ fontWeight: 'bold', fontSize: 12 }}>
                    #{selectedNote.problem_id} {selectedNote.title || selectedNote.slug}
                  </span>
                  <button
                    onClick={() => navigate('/problem', { state: { slug: selectedNote.slug } })}
                    style={{
                      fontSize: 10, padding: '2px 8px', cursor: 'pointer',
                      background: '#d4d0c8', border: '1px solid',
                      borderColor: '#fff #808080 #808080 #fff',
                      fontFamily: 'Tahoma, sans-serif',
                    }}
                  >
                    → 去做题
                  </button>
                </div>

                <div style={{
                  flex: 1, overflowY: 'auto', padding: '12px 14px',
                  background: '#fffff8', fontSize: 12, lineHeight: 1.8,
                  color: '#000', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                }}>
                  {selectedNote.content || <span style={{ color: '#aaa', fontStyle: 'italic' }}>（空笔记）</span>}
                </div>

                <div style={{
                  flexShrink: 0, height: 20, background: '#d4d0c8',
                  borderTop: '1px solid #808080',
                  display: 'flex', alignItems: 'center', padding: '0 10px',
                  fontSize: 10, color: '#555',
                }}>
                  最后更新：{selectedNote.updated_at ? new Date(selectedNote.updated_at).toLocaleString('zh-CN') : '未知'}
                </div>
              </>
            ) : (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888', fontSize: 12 }}>
                选择左侧题目查看笔记
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
