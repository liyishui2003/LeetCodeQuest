import { API_BASE, AI_BASE } from '../config';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

// ============================================================
// XPDialog — Windows XP 风格确认对话框
// ============================================================
function XPDialog({ title, message, onConfirm, onCancel }) {
  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(0,0,0,0.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999,
    }}>
      <div style={{
        width: 300,
        background: '#ece9d8',
        border: '2px solid',
        borderColor: '#fff #808080 #808080 #fff',
        boxShadow: '4px 4px 12px rgba(0,0,0,0.4)',
        fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
      }}>
        {/* 标题栏 */}
        <div style={{
          height: 26,
          background: 'linear-gradient(180deg, #2a2a2a 0%, #1a1a1a 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 8px',
        }}>
          <span style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>⚠️ {title}</span>
          <button onClick={onCancel} style={{
            width: 16, height: 14, fontSize: 10, lineHeight: '14px',
            background: '#666666', color: '#fff', border: 'none', cursor: 'pointer',
            fontWeight: 'bold', padding: 0, textAlign: 'center',
          }}>✕</button>
        </div>
        {/* 内容 */}
        <div style={{ padding: '18px 16px 12px', fontSize: 12, color: '#000', lineHeight: 1.6 }}>
          {message}
        </div>
        {/* 按钮区 */}
        <div style={{
          padding: '0 16px 14px',
          display: 'flex', justifyContent: 'flex-end', gap: 8,
        }}>
          <button
            onClick={onConfirm}
            style={{
              padding: '4px 20px', fontSize: 11, cursor: 'pointer',
              background: 'linear-gradient(180deg,#d4d0c8,#bbb)',
              border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
              fontFamily: 'Tahoma, sans-serif',
            }}
          >确定</button>
          <button
            onClick={onCancel}
            style={{
              padding: '4px 20px', fontSize: 11, cursor: 'pointer',
              background: 'linear-gradient(180deg,#d4d0c8,#bbb)',
              border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
              fontFamily: 'Tahoma, sans-serif',
            }}
          >取消</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 错误分析 Tab — 可视化统计 user_error_log
