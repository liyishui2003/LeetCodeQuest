import { API_BASE, AI_BASE } from '../config';
import React, { useState, useEffect, useCallback } from 'react';
// 🔧 临时修复：确保 ReactFlow 使用正确的 React
if (typeof window !== 'undefined') {
  window.React = React;
}
import { useNavigate } from 'react-router-dom';
import ReactFlow, {
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  MarkerType
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from 'dagre';
import RetroNode from '../components/RetroNode';
import { XPDialog } from '../components/ui/XPDialog';
import './HomePage.css';

const nodeTypes = { retro: RetroNode };

// ── 配色：黑白极简风格 ─────────────────────────────────────
const BLACK = { color: '#1a1a1a', bg: '#f2f2f2', border: '#888' };
const GRAY  = { color: '#666',    bg: '#fafafa', border: '#ccc' };

const TAG_THEMES = {
  '哈希表':         { ...BLACK, desc: '用空间换时间的神器' },
  '双指针':         { ...BLACK, desc: '收缩逼近、对撞指针' },
  '滑动窗口':       { ...BLACK, desc: '连续子数组最优解' },
  '栈':             { ...GRAY, desc: '后进先出，括号匹配' },
  '二分查找':       { ...BLACK, desc: 'O(log n) 查找利器' },
  '链表':           { ...GRAY, desc: '指针操作、快慢指针' },
  '树':             { ...BLACK, desc: 'DFS/BFS 遍历' },
  '二叉树':         { ...BLACK, desc: '二叉树遍历与构造' },
  '堆':             { ...BLACK, desc: 'Top-K 问题、优先队列' },
  '回溯':           { ...GRAY, desc: '枚举所有可能，剪枝加速' },
  '图':             { ...BLACK, desc: 'BFS/DFS/并查集' },
  '动态规划':       { ...BLACK, desc: '最优子结构，记忆化搜索' },
  '贪心':           { ...GRAY, desc: '局部最优，全局最优' },
  '数组':           { ...GRAY, desc: '基础数据结构' },
  '字符串':         { ...GRAY, desc: '字符处理与模式匹配' },
  '排序':           { ...GRAY, desc: '各类排序算法应用' },
  '广度优先搜索':   { ...BLACK, desc: 'BFS 层序遍历' },
  '深度优先搜索':   { ...BLACK, desc: 'DFS 深度遍历' },
  '分治':           { ...GRAY, desc: '分而治之' },
  '前缀和':         { ...GRAY, desc: '区间查询优化' },
  '矩阵':           { ...GRAY, desc: '二维数组操作' },
  '递归':           { ...BLACK, desc: '函数自我调用' },
};

// 默认主题
const DEFAULT_THEME = { ...GRAY, desc: '综合题目' };

// 题数太少（≤1）则过滤掉，不在大厅显示
const MIN_PROBLEMS = 2;

// ─── dagre 自动布局 ────────────────────────────────────────────
const getLayoutedElements = (nodes, edges) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: 'TB', ranksep: 120, nodesep: 100 });
  const nodeWidth = 200, nodeHeight = 120;
  nodes.forEach(n => dagreGraph.setNode(n.id, { width: nodeWidth, height: nodeHeight }));
  edges.forEach(e => dagreGraph.setEdge(e.source, e.target));
  dagre.layout(dagreGraph);
  const layoutedNodes = nodes.map(n => {
    const pos = dagreGraph.node(n.id);
    return { ...n, position: { x: pos.x - nodeWidth / 2, y: pos.y - nodeHeight / 2 } };
  });
  return { nodes: layoutedNodes, edges };
};

