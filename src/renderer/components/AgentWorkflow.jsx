import React, { useMemo, useState } from 'react';
import styles from './AgentWorkflow.module.css';

// ──────────────────────────────────────────────────────────────
// LangGraph 节点定义（与 ai_server.py 图结构一致）
// 布局：垂直链路 + 分支（左侧 no-tool 旁路）
// ──────────────────────────────────────────────────────────────
const NODES = [
  { id: 'start',          label: '__start__',       icon: '🚀', color: '#444444', x: 180, y: 20,  w: 160, h: 40, desc: '接收代码/消息' },
  { id: 'tool_selector',  label: 'ToolSelector',    icon: '🔧', color: '#444444', x: 180, y: 100, w: 160, h: 44, desc: '决策：选择工具' },
  { id: 'tool_executor',  label: 'ToolExecutor',    icon: '⚙️', color: '#555555', x: 180, y: 190, w: 160, h: 52, desc: 'RAG/复杂度/边界/错误记忆' },
  { id: 'debugger',       label: 'Debugger',        icon: '🤖', color: '#555555', x: 180, y: 290, w: 160, h: 44, desc: '生成分析/辅导回复' },
  { id: 'quality_checker',label: 'QualityChecker',  icon: '✅', color: '#666666', x: 180, y: 380, w: 160, h: 44, desc: '评估质量（0-10分）' },
  { id: 'end',            label: '__end__',         icon: '🏁', color: '#444444', x: 180, y: 470, w: 160, h: 40, desc: '输出结果' },
];

// 边定义
const EDGES = [
  { id: 'e1', from: 'start',           to: 'tool_selector',  label: '',                dash: false },
  { id: 'e2', from: 'tool_selector',   to: 'tool_executor',  label: '有工具',           dash: false },
  { id: 'e3', from: 'tool_executor',   to: 'debugger',       label: '',                dash: false },
  { id: 'e4', from: 'tool_selector',   to: 'debugger',       label: '无工具',           dash: true,  offsetX: -70 },
  { id: 'e5', from: 'debugger',        to: 'quality_checker',label: '',                dash: false },
  { id: 'e6', from: 'quality_checker', to: 'end',            label: '质量 ≥7',          dash: false },
  { id: 'e7', from: 'quality_checker', to: 'debugger',       label: '精炼 (质量 <7)',   dash: true,  color: '#888888', offsetX: 80 },
];

// Review Agent 名 → LangGraph 节点 id 映射
const STEP_TO_NODE = {
  'Code Analyzer': 'tool_selector',
  'Error Detector': 'tool_executor',
  'Improvement Advisor': 'debugger',
  'Report Generator': 'quality_checker',
};

const STATUS_COLOR = {
  running:  '#444444',
  complete: '#555555',
  error:    '#666666',
  pending:  '#d0d0d0',
};

const SVG_W = 400, SVG_H = 560;
const PAD_X = 30;

function getNodeCenter(node) {
  return { cx: node.x + node.w / 2, cy: node.y + node.h / 2 };
}

// 计算边的起终点
function edgePoints(edge) {
  const fromNode = NODES.find(n => n.id === edge.from);
  const toNode   = NODES.find(n => n.id === edge.to);
  if (!fromNode || !toNode) return null;

  const fromC = getNodeCenter(fromNode);
  const toC   = getNodeCenter(toNode);
  const offsetX = edge.offsetX || 0;

  if (offsetX !== 0) {
    // 旁路边：折线
    const midX = fromC.cx + offsetX;
    const x1 = fromC.cx + (offsetX > 0 ? fromNode.w / 2 : -fromNode.w / 2);
    const y1 = fromC.cy;
    const x2 = toC.cx + (offsetX > 0 ? toNode.w / 2 : -toNode.w / 2);
    const y2 = toC.cy;
    return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
  }

  // 直连：从底部出发到顶部
  const x1 = fromC.cx;
  const y1 = fromNode.y + fromNode.h;
  const x2 = toC.cx;
  const y2 = toNode.y;
  return `M ${x1} ${y1} L ${x2} ${y2}`;
}