// ============================================================
function ErrorAnalysisTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/api/error-stats`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888', fontSize: 12 }}>
      加载中...
    </div>
  );

  if (!data || data.summary?.total_errors === 0) return (
    <div style={{
      flex: 1, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 10, color: '#888',
    }}>
      <span style={{ fontSize: 40 }}>🎉</span>
      <span style={{ fontSize: 13, fontWeight: 'bold' }}>暂无错误记录</span>
      <span style={{ fontSize: 11, color: '#aaa' }}>继续保持，零错误之路延续中！</span>
    </div>
  );

  const { error_types = [], trend = [], top_error_tags = [], recent_errors = [], summary = {} } = data;
  const totalErrors = summary.total_errors || 0;
  const maxCount = error_types.length > 0 ? Math.max(...error_types.map(e => e.count)) : 1;

  // 错误类型颜色映射（统一用沉稳灰色）
  const errorColor = () => '#444444';

  return (
    <div style={{
      flex: 1, overflowY: 'auto', padding: '12px 16px',
      background: '#fff', fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    }}>
      {/* 总览卡片 */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        {[
          { icon: '❌', label: '总错误次数', value: totalErrors },
          { icon: '📚', label: '涉及题目数', value: summary.affected_problems || 0 },
          {
            icon: '📅', label: '最近出错',
            value: summary.last_error_at
              ? new Date(summary.last_error_at).toLocaleDateString('zh-CN')
              : '—',
          },
        ].map(card => (
          <div key={card.label} style={{
            flex: 1, background: '#f8f9fa',
            border: '2px solid', borderColor: '#fff #d0d0d0 #d0d0d0 #fff',
            padding: '8px 10px', textAlign: 'center',
          }}>
            <div style={{ fontSize: 20, marginBottom: 2 }}>{card.icon}</div>
            <div style={{ fontSize: 18, fontWeight: 'bold', color: '#444444', fontFamily: 'Courier New' }}>{card.value}</div>
            <div style={{ fontSize: 10, color: '#666' }}>{card.label}</div>
          </div>
        ))}
      </div>

      {/* 错误类型分布（横向条形图） */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 'bold', color: '#000000', marginBottom: 8, borderBottom: '1px solid #ccc', paddingBottom: 4 }}>
          🔴 错误类型分布
        </div>
        {error_types.map(et => (
          <div key={et.error_type} style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 2 }}>
              <span style={{ color: errorColor(et.error_type), fontWeight: 'bold' }}>{et.error_type}</span>
              <span style={{ color: '#555' }}>{et.count} 次（{Math.round(et.count / totalErrors * 100)}%）</span>
            </div>
            <div style={{ height: 12, background: '#f0f0f0', border: '1px solid #d0d0d0', position: 'relative' }}>
              <div style={{
                height: '100%',
                width: `${(et.count / maxCount) * 100}%`,
                background: errorColor(et.error_type),
                transition: 'width 0.6s ease',
              }} />
            </div>
          </div>
        ))}
      </div>

      {/* 高频易错标签 */}
      {top_error_tags.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 'bold', color: '#000000', marginBottom: 8, borderBottom: '1px solid #ccc', paddingBottom: 4 }}>
            🏷️ 高频易错知识点
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {top_error_tags.map(({ tag, count }) => (
              <div key={tag} style={{
                display: 'flex', alignItems: 'center', gap: 4,
                padding: '3px 10px',
                background: '#f8f8f8',
                border: '1px solid #cccccc',
                borderRadius: 3, fontSize: 11,
              }}>
                <span style={{ color: '#444444', fontWeight: 'bold' }}>{tag}</span>
                <span style={{
                  fontSize: 9, background: '#444444', color: '#fff',
                  borderRadius: 8, padding: '0 4px',
                }}>{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 近30天错误趋势迷你图 */}
      {trend.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 'bold', color: '#000000', marginBottom: 8, borderBottom: '1px solid #ccc', paddingBottom: 4 }}>
            📉 近30天错误趋势
          </div>
          <ErrorTrendMini trend={trend} />
        </div>
      )}

      {/* 最近出错记录 */}
      {recent_errors.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 'bold', color: '#000000', marginBottom: 8, borderBottom: '1px solid #ccc', paddingBottom: 4 }}>
            🕐 最近错误记录（最新20条）
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {recent_errors.map((r, i) => (
              <div key={i} style={{
                padding: '6px 10px',
                background: '#fafafa',
                border: '1px solid #e8e8e8',
                borderLeft: '3px solid #444444',
                fontSize: 11, display: 'flex', gap: 8, alignItems: 'flex-start',
              }}>
                <span style={{ color: '#444444', fontWeight: 'bold', flexShrink: 0 }}>{r.error_type}</span>
                <span style={{ color: '#333', fontWeight: 'bold', flexShrink: 0 }}>{r.title || r.problem_slug}</span>
                {r.error_detail && (
                  <span style={{ color: '#888', fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.error_detail}
                  </span>
                )}
                <span style={{ color: '#aaa', fontSize: 9, flexShrink: 0, marginLeft: 'auto' }}>
                  {r.created_at ? new Date(r.created_at).toLocaleDateString('zh-CN') : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 错误趋势迷你柱状图
function ErrorTrendMini({ trend }) {
  const maxCount = Math.max(...trend.map(t => t.count), 1);
  const H = 40;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: H, padding: '0 2px' }}>
      {trend.map(t => {
        const barH = Math.max(4, (t.count / maxCount) * H);
        return (
          <div
            key={t.date}
            title={`${t.date}: ${t.count} 次错误`}
            style={{
              flex: 1, height: barH,
              background: '#444444',
              opacity: 0.5,
              cursor: 'default',
              minWidth: 4,
            }}
          />
        );
      })}
    </div>
  );
}

// ============================================================
// 来时路 - 错题记录页面（主组件）
// ============================================================
function WrongProblemPage() {
  const navigate = useNavigate();
  const [wrongProblems, setWrongProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [activeTab, setActiveTab] = useState('wrong'); // 'wrong' | 'analysis'
  // XPDialog 状态
  const [confirmDialog, setConfirmDialog] = useState(null); // { id }

  useEffect(() => {
    fetchWrongProblems();
  }, []);

  const fetchWrongProblems = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/wrong-problems`);
      const data = await res.json();
      setWrongProblems(data || []);
      if (data && data.length > 0 && !selected) {
        setSelected(data[0]);
      }
    } catch (err) {
      console.error('Failed to fetch wrong problems:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (problem) => {
    await fetch(`${API_BASE}/api/wrong-problems/${problem.id}/retry`, { method: 'POST' });
    navigate('/problem', { state: { slug: problem.slug, problemId: problem.problem_id } });
  };

  const handleResolve = async (id) => {
    await fetch(`${API_BASE}/api/wrong-problems/${id}/resolve`, { method: 'POST' });
    fetchWrongProblems();
  };

  // 改为 XPDialog 确认
  const handleDeleteClick = (id) => {
    setConfirmDialog({ id });
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDialog) return;
    await fetch(`${API_BASE}/api/wrong-problems/${confirmDialog.id}`, { method: 'DELETE' });
    setConfirmDialog(null);
    setSelected(null);
    fetchWrongProblems();
  };

  const getDifficultyColor = () => '#444444';

  // 黑白灰配色
  const ROAD_BG = 'linear-gradient(180deg, #2a2a2a 0%, #1a1a1a 100%)';
  const ROAD_SELECTED = '#333333';

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      background: '#ece9d8',
      fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    }}>
      {/* XPDialog 确认弹窗 */}
      {confirmDialog && (
        <XPDialog
          title="确认删除"
          message="确定要删除这条错题记录吗？此操作不可撤销。"
          onConfirm={handleDeleteConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {/* 标题栏 — 公路深蓝配色 */}
      <div style={{
        height: 28,
        background: ROAD_BG,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 10px',
        flexShrink: 0,
      }}>
        <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>
          🛣️ 来时路 — 错题记录
        </span>
        <div style={{ display: 'flex', gap: 10 }}></div>
      </div>

      {/* Tab 切换行 */}
      <div style={{
        flexShrink: 0,
        display: 'flex',
        borderBottom: '2px solid #808080',
        background: '#d4d0c8',
      }}>
        {[
          { key: 'wrong', label: '📋 错题列表' },
          { key: 'analysis', label: '📊 错误分析' },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: '5px 18px',
              fontSize: 11,
              cursor: 'pointer',
              background: activeTab === tab.key ? '#ece9d8' : '#d4d0c8',
              border: 'none',
              borderRight: '1px solid #808080',
              borderBottom: activeTab === tab.key ? '2px solid #ece9d8' : 'none',
              marginBottom: activeTab === tab.key ? -2 : 0,
              fontWeight: activeTab === tab.key ? 'bold' : 'normal',
              color: activeTab === tab.key ? '#000000' : '#555555',
              fontFamily: 'Tahoma, sans-serif',
              position: 'relative',
              zIndex: activeTab === tab.key ? 1 : 0,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 内容区 */}
      {activeTab === 'analysis' ? (
        <ErrorAnalysisTab />
      ) : loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          加载中...
        </div>
      ) : wrongProblems.length === 0 ? (
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          color: '#666',
        }}>
          <span style={{ fontSize: 48 }}>✨</span>
          <span style={{ fontSize: 14, fontWeight: 'bold' }}>太棒了！暂无错题记录</span>
          <span style={{ fontSize: 11, color: '#888' }}>继续加油，保持正确率！</span>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {/* 左侧错题列表 */}
          <div style={{
            width: 220,
            flexShrink: 0,
            background: '#d4d0c8',
            borderRight: '2px solid',
            borderColor: '#808080 #fff #fff #808080',
            overflowY: 'auto',
          }}>
            {wrongProblems.map(wp => (
              <div
                key={wp.id}
                onClick={() => setSelected(wp)}
                style={{
                  padding: '8px 10px',
                  cursor: 'pointer',
                  borderBottom: '1px solid #c0bdb5',
                  background: selected?.id === wp.id ? ROAD_SELECTED : 'transparent',
                  color: selected?.id === wp.id ? '#fff' : '#000',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <span style={{
                    fontSize: 9,
                    padding: '1px 4px',
                    background: getDifficultyColor(wp.difficulty),
                    color: '#fff',
                    borderRadius: 2,
                  }}>
                    {wp.difficulty || '未知'}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 'bold' }}>
                    #{wp.problem_id} {wp.title || wp.slug}
                  </span>
                </div>
                <div style={{
                  fontSize: 10,
                  color: selected?.id === wp.id ? '#ddd' : '#666',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}>
                  <span>{wp.error_type}</span>
                  {wp.resolved ? (
                    <span style={{ color: '#444444' }}>✅ 已攻克</span>
                  ) : (
                    <span>重试 {wp.retry_count} 次</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* 右侧详情 */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            {selected ? (
              <>
                {/* 详情头部 */}
                <div style={{
                  flexShrink: 0,
                  padding: '12px 16px',
                  background: '#fffff8',
                  borderBottom: '1px solid #808080',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{
                      fontSize: 10,
                      padding: '2px 6px',
                      background: getDifficultyColor(selected.difficulty),
                      color: '#fff',
                      borderRadius: 2,
                    }}>
                      {selected.difficulty || '未知'}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 'bold' }}>
                      #{selected.problem_id} {selected.title || selected.slug}
                    </span>
                    {selected.resolved && (
                      <span style={{ fontSize: 11, color: '#444444' }}>✅ 已攻克</span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: '#555' }}>
                    📅 首次出错: {selected.created_at ? new Date(selected.created_at).toLocaleString('zh-CN') : '未知'}
                    {' | '}
                    🔄 重试次数: {selected.retry_count || 0}
                    {selected.last_retry_at && (
                      <> | 最后重试: {new Date(selected.last_retry_at).toLocaleString('zh-CN')}</>
                    )}
                  </div>
                  {selected.tags && (
                    <div style={{ marginTop: 6, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {selected.tags.split(',').map((tag, i) => (
                        <span key={i} style={{
                          fontSize: 9,
                          padding: '1px 5px',
                          background: '#e0e0e0',
                          borderRadius: 3,
                          color: '#555',
                        }}>
                          {tag.trim()}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 错误详情 */}
                <div style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '12px 16px',
                  background: '#fff',
                  fontSize: 12,
                  lineHeight: 1.7,
                }}>
                  <div style={{ marginBottom: 12 }}>
                    <strong style={{ color: '#333333' }}>❌ 错误类型:</strong> {selected.error_type || 'Wrong Answer'}
                  </div>
                  {selected.error_detail && (
                    <div style={{
                      background: '#f8f8f8',
                      border: '1px solid #d0d0d0',
                      padding: 10,
                      borderRadius: 4,
                      marginBottom: 12,
                      whiteSpace: 'pre-wrap',
                    }}>
                      {selected.error_detail}
                    </div>
                  )}
                </div>

                {/* 操作按钮 */}
                <div style={{
                  flexShrink: 0,
                  padding: '10px 16px',
                  background: '#d4d0c8',
                  borderTop: '1px solid #808080',
                  display: 'flex',
                  gap: 8,
                }}>
                  <button
                    onClick={() => handleRetry(selected)}
                    style={{
                      padding: '6px 16px',
                      fontSize: 11,
                      cursor: 'pointer',
                      background: 'linear-gradient(180deg, #444444 0%, #333333 100%)',
                      color: '#fff',
                      border: '2px solid',
                      borderColor: '#888888 #333333 #333333 #888888',
                      fontFamily: 'Tahoma, sans-serif',
                      fontWeight: 'bold',
                    }}
                  >
                    🔄 重练此题
                  </button>
                  {!selected.resolved && (
                    <button
                      onClick={() => handleResolve(selected.id)}
                      style={{
                        padding: '6px 16px',
                        fontSize: 11,
                        cursor: 'pointer',
                        background: 'linear-gradient(180deg, #00b894 0%, #009973 100%)',
                        color: '#fff',
                        border: '2px solid',
                        borderColor: '#55efc4 #006644 #006644 #55efc4',
                        fontFamily: 'Tahoma, sans-serif',
                      }}
                    >
                      ✅ 标记已攻克
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteClick(selected.id)}
                    style={{
                      padding: '6px 16px',
                      fontSize: 11,
                      cursor: 'pointer',
                      background: '#d4d0c8',
                      border: '2px solid',
                      borderColor: '#fff #808080 #808080 #fff',
                      fontFamily: 'Tahoma, sans-serif',
                      marginLeft: 'auto',
                    }}
                  >
                    🗑️ 删除
                  </button>
                </div>
              </>
            ) : (
              <div style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#888',
              }}>
                选择左侧错题查看详情
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default WrongProblemPage;