// ─────────────────────────────────────────────────────────────
// 关卡内地图视图（ReactFlow 拓扑图）
// ─────────────────────────────────────────────────────────────
function StageMap({ tag, theme, onBack, isUserMode = false }) {
  const navigate = useNavigate();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [progress, setProgress] = useState({ solved: 0, total: 0 });

  // 管理模式相关状态（仅用户自定义关卡）
  const [manageMode, setManageMode] = useState(false);
  const [rawProblems, setRawProblems] = useState([]); // 原始题目数据（用于管理面板）
  const [selectedForDep, setSelectedForDep] = useState(null); // 第一步：选中的源节点
  const [editingProblem, setEditingProblem] = useState(null); // 正在编辑的题目
  const [editTags, setEditTags] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [manageSaving, setManageSaving] = useState(false);
  const [manageMsg, setManageMsg] = useState(null);
  const [rawDeps, setRawDeps] = useState([]); // 原始依赖数据

  const fetchMap = useCallback(async () => {
    setLoading(true);
    try {
      const url = tag === 'all'
        ? `${API_BASE}/api/problems/map`
        : `${API_BASE}/api/problems/map/by-tag?tag=${encodeURIComponent(tag)}`;
      const res = await fetch(url);
      const data = await res.json();

      setRawProblems(data.nodes || []);
      setRawDeps(data.edges || []);

      const flowNodes = data.nodes.map(node => ({
        id: String(node.id),
        type: 'retro',
        data: { id: node.id, title: node.title, difficulty: node.difficulty, status: node.status, slug: node.slug },
        position: node.position,
      }));
      const flowEdges = data.edges.map(e => ({
        id: `e${e.source}-${e.target}`,
        source: String(e.source),
        target: String(e.target),
        type: 'smoothstep',
        animated: true,
        style: { stroke: theme.border, strokeWidth: 2.5, filter: 'drop-shadow(1px 1px 1px rgba(0,0,0,0.2))' },
        markerEnd: { type: MarkerType.ArrowClosed, color: theme.border, width: 18, height: 18 },
      }));

      const { nodes: ln, edges: le } = getLayoutedElements(flowNodes, flowEdges);
      setNodes(ln);
      setEdges(le);
      const solved = data.nodes.filter(n => n.status === 'solved').length;
      setProgress({ solved, total: data.nodes.length });
    } catch (err) {
      console.error('Failed to fetch map:', err);
    } finally {
      setLoading(false);
    }
  }, [tag]);

  useEffect(() => { fetchMap(); }, [fetchMap]);

  const onNodeClick = useCallback((event, node) => {
    if (manageMode) {
      // 管理模式：点击节点进行依赖设置
      if (!selectedForDep) {
        setSelectedForDep(node.id);
        setManageMsg({ type: 'info', text: `已选中「${node.data.title}」，再点击另一个题目以设置其为前置依赖` });
      } else if (selectedForDep === node.id) {
        setSelectedForDep(null);
        setManageMsg(null);
      } else {
        // 设置 selectedForDep → node 的依赖关系（selectedForDep 作为 node 的前置）
        setManageSaving(true);
        fetch(`${API_BASE}/api/problems/user/dependency`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problem_id: parseInt(node.id), prerequisite_id: parseInt(selectedForDep), action: 'add' }),
        })
          .then(r => r.json())
          .then(d => {
            if (d.success) {
              setManageMsg({ type: 'success', text: `✅ 已设置前置依赖：先完成「${nodes.find(n => n.id === selectedForDep)?.data.title}」才能解锁「${node.data.title}」` });
              fetchMap();
            } else {
              setManageMsg({ type: 'error', text: d.error || '设置失败' });
            }
          })
          .catch(() => setManageMsg({ type: 'error', text: '网络错误' }))
          .finally(() => { setManageSaving(false); setSelectedForDep(null); });
      }
      return;
    }
    if (node.data.status === 'locked') {
      setDialog({ title: '题目已锁定', message: `「${node.data.title}」尚未解锁。\n\n请先完成前置题目，即可自动解锁此题目！`, icon: '🔒' });
      return;
    }
    navigate('/problem', { state: { slug: node.data.slug, problemId: node.data.id } });
  }, [navigate, manageMode, selectedForDep, nodes, fetchMap]);

  const handleDeleteProblem = async (id, title) => {
    if (!window.confirm(`确定要删除题目「${title}」吗？\n\n相关依赖关系和进度也会一并删除，此操作不可撤销。`)) return;
    setManageSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/problems/user/${id}`, { method: 'DELETE' });
      const d = await res.json();
      if (d.success) {
        setManageMsg({ type: 'success', text: `✅ 已删除「${title}」` });
        fetchMap();
      } else {
        setManageMsg({ type: 'error', text: d.error || '删除失败' });
      }
    } catch {
      setManageMsg({ type: 'error', text: '网络错误' });
    } finally {
      setManageSaving(false);
    }
  };

  const handleRemoveDep = async (problemId, prereqId) => {
    setManageSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/problems/user/dependency`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem_id: problemId, prerequisite_id: prereqId, action: 'remove' }),
      });
      const d = await res.json();
      if (d.success) { fetchMap(); setManageMsg({ type: 'success', text: '依赖已取消' }); }
      else setManageMsg({ type: 'error', text: d.error || '操作失败' });
    } catch {
      setManageMsg({ type: 'error', text: '网络错误' });
    } finally {
      setManageSaving(false);
    }
  };

  const handleOpenEdit = (prob) => {
    setEditingProblem(prob);
    setEditTags(prob.tags || '');
    setEditTitle(prob.title || '');
  };

  const handleSaveEdit = async () => {
    if (!editingProblem) return;
    setManageSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/problems/user/${editingProblem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags: editTags.trim(), title: editTitle.trim() }),
      });
      const d = await res.json();
      if (d.success) {
        setManageMsg({ type: 'success', text: '✅ 已保存修改' });
        setEditingProblem(null);
        fetchMap();
      } else {
        setManageMsg({ type: 'error', text: d.error || '保存失败' });
      }
    } catch {
      setManageMsg({ type: 'error', text: '网络错误' });
    } finally {
      setManageSaving(false);
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.solved / progress.total) * 100) : 0;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#ece9d8', position: 'relative' }}>
      {dialog && <XPDialog title={dialog.title} message={dialog.message} icon={dialog.icon} onClose={() => setDialog(null)} />}

      {/* 编辑题目弹窗 */}
      {editingProblem && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 200,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#ece9d8', border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
            width: 420, fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
          }}>
            <div style={{ height: 26, background: 'linear-gradient(180deg, #444444 0%, #333333 100%)', display: 'flex', alignItems: 'center', padding: '0 8px', gap: 6 }}>
              <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 12, flex: 1 }}>编辑题目信息</span>
              <button onClick={() => setEditingProblem(null)} style={{ width: 18, height: 16, fontSize: 10, cursor: 'pointer', background: '#d4d0c8', border: '1px solid #808080', color: '#000', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 'bold', marginBottom: 4, color: '#333' }}>题目标题</label>
                <input
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  style={{ width: '100%', padding: '5px 7px', fontSize: 12, border: '2px solid', borderColor: '#808080 #fff #fff #808080', background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 'bold', marginBottom: 4, color: '#333' }}>标签（逗号分隔）</label>
                <input
                  value={editTags}
                  onChange={e => setEditTags(e.target.value)}
                  placeholder="例如：数组,哈希表,双指针"
                  style={{ width: '100%', padding: '5px 7px', fontSize: 12, border: '2px solid', borderColor: '#808080 #fff #fff #808080', background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                />
                <div style={{ fontSize: 10, color: '#888', marginTop: 4 }}>标签决定题目出现在哪些官方路线关卡中</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button onClick={() => setEditingProblem(null)} style={{ height: 26, padding: '0 14px', fontSize: 11, cursor: 'pointer', background: 'linear-gradient(180deg, #f0ece4 0%, #d4d0c8 100%)', border: '2px solid', borderColor: '#fff #808080 #808080 #fff', fontFamily: 'Tahoma, sans-serif' }}>取消</button>
                <button onClick={handleSaveEdit} disabled={manageSaving} style={{ height: 26, padding: '0 14px', fontSize: 11, cursor: manageSaving ? 'wait' : 'pointer', background: 'linear-gradient(180deg, #444444 0%, #333333 100%)', border: '2px solid', borderColor: '#fff #808080 #808080 #fff', fontFamily: 'Tahoma, sans-serif', color: '#fff', fontWeight: 'bold' }}>保存</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 关卡标题栏 */}
      <div style={{
        height: 30,
        background: `linear-gradient(90deg, ${theme.color} 0%, ${theme.color}cc 100%)`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 10px', flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={onBack}
            style={{
              height: 20, padding: '0 8px', fontSize: 11, cursor: 'pointer',
              background: 'rgba(255,255,255,0.25)', border: '1px solid rgba(255,255,255,0.5)',
              color: '#fff', fontFamily: 'Tahoma, sans-serif', display: 'flex', alignItems: 'center', gap: 4,
            }}
          >
            ◀ 返回
          </button>
          <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 12, textShadow: '1px 1px 2px rgba(0,0,0,0.4)' }}>
            {tag === 'all' ? '全部题目' : tag} 关卡
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11 }}>{progress.solved}/{progress.total} 题已完成</span>
          {/* 管理模式按钮（仅用户关卡） */}
          {isUserMode && (
            <button
              onClick={() => { setManageMode(v => !v); setSelectedForDep(null); setManageMsg(null); }}
              style={{
                height: 20, padding: '0 10px', fontSize: 11, cursor: 'pointer',
                background: manageMode ? 'rgba(255,200,0,0.9)' : 'rgba(255,255,255,0.2)',
                border: `1px solid ${manageMode ? '#ffcc00' : 'rgba(255,255,255,0.5)'}`,
                color: manageMode ? '#000' : '#fff',
                fontFamily: 'Tahoma, sans-serif', fontWeight: manageMode ? 'bold' : 'normal',
              }}
            >
              {manageMode ? '⚙ 管理中' : '⚙ 管理'}
            </button>
          )}
        </div>
      </div>

      {/* 进度条 */}
      <div style={{
        background: '#d4d0c8', borderBottom: '1px solid #808080',
        padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 10,
        flexShrink: 0, fontFamily: 'Tahoma, Microsoft YaHei, sans-serif', fontSize: 11,
      }}>
        <span style={{ color: theme.color, fontWeight: 'bold', flexShrink: 0 }}>进度</span>
        <div style={{
          flex: 1, height: 12, background: '#fff',
          border: '1px solid', borderColor: '#808080 #fff #fff #808080',
          position: 'relative', overflow: 'hidden',
        }}>
          <div style={{
            height: '100%', width: `${pct}%`,
            background: pct >= 80 ? '#555555' : theme.color,
            transition: 'width 0.6s ease',
          }} />
        </div>
        <span style={{ flexShrink: 0, color: '#555' }}>{pct}%</span>
      </div>

      {/* 管理模式提示栏 */}
      {isUserMode && manageMode && (
        <div style={{
          background: '#f0f0f0', borderBottom: '1px solid #cccccc',
          padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 10,
          flexShrink: 0, fontFamily: 'Tahoma, sans-serif', fontSize: 11, flexWrap: 'wrap',
        }}>
          <span style={{ fontWeight: 'bold', color: '#555555' }}>⚙ 管理模式</span>
          <span style={{ color: '#666666' }}>
            {selectedForDep
              ? `已选中源节点，再点击目标节点设置依赖关系`
              : '点击两个节点设置前置依赖；右键节点或使用下方列表删题/改标签'}
          </span>
          {manageMsg && (
            <span style={{
              marginLeft: 'auto', fontSize: 11, padding: '2px 8px',
              background: manageMsg.type === 'success' ? '#e8e8e8' : manageMsg.type === 'info' ? '#f0f0f0' : '#f5f5f5',
              color: manageMsg.type === 'success' ? '#333333' : manageMsg.type === 'info' ? '#555555' : '#666666',
              border: `1px solid ${manageMsg.type === 'success' ? '#cccccc' : manageMsg.type === 'info' ? '#dddddd' : '#dddddd'}`,
              borderRadius: 2,
            }}>{manageMsg.text}</span>
          )}
        </div>
      )}

      {/* ReactFlow */}
      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
          <div className="loading-window">
            <div className="loading-title-bar">加载中</div>
            <div className="loading-content">
              <div className="hourglass">⌛</div>
              <p style={{ fontSize: 12, marginTop: 8 }}>正在加载关卡...</p>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#fff', border: '2px solid', borderColor: '#808080 #fff #fff #808080', margin: '2px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <ReactFlow
              nodes={nodes.map(n => ({
                ...n,
                style: manageMode && selectedForDep === n.id
                  ? { outline: '3px solid #ff9800', outlineOffset: 2 }
                  : {},
              }))}
              edges={edges}
              onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
              nodeTypes={nodeTypes} onNodeClick={onNodeClick}
              fitView minZoom={0.3} maxZoom={1.5}
              defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
            >
              <Background color="#c0c0c0" gap={16} size={1} style={{ opacity: 0.3 }} />
              <Controls />
            </ReactFlow>
          </div>

          {/* 管理面板（管理模式下展开） */}
          {isUserMode && manageMode && rawProblems.length > 0 && (
            <div style={{
              borderTop: '2px solid #808080',
              background: '#f5f5f5',
              maxHeight: 220,
              overflowY: 'auto',
              fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
              fontSize: 11,
            }}>
              <div style={{ padding: '6px 12px', background: '#e0e0e0', borderBottom: '1px solid #ccc', fontWeight: 'bold', color: '#333', fontSize: 11 }}>
                题目列表 — 点击「编辑」修改标签/标题，点击依赖右侧 ✕ 取消依赖
              </div>
              {rawProblems.map(prob => {
                const myDeps = rawDeps.filter(d => d.target === prob.id);
                return (
                  <div key={prob.id} style={{
                    display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 12px',
                    borderBottom: '1px solid #e8e8e8',
                    background: '#fff',
                  }}>
                    {/* 难度色点 */}
                    <div style={{
                      width: 8, height: 8, borderRadius: '50%', flexShrink: 0, marginTop: 4,
                      background: prob.difficulty === 'Easy' ? '#888888' : prob.difficulty === 'Medium' ? '#666666' : '#444444',
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 'bold', color: '#222', fontSize: 12, lineHeight: 1.3, wordBreak: 'break-all' }}>
                        {prob.title}
                      </div>
                      {prob.tags && (
                        <div style={{ color: '#888', fontSize: 10, marginTop: 2 }}>
                          {prob.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => (
                            <span key={t} style={{ background: '#f0f0f0', color: '#555555', padding: '1px 5px', borderRadius: 2, marginRight: 4, fontSize: 10 }}>{t}</span>
                          ))}
                        </div>
                      )}
                      {myDeps.length > 0 && (
                        <div style={{ color: '#666', fontSize: 10, marginTop: 3, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                          <span>前置：</span>
                          {myDeps.map(dep => {
                            const prereqProb = rawProblems.find(p => p.id === dep.source);
                            return prereqProb ? (
                              <span key={dep.source} style={{
                                background: '#f0f0f0', color: '#666666', padding: '1px 5px', borderRadius: 2,
                                display: 'flex', alignItems: 'center', gap: 3,
                              }}>
                                {prereqProb.title}
                                <span
                                  onClick={() => handleRemoveDep(prob.id, dep.source)}
                                  style={{ cursor: 'pointer', color: '#c00', fontWeight: 'bold', fontSize: 10, lineHeight: 1 }}
                                  title="取消此前置依赖"
                                >✕</span>
                              </span>
                            ) : null;
                          })}
                        </div>
                      )}
                    </div>
                    {/* 操作按钮 */}
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                      <button
                        onClick={() => handleOpenEdit(prob)}
                        style={{ height: 22, padding: '0 8px', fontSize: 10, cursor: 'pointer', background: 'linear-gradient(180deg, #f0f0f0 0%, #d4d0c8 100%)', border: '1px solid #808080', color: '#333333', fontFamily: 'Tahoma, sans-serif' }}
                      >编辑</button>
                      <button
                        onClick={() => handleDeleteProblem(prob.id, prob.title)}
                        disabled={manageSaving}
                        style={{ height: 22, padding: '0 8px', fontSize: 10, cursor: manageSaving ? 'not-allowed' : 'pointer', background: 'linear-gradient(180deg, #e8e8e8 0%, #cccccc 100%)', border: '1px solid #aaaaaa', color: '#555555', fontFamily: 'Tahoma, sans-serif' }}
                      >删除</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 状态栏 */}
      <div className="status-bar">
        <div className="status-section"><span>{tag === 'all' ? '全部题目' : `${tag} 关卡`}</span></div>
        <div className="status-section"><span>题目: {progress.total}</span></div>
        <div className="status-section"><span>已解决: {progress.solved}</span></div>
        <div className="status-section"><span>{new Date().toLocaleTimeString('zh-CN')}</span></div>
      </div>

      {/* 图例 */}
      <div className="legend-panel">
        <div className="legend-title-bar">图例</div>
        <div className="legend-content">
          <div className="legend-item"><div className="legend-color unlocked"></div><span>可挑战</span></div>
          <div className="legend-item"><div className="legend-color locked"></div><span>已锁定</span></div>
          <div className="legend-item"><div className="legend-color solved"></div><span>已完成</span></div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// 官方路线大厅（原 StageLobby，按 tag 展示）
// ─────────────────────────────────────────────────────────────
function PresetLobby({ onSelectStage }) {
  const [tagStats, setTagStats] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTagStats = async () => {
      try {
        const tagsRes = await fetch(`${API_BASE}/api/tags`);
        const tags = await tagsRes.json();

        const statsArr = await Promise.all(
          tags.map(async (tag) => {
            try {
              const res = await fetch(`${API_BASE}/api/problems/map/by-tag?tag=${encodeURIComponent(tag)}`);
              const data = await res.json();
              // 只统计预设题目
              const nodes = (data.nodes || []).filter(n => n.source !== 'user');
              const solved = nodes.filter(n => n.status === 'solved').length;
              const unlocked = nodes.filter(n => n.status === 'unlocked').length;
              const total = nodes.length;
              return { tag, total, solved, unlocked };
            } catch {
              return { tag, total: 0, solved: 0, unlocked: 0 };
            }
          })
        );

        statsArr.sort((a, b) => b.total - a.total);
        setTagStats(statsArr);
      } catch (err) {
        console.error('Failed to fetch tag stats:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTagStats();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: '#ece9d8' }}>
        <div className="loading-window">
          <div className="loading-title-bar">系统消息</div>
          <div className="loading-content">
            <div className="hourglass">⌛</div>
            <p style={{ fontSize: 12, marginTop: 8 }}>正在加载关卡列表...</p>
          </div>
        </div>
      </div>
    );
  }

  const totalSolved = tagStats.reduce((sum, s) => sum + s.solved, 0);
  const totalProblems = tagStats.reduce((sum, s) => sum + s.total, 0);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#ece9d8', fontFamily: 'Tahoma, Microsoft YaHei, sans-serif' }}>
      {/* 顶部说明 */}
      <div style={{ padding: '10px 20px 0', flexShrink: 0 }}>
        <div style={{
          background: '#f5f5f5', border: '1px solid #ccc',
          borderRadius: 2, padding: '8px 12px', fontSize: 11, color: '#333', lineHeight: 1.6,
        }}>
          <strong>官方学习路线</strong>：按算法主题精心编排，先完成前置题目才能解锁后续题目。适合系统化学习。
        </div>
      </div>

      {/* 关卡卡片网格 */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '12px 20px 16px',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
        gap: 14,
        alignContent: 'start',
      }}>
        {/* 全部题目入口 */}
        <StageCard
          tag="全部题目"
          theme={{ color: '#1a1a1a', bg: '#e8e8e8', border: '#888', desc: '查看所有题目的完整拓扑图' }}
          total={totalProblems}
          solved={totalSolved}
          unlocked={tagStats.reduce((sum, s) => sum + s.unlocked, 0)}
          onClick={() => onSelectStage('all', { color: '#444444', bg: '', border: '#999', desc: '' }, false)}
          isFeatured
        />

        {tagStats
          .filter(({ total }) => total >= MIN_PROBLEMS)
          .map(({ tag, total, solved, unlocked }) => {
            const theme = TAG_THEMES[tag] || DEFAULT_THEME;
            return (
              <StageCard
                key={tag}
                tag={tag}
                theme={theme}
                total={total}
                solved={solved}
                unlocked={unlocked}
                onClick={() => onSelectStage(tag, theme, false)}
              />
            );
          })}
      </div>

      {/* 状态栏 */}
      <div className="status-bar">
        <div className="status-section"><span>官方路线</span></div>
        <div className="status-section"><span>共 {tagStats.filter(s => s.total >= MIN_PROBLEMS).length} 个关卡</span></div>
        <div className="status-section"><span>已完成: {totalSolved} 题</span></div>
        <div className="status-section"><span>{new Date().toLocaleTimeString('zh-CN')}</span></div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// 我的刷题大厅（用户自定义，source='user'）
// ─────────────────────────────────────────────────────────────
function UserLobby({ onSelectStage }) {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchUserProblems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/problems/user-list`);
      const data = await res.json();
      setProblems(Array.isArray(data) ? data : []);
    } catch {
      setProblems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUserProblems(); }, [fetchUserProblems]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: '#ece9d8' }}>
        <div className="loading-window">
          <div className="loading-title-bar">系统消息</div>
          <div className="loading-content">
            <div className="hourglass">⌛</div>
            <p style={{ fontSize: 12, marginTop: 8 }}>加载我的题目...</p>
          </div>
        </div>
      </div>
    );
  }

  const solved = problems.filter(p => p.status === 'solved').length;
  const total = problems.length;

  // 按标签分组
  const tagGroups = {};
  const noTagList = [];
  problems.forEach(p => {
    const tags = (p.tags || '').split(',').map(t => t.trim()).filter(Boolean);
    if (tags.length === 0) {
      noTagList.push(p);
    } else {
      tags.forEach(t => {
        if (!tagGroups[t]) tagGroups[t] = [];
        tagGroups[t].push(p);
      });
    }
  });

  // 空状态
  if (total === 0) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#ece9d8', fontFamily: 'Tahoma, Microsoft YaHei, sans-serif' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{
            textAlign: 'center', padding: 40,
            background: '#fff', border: '2px solid', borderColor: '#808080 #fff #fff #808080',
            maxWidth: 400,
          }}>
            <div style={{ fontSize: 36, marginBottom: 16 }}>📥</div>
            <div style={{ fontSize: 14, fontWeight: 'bold', color: '#333', marginBottom: 10 }}>还没有自定义题目</div>
            <div style={{ fontSize: 12, color: '#666', lineHeight: 1.8 }}>
              前往「数据中心」批量导入 LeetCode 题目，<br />
              导入的题目将出现在这里，可自由管理。
            </div>
            <div style={{ marginTop: 20, fontSize: 11, color: '#888' }}>
              提示：导入题目后，可在地图中设置前置依赖关系，打造你的专属学习路线
            </div>
          </div>
        </div>
        <div className="status-bar">
          <div className="status-section"><span>我的刷题</span></div>
          <div className="status-section"><span>暂无题目</span></div>
          <div className="status-section"><span>{new Date().toLocaleTimeString('zh-CN')}</span></div>
        </div>
      </div>
    );
  }

  const theme = { color: '#555555', bg: '#f5f5f5', border: '#cccccc', desc: '我的自定义题目' };

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#ece9d8', fontFamily: 'Tahoma, Microsoft YaHei, sans-serif' }}>
      {/* 说明 + 进入全部按钮 */}
      <div style={{ padding: '10px 20px 0', flexShrink: 0, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div style={{
          flex: 1,
          background: '#f5f5f5', border: '1px solid #cccccc',
          borderRadius: 2, padding: '8px 12px', fontSize: 11, color: '#555555', lineHeight: 1.6,
        }}>
          <strong>我的刷题</strong>：从 LeetCode 导入的题目，完全由你自由安排。可设置前置依赖、修改标签、删题。<br />
          进入地图后开启「⚙ 管理」模式，可点击节点设置/取消依赖。
        </div>
        {/* 进入全部 */}
        <button
          onClick={() => onSelectStage('__user_all__', theme, true)}
          style={{
            height: 54, padding: '0 16px', fontSize: 12, cursor: 'pointer', flexShrink: 0,
            background: 'linear-gradient(180deg, #555555 0%, #333333 100%)',
            border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
            color: '#fff', fontWeight: 'bold', fontFamily: 'Tahoma, sans-serif',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
          }}
        >
          <span style={{ fontSize: 16 }}>🗺</span>
          <span>查看全图</span>
        </button>
      </div>

      {/* 题目列表（按标签分组） */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 20px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* 按标签分组的卡片 */}
        {Object.entries(tagGroups)
          .sort((a, b) => b[1].length - a[1].length)
          .map(([tag, probs]) => {
            const tagTheme = TAG_THEMES[tag] || DEFAULT_THEME;
            const tagSolved = probs.filter(p => p.status === 'solved').length;
            return (
              <UserTagSection
                key={tag}
                tag={tag}
                theme={tagTheme}
                problems={probs}
                solved={tagSolved}
                onEnter={() => onSelectStage(tag, tagTheme, true)}
              />
            );
          })}

        {/* 未分类题目 */}
        {noTagList.length > 0 && (
          <UserTagSection
            tag="未分类"
            theme={{ color: '#546e7a', bg: '#f5f5f5', border: '#b0bec5', desc: '暂未设置标签的题目' }}
            problems={noTagList}
            solved={noTagList.filter(p => p.status === 'solved').length}
            onEnter={() => onSelectStage('__user_all__', theme, true)}
          />
        )}
      </div>

      {/* 状态栏 */}
      <div className="status-bar">
        <div className="status-section"><span>我的刷题</span></div>
        <div className="status-section"><span>共 {total} 题</span></div>
        <div className="status-section"><span>已完成: {solved} 题</span></div>
        <div className="status-section"><span>{new Date().toLocaleTimeString('zh-CN')}</span></div>
      </div>
    </div>
  );
}

// 用户自定义：单个标签分组展示卡片
function UserTagSection({ tag, theme, problems, solved, onEnter }) {
  const [collapsed, setCollapsed] = useState(false);
  const total = problems.length;
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

  const difficultyCount = {
    Easy: problems.filter(p => p.difficulty === 'Easy').length,
    Medium: problems.filter(p => p.difficulty === 'Medium').length,
    Hard: problems.filter(p => p.difficulty === 'Hard').length,
  };

  return (
    <div style={{ background: '#fff', border: '2px solid', borderColor: '#808080 #fff #fff #808080' }}>
      {/* 分组头部 */}
      <div
        onClick={() => setCollapsed(v => !v)}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 12px', cursor: 'pointer',
          background: collapsed ? '#f5f5f5' : theme.bg,
          borderBottom: collapsed ? 'none' : `1px solid ${theme.border}`,
          userSelect: 'none',
        }}
      >
        <span style={{ fontSize: 11, color: '#888', flexShrink: 0 }}>{collapsed ? '▶' : '▼'}</span>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 'bold', color: theme.color }}>{tag}</span>
            <span style={{ fontSize: 10, color: '#888' }}>{theme.desc}</span>
          </div>
          {/* 进度条 */}
          <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, height: 6, background: 'rgba(0,0,0,0.1)', overflow: 'hidden', borderRadius: 1 }}>
              <div style={{ height: '100%', width: `${pct}%`, background: pct >= 100 ? '#555555' : theme.color, transition: 'width 0.4s' }} />
            </div>
            <span style={{ fontSize: 10, color: '#666', flexShrink: 0 }}>{solved}/{total}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          {difficultyCount.Easy > 0 && <span style={{ fontSize: 10, color: '#666666', background: '#f5f5f5', padding: '1px 5px', border: '1px solid #cccccc' }}>易 {difficultyCount.Easy}</span>}
          {difficultyCount.Medium > 0 && <span style={{ fontSize: 10, color: '#555555', background: '#f0f0f0', padding: '1px 5px', border: '1px solid #bbbbbb' }}>中 {difficultyCount.Medium}</span>}
          {difficultyCount.Hard > 0 && <span style={{ fontSize: 10, color: '#444444', background: '#e8e8e8', padding: '1px 5px', border: '1px solid #aaaaaa' }}>难 {difficultyCount.Hard}</span>}
        </div>
        <button
          onClick={e => { e.stopPropagation(); onEnter(); }}
          style={{
            height: 24, padding: '0 10px', fontSize: 11, cursor: 'pointer',
            background: `linear-gradient(180deg, ${theme.color}dd 0%, ${theme.color} 100%)`,
            border: '1px solid', borderColor: '#fff #808080 #808080 #fff',
            color: '#fff', fontFamily: 'Tahoma, sans-serif',
            flexShrink: 0,
          }}
        >进入地图</button>
      </div>

      {/* 展开后的题目列表 */}
      {!collapsed && (
        <div style={{ padding: '6px 0' }}>
          {problems.map(p => (
            <div key={p.id} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '5px 14px',
              background: p.status === 'solved' ? '#f0fff0' : '#fff',
              borderBottom: '1px solid #f5f5f5',
            }}>
              <span style={{ fontSize: 10, flexShrink: 0, width: 20, textAlign: 'center' }}>
                {p.status === 'solved' ? '✓' : p.status === 'unlocked' ? '○' : '🔒'}
              </span>
              <span style={{
                flex: 1, fontSize: 11, color: '#222',
                textDecoration: p.status === 'solved' ? 'line-through' : 'none',
                opacity: p.status === 'solved' ? 0.7 : 1,
              }}>{p.title}</span>
              <span style={{
                fontSize: 10, padding: '1px 5px', flexShrink: 0,
                color: p.difficulty === 'Easy' ? '#888888' : p.difficulty === 'Medium' ? '#666666' : '#444444',
                background: p.difficulty === 'Easy' ? '#f5f5f5' : p.difficulty === 'Medium' ? '#f0f0f0' : '#e8e8e8',
              }}>
                {p.difficulty === 'Easy' ? '简单' : p.difficulty === 'Medium' ? '中等' : p.difficulty === 'Hard' ? '困难' : '-'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// 单个关卡卡片组件（官方路线大厅使用）
// ─────────────────────────────────────────────────────────────
function StageCard({ tag, theme, total, solved, unlocked, onClick, isFeatured }) {
  const [hovered, setHovered] = useState(false);
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

  const isCompleted = pct === 100 && total > 0;
  const isStarted = solved > 0;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? theme.bg : '#fff',
        border: `2px solid ${hovered ? theme.color : theme.border}`,
        borderRadius: 0,
        cursor: 'pointer',
        transition: 'background 0.1s, border-color 0.1s',
        boxShadow: hovered ? `2px 2px 0 ${theme.border}` : `1px 1px 0 #ccc`,
        position: 'relative',
        overflow: 'hidden',
        minHeight: isFeatured ? 130 : 110,
      }}
    >
      {/* 顶部色条 */}
      <div style={{ height: 6, background: theme.color, opacity: isCompleted ? 1 : 0.7 }} />

      {/* 完成徽章 */}
      {isCompleted && (
        <div style={{
          position: 'absolute', top: 10, right: 8,
          background: '#555555', color: '#fff',
          fontSize: 9, padding: '2px 5px', fontWeight: 'bold',
          border: '1px solid #333333', letterSpacing: 0.5,
        }}>✓ CLEAR</div>
      )}

      <div style={{ padding: '10px 12px 12px' }}>
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: isFeatured ? 14 : 13, fontWeight: 'bold', color: theme.color, lineHeight: 1.2 }}>
            {tag}
          </div>
          {!isFeatured && (
            <div style={{ fontSize: 10, color: '#888', marginTop: 3 }}>{theme.desc}</div>
          )}
        </div>

        <div style={{ height: 8, background: 'rgba(0,0,0,0.1)', border: '1px solid rgba(0,0,0,0.15)', overflow: 'hidden', marginBottom: 6 }}>
          <div style={{ height: '100%', width: `${pct}%`, background: isCompleted ? '#555555' : theme.color, transition: 'width 0.5s ease', opacity: 0.85 }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#444' }}>
          <span>
            {isStarted
              ? <span style={{ color: theme.color, fontWeight: 'bold' }}>{solved}/{total}</span>
              : <span>{total} 道题</span>}
            {isStarted && <span style={{ color: '#888' }}> 已完成</span>}
          </span>
          <span style={{ color: unlocked > 0 ? '#555555' : '#888', fontWeight: unlocked > 0 ? 'bold' : 'normal' }}>
            {unlocked > 0 ? `${unlocked} 道可挑战` : isCompleted ? '全部完成' : '暂未解锁'}
          </span>
        </div>
      </div>

      {hovered && (
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: theme.color }} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// XP 风格关卡解锁过渡动画
// ─────────────────────────────────────────────────────────────
function StageUnlockOverlay({ theme, tag, onDone }) {
  const [phase, setPhase] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame;
    let start = null;
    const DURATION = 900;

    const animate = (ts) => {
      if (!start) start = ts;
      const elapsed = ts - start;
      const p = Math.min(elapsed / DURATION, 1);
      const eased = p < 0.5 ? 2 * p * p : -1 + (4 - 2 * p) * p;
      setProgress(Math.round(eased * 100));
      if (p < 1) {
        frame = requestAnimationFrame(animate);
      } else {
        setPhase(1);
        setTimeout(() => { setPhase(2); setTimeout(onDone, 200); }, 200);
      }
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 100,
      background: phase === 1 ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.72)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 18,
      transition: 'background 0.15s',
      fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    }}>
      <div style={{ textAlign: 'center', color: '#fff' }}>
        <div style={{ fontSize: 18, fontWeight: 'bold', letterSpacing: 2, textShadow: '0 0 8px rgba(255,255,255,0.5)' }}>
          {tag === 'all' || tag === '__user_all__' ? '全部题目' : tag}
        </div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 4 }}>
          LOADING STAGE...
        </div>
      </div>

      <div style={{
        width: 280, border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
        background: '#333333', height: 22, position: 'relative', overflow: 'hidden',
      }}>
        <div style={{
          height: '100%', width: `${progress}%`,
          background: `linear-gradient(180deg, ${theme.color}cc 0%, ${theme.color} 50%, ${theme.color}cc 100%)`,
          boxShadow: `0 0 8px ${theme.color}`, transition: 'none',
        }} />
        <div style={{
          position: 'absolute', top: 0, left: `${progress - 8}%`, width: 16, height: '100%',
          background: 'rgba(255,255,255,0.35)', filter: 'blur(3px)', pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontSize: 11, fontWeight: 'bold', letterSpacing: 1,
          textShadow: '1px 1px 0 #000',
        }}>
          {progress}%
        </div>
      </div>

      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', letterSpacing: 1 }}>
        {progress < 40 ? '正在准备关卡数据...' : progress < 80 ? '正在解锁题目节点...' : '即将进入关卡 ▶'}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MapContent：对外导出，嵌入 MainLayout
// ─────────────────────────────────────────────────────────────
export function MapContent() {
  // 当前激活的顶部 Tab: 'preset' | 'user'
  const [activeTab, setActiveTab] = useState('preset');
  const [selectedStage, setSelectedStage] = useState(null);
  const [selectedTheme, setSelectedTheme] = useState(null);
  const [isUserStage, setIsUserStage] = useState(false);
  const [unlocking, setUnlocking] = useState(null);

  const handleSelectStage = (tag, theme, userMode = false) => {
    setUnlocking({ tag, theme, userMode });
  };

  const handleUnlockDone = () => {
    if (unlocking) {
      setSelectedStage(unlocking.tag);
      setSelectedTheme(unlocking.theme);
      setIsUserStage(unlocking.userMode);
      setUnlocking(null);
    }
  };

  const handleBack = () => {
    setSelectedStage(null);
    setSelectedTheme(null);
    setIsUserStage(false);
  };

  // Tab 样式
  const tabStyle = (active) => ({
    height: 28, padding: '0 20px', cursor: 'pointer',
    background: active ? '#ece9d8' : '#d4d0c8',
    border: '1px solid #808080',
    borderBottom: active ? '1px solid #ece9d8' : '1px solid #808080',
    fontSize: 12, fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    color: active ? '#111' : '#333',
    fontWeight: active ? 'bold' : 'normal',
    marginRight: 2,
    position: 'relative',
    top: 1,
    outline: 'none',
  });

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', background: '#ece9d8' }}>
      {/* 解锁过渡动画 */}
      {unlocking && (
        <StageUnlockOverlay
          theme={unlocking.theme}
          tag={unlocking.tag}
          onDone={handleUnlockDone}
        />
      )}

      {selectedStage !== null ? (
        /* 进入关卡地图（隐藏 Tab） */
        <StageMap
          tag={selectedStage}
          theme={selectedTheme}
          onBack={handleBack}
          isUserMode={isUserStage}
        />
      ) : (
        /* 大厅（含 Tab 切换） */
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          {/* Tab 栏 */}
          <div style={{
            display: 'flex', alignItems: 'flex-end',
            padding: '8px 16px 0',
            borderBottom: '1px solid #808080',
            background: '#d4d0c8',
            flexShrink: 0,
          }}>
            <button style={tabStyle(activeTab === 'preset')} onClick={() => setActiveTab('preset')}>
              官方路线
            </button>
            <button style={tabStyle(activeTab === 'user')} onClick={() => setActiveTab('user')}>
              我的刷题
            </button>
          </div>

          {/* Tab 内容 */}
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
            {activeTab === 'preset'
              ? <PresetLobby onSelectStage={handleSelectStage} />
              : <UserLobby onSelectStage={handleSelectStage} />
            }
          </div>
        </div>
      )}
    </div>
  );
}

// MapContent 是对外唯一导出，嵌入 MainLayout 使用
export default MapContent;