// ──────────────────────────────────────────────────────────────
// 主组件
// ──────────────────────────────────────────────────────────────
function AgentWorkflow({ steps = [], isGenerating = false }) {
  const [hoveredNode, setHoveredNode] = useState(null);

  // 为每个节点计算状态
  const nodeStatus = useMemo(() => {
    const map = {};
    NODES.forEach(n => { map[n.id] = { status: 'pending', thought: '', progress: 0 }; });

    // __start__：只要有任何步骤或正在生成就标记为 complete
    if (steps.length > 0 || isGenerating) {
      map['start'] = { status: 'complete', thought: '', progress: 100 };
    }

    steps.forEach(s => {
      const nodeId = STEP_TO_NODE[s.name];
      if (nodeId) {
        map[nodeId] = {
          status: s.status || 'pending',
          thought: s.thought || '',
          progress: s.progress || 0,
        };
      }
    });

    // __end__：所有步骤都 complete 且不在生成中
    const allDone = steps.length > 0 && steps.every(s => s.status === 'complete') && !isGenerating;
    if (allDone) map['end'] = { status: 'complete', thought: '', progress: 100 };

    return map;
  }, [steps, isGenerating]);

  // 当前运行中的节点名
  const activeStep = steps.find(s => s.status === 'running');

  // 判断边是否激活（源节点完成 → 目标节点激活）
  const edgeActive = (edge) => {
    const srcStatus = nodeStatus[edge.from]?.status;
    const dstStatus = nodeStatus[edge.to]?.status;
    return srcStatus === 'complete' && (dstStatus === 'running' || dstStatus === 'complete');
  };

  return (
    <div className={styles.workflowContainer} style={{ padding: 0, minHeight: 540, overflow: 'hidden' }}>
      {/* 标题栏 */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '7px 12px',
        background: '#d4d0c8',
        borderBottom: '1px solid #808080',
        flexShrink: 0,
        fontFamily: 'Tahoma, sans-serif',
      }}>
        <span style={{ fontSize: 12, fontWeight: 'bold', color: '#000000' }}>
          🧠 LangGraph 状态机可视化
        </span>
        {isGenerating && <div className={styles.spinner} />}
        {activeStep && (
          <span style={{
            fontSize: 9, padding: '1px 6px',
            background: '#444444', color: '#fff', borderRadius: 2,
          }}>▶ {activeStep.name}</span>
        )}
        {!isGenerating && steps.some(s => s.status === 'complete') && (
          <span style={{ fontSize: 9, color: '#555555', marginLeft: 'auto' }}>✅ 流程完成</span>
        )}
      </div>

      {/* SVG 有向图 */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <svg
          width="100%"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          style={{ background: '#fafaf8', flex: 1 }}
        >
          <defs>
            {/* 箭头标记 — 普通 */}
            <marker id="arrow-normal" markerWidth="6" markerHeight="6"
              refX="5" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 Z" fill="#b0b0b0" />
            </marker>
            {/* 箭头标记 — 激活 */}
            <marker id="arrow-active" markerWidth="6" markerHeight="6"
              refX="5" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 Z" fill="#444444" />
            </marker>
            {/* 箭头标记 — 警告（精炼回路） */}
            <marker id="arrow-warn" markerWidth="6" markerHeight="6"
              refX="5" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 Z" fill="#888888" />
            </marker>
            {/* glow filter for running nodes */}
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* ── 边 ── */}
          {EDGES.map(edge => {
            const d = edgePoints(edge);
            if (!d) return null;
            const active = edgeActive(edge);
            const isWarn = edge.color === '#888888';
            const strokeColor = active ? (isWarn ? '#888888' : '#444444') : '#c0c0c0';
            const markerId = active ? (isWarn ? 'arrow-warn' : 'arrow-active') : 'arrow-normal';

            // 中点用于标签
            const fromNode = NODES.find(n => n.id === edge.from);
            const toNode   = NODES.find(n => n.id === edge.to);
            const midY = fromNode && toNode ? (fromNode.y + fromNode.h + toNode.y) / 2 : 0;
            const midX = (fromNode ? getNodeCenter(fromNode).cx : 0) + (edge.offsetX || 0);

            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={active ? 2 : 1}
                  strokeDasharray={edge.dash ? '4,3' : 'none'}
                  markerEnd={`url(#${markerId})`}
                  style={active ? { transition: 'stroke 0.3s' } : {}}
                >
                  {active && !edge.dash && (
                    <animate
                      attributeName="strokeDashoffset"
                      from="20" to="0" dur="1s" repeatCount="indefinite"
                    />
                  )}
                </path>
                {edge.label && (
                  <text
                    x={midX}
                    y={midY}
                    textAnchor="middle"
                    fontSize="9"
                    fontFamily="Tahoma, sans-serif"
                    fill={active ? (isWarn ? '#888888' : '#444444') : '#888'}
                    style={{
                      background: '#fff',
                      padding: 2,
                    }}
                  >
                    <tspan
                      dx="0" dy="0"
                      style={{ filter: 'url(#none)' }}
                    >
                      {edge.label}
                    </tspan>
                  </text>
                )}
              </g>
            );
          })}

          {/* ── 节点 ── */}
          {NODES.map(node => {
            const ns = nodeStatus[node.id] || { status: 'pending', thought: '', progress: 0 };
            const isRunning = ns.status === 'running';
            const isDone    = ns.status === 'complete';
            const isError   = ns.status === 'error';
            const isHovered = hoveredNode === node.id;

            const borderColor = isRunning ? node.color
              : isDone ? '#555555'
              : isError ? '#666666'
              : '#a0a0a0';

            const fillColor = isRunning ? `${node.color}18`
              : isDone ? '#f0fff4'
              : isError ? '#fff5f5'
              : '#ffffff';

            return (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
                style={{ cursor: 'default' }}
                filter={isRunning ? 'url(#glow)' : 'none'}
              >
                {/* 节点矩形 */}
                <rect
                  x={node.x} y={node.y}
                  width={node.w} height={node.h}
                  fill={fillColor}
                  stroke={borderColor}
                  strokeWidth={isRunning ? 2 : 1}
                  rx={3}
                  style={{ transition: 'fill 0.3s, stroke 0.3s' }}
                />

                {/* 图标 */}
                <text x={node.x + 10} y={node.y + node.h / 2 + 5} fontSize="16">
                  {node.icon}
                </text>

                {/* 标签 */}
                <text
                  x={node.x + 34} y={node.y + node.h / 2 - 4}
                  fontSize="11" fontWeight="bold" fontFamily="Tahoma, sans-serif"
                  fill={isDone ? '#555555' : isRunning ? node.color : '#000'}
                >
                  {node.label}
                </text>

                {/* 描述 */}
                <text
                  x={node.x + 34} y={node.y + node.h / 2 + 9}
                  fontSize="8" fontFamily="Tahoma, sans-serif"
                  fill="#888"
                >
                  {node.desc}
                </text>

                {/* 状态角标 */}
                {isRunning && (
                  <circle
                    cx={node.x + node.w - 10} cy={node.y + 10}
                    r="5" fill={node.color} opacity="0.8"
                  >
                    <animate attributeName="opacity" values="0.3;1;0.3" dur="1s" repeatCount="indefinite" />
                  </circle>
                )}
                {isDone && (
                  <text x={node.x + node.w - 18} y={node.y + 16}
                    fontSize="12" fill="#555555">✓</text>
                )}

                {/* 进度条（运行/完成时） */}
                {(isRunning || isDone) && ns.progress > 0 && (
                  <>
                    <rect
                      x={node.x + 4} y={node.y + node.h - 6}
                      width={node.w - 8} height={3}
                      fill="#e0e0e0" rx={1}
                    />
                    <rect
                      x={node.x + 4} y={node.y + node.h - 6}
                      width={(node.w - 8) * ns.progress / 100} height={3}
                      fill={isDone ? '#555555' : node.color} rx={1}
                    >
                      {isRunning && (
                        <animate attributeName="width"
                          from="0" to={(node.w - 8) * ns.progress / 100}
                          dur="0.5s" fill="freeze" />
                      )}
                    </rect>
                  </>
                )}

                {/* Hover Tooltip：显示 thought */}
                {isHovered && ns.thought && (
                  <foreignObject
                    x={node.x + node.w + 8} y={node.y}
                    width={160} height={80}
                    style={{ overflow: 'visible' }}
                  >
                    <div
                      xmlns="http://www.w3.org/1999/xhtml"
                      style={{
                        background: '#f8f8f8',
                        border: '1px solid #dddddd',
                        padding: '5px 8px',
                        fontSize: 9,
                        fontFamily: 'Tahoma, sans-serif',
                        lineHeight: 1.5,
                        borderRadius: 2,
                        boxShadow: '1px 1px 4px rgba(0,0,0,0.2)',
                        wordBreak: 'break-word',
                        maxWidth: 160,
                      }}
                    >
                      💭 {ns.thought.slice(0, 100)}{ns.thought.length > 100 ? '…' : ''}
                    </div>
                  </foreignObject>
                )}
              </g>
            );
          })}
        </svg>

        {/* 右侧：步骤日志 */}
        <div style={{
          width: 180, flexShrink: 0,
          background: '#f8f8f8',
          borderLeft: '1px solid #d0d0d0',
          padding: '8px 6px',
          fontFamily: 'Tahoma, sans-serif',
          overflowY: 'auto',
        }}>
          <div style={{ fontSize: 10, fontWeight: 'bold', color: '#000000', marginBottom: 6 }}>📋 执行日志</div>
          {steps.length === 0 ? (
            <div style={{ fontSize: 9, color: '#aaa', textAlign: 'center', marginTop: 20 }}>
              等待 Agent 执行…
            </div>
          ) : (
            steps.map((step, i) => (
              <div key={i} style={{
                padding: '5px 6px',
                marginBottom: 4,
                background: step.status === 'running' ? '#f0f0f0' : step.status === 'complete' ? '#f8f8f8' : '#fff',
                border: '1px solid',
                borderColor: step.status === 'running' ? '#444444' : step.status === 'complete' ? '#cccccc' : '#e0e0e0',
                borderLeft: `3px solid ${STATUS_COLOR[step.status] || '#d0d0d0'}`,
                fontSize: 10,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                  <span>{step.status === 'running' ? '⏳' : step.status === 'complete' ? '✅' : '⏸'}</span>
                  <span style={{ fontWeight: 'bold', color: '#000000' }}>{step.name}</span>
                  {step.progress > 0 && (
                    <span style={{ fontSize: 9, color: '#888', marginLeft: 'auto' }}>{step.progress}%</span>
                  )}
                </div>
                {step.thought && (
                  <div style={{
                    fontSize: 9, color: '#666',
                    overflow: 'hidden', textOverflow: 'ellipsis',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    lineHeight: 1.4,
                  }}>
                    {step.thought}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default AgentWorkflow;
