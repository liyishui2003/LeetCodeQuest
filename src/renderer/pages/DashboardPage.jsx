import React, { useState, useEffect } from 'react';
import { getProblemsMap } from '../services/problemService';
import { getStats, getHeatmap, getAcCurve } from '../services/statsService';
import { getStreak } from '../services/userService';
import styles from './DashboardPage.module.css';

function DashboardPage() {
  const [stats, setStats] = useState({
    total: 0,
    solved: 0,
    unlocked: 0,
    locked: 0,
    easy: 0,
    medium: 0,
    hard: 0,
    submissions: 0,
    accepted: 0,
  });
  const [topicStats, setTopicStats] = useState({});
  const [heatmapData, setHeatmapData] = useState({});
  const [streakData, setStreakData] = useState({ streak: 0, langs: 0, noHintSolved: 0, fastAC: 0 });
  const [acCurve, setAcCurve] = useState([]);   // AC 曲线数据点 [{date, count}]
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const [mapRes, statsRes, heatmapRes, streakRes, acRes] = await Promise.all([
        getProblemsMap(),
        getStats(),
        getHeatmap(),
        getStreak(),
        getAcCurve(),
      ]);
      const mapData = await mapRes.json();
      const statsData = await statsRes.json();
      const heatmap = heatmapRes.ok ? await heatmapRes.json() : {};
      const streak = streakRes.ok ? await streakRes.json() : {};
      const acData = acRes.ok ? await acRes.json() : { points: [] };

      const nodes = mapData.nodes || [];
      const solved = nodes.filter(n => n.status === 'solved').length;
      const unlocked = nodes.filter(n => n.status === 'unlocked').length;
      const locked = nodes.filter(n => n.status === 'locked').length;
      const easy = nodes.filter(n => n.difficulty === '简单').length;
      const medium = nodes.filter(n => n.difficulty === '中等').length;
      const hard = nodes.filter(n => n.difficulty === '困难').length;

      setStats({
        total: nodes.length,
        solved,
        unlocked,
        locked,
        easy,
        medium,
        hard,
        submissions: statsData.totalSubmissions || 0,
        accepted: statsData.acceptedSubmissions || 0,
      });
      setTopicStats(statsData.topicStats || {});
      setHeatmapData(heatmap);
      setStreakData(streak);
      setAcCurve(acData.points || []);
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const solvedRate = stats.total > 0
    ? Math.round((stats.solved / stats.total) * 100)
    : 0;

  return (
    <div className={styles.dashboardContainer}>
      {/* 标题栏 */}
      <div className={styles.titleBar}>
        <span className={styles.titleText}>数据统计中心</span>
        <button className={styles.refreshBtn} onClick={fetchStats} title="刷新">刷新</button>
      </div>

      <div className={styles.content}>
        {loading ? (
          <div className={styles.loadingBox}>
            <div className={styles.hourglass}>⌛</div>
            <span>正在加载统计数据...</span>
          </div>
        ) : (
          <>
            {/* ── 第一行：核心数字卡片 ── */}
            <div className={styles.statsRow}>
              <StatCard label="已完成" value={stats.solved} color="#4a7a4a" sub={`/ ${stats.total} 题`} />
              <StatCard label="可挑战" value={stats.unlocked} color="#8a7030" sub="道题目" />
              <StatCard label="已锁定" value={stats.locked} color="#7a7a8a" sub="道题目" />
              <StatCard label="完成率" value={`${solvedRate}%`} color={solvedRate >= 60 ? '#4a7a4a' : '#8a7030'} sub="总完成度" />
            </div>

            {/* ── 第二行：刷题热力图 ── */}
            <div className={styles.panel} style={{ marginTop: 10 }}>
              <div className={styles.panelTitle}>刷题热力图（近90天）</div>
              <div className={styles.panelBody} style={{ padding: '8px 6px' }}>
                <SubmissionHeatmap data={heatmapData} />
              </div>
            </div>

            {/* ── 第三行：AC 题数累积曲线 ── */}
            <div className={styles.panel} style={{ marginTop: 10 }}>
              <div className={styles.panelTitle}>AC 题数成长曲线（累积）</div>
              <div className={styles.panelBody} style={{ padding: '8px 6px' }}>
                <AcLineChart points={acCurve} total={stats.solved} />
              </div>
            </div>

            {/* ── 第四行：成就徽章 ── */}
            <div className={styles.panel} style={{ marginTop: 10 }}>
              <div className={styles.panelTitle}>成就徽章</div>
              <div className={styles.panelBody}>
                <div className={styles.badgeRow}>
                  <Badge label="初出茅庐" unlocked={stats.solved >= 1} desc="完成第一题" />
                  <Badge label="势如破竹" unlocked={stats.solved >= 3} desc="完成3道题" />
                  <Badge label="所向无敌" unlocked={stats.solved >= 5} desc="完成全部题目" />
                  <Badge label="速攻达人" unlocked={streakData.fastAC > 0} desc="10分钟内AC中等题" />
                  <Badge label="语言大师" unlocked={streakData.langs >= 3} desc="用3种以上语言AC" />
                  <Badge label="零提示通关" unlocked={streakData.noHintSolved > 0} desc="不使用任何Hint AC" />
                  <Badge label={`${streakData.streak}天连击`} unlocked={streakData.streak >= 2} desc={`当前连击 ${streakData.streak} 天`} />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ── 子组件 ── */

function StatCard({ label, value, color, sub }) {
  return (
    <div style={{
      flex: 1,
      minWidth: 0,
      background: '#f8f6f0',
      border: '2px solid',
      borderColor: '#fff #808080 #808080 #fff',
      padding: '10px 8px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 4,
      fontFamily: 'Tahoma, sans-serif',
    }}>
      <span style={{ fontSize: 22, fontWeight: 'bold', color, fontFamily: 'Courier New, monospace' }}>{value}</span>
      <span style={{ fontSize: 11, color: '#666' }}>{sub}</span>
      <span style={{ fontSize: 10, fontWeight: 'bold', color: '#333333', borderTop: '1px solid #d4d0c8', paddingTop: 3, marginTop: 2, width: '100%', textAlign: 'center' }}>{label}</span>
    </div>
  );
}

function DiffBar({ label, count, total, color }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  // 填充色按实际百分比值驱动：越高越深
  const fillColor = pct >= 60 ? '#444444' : pct >= 30 ? '#666666' : '#888888';
  return (
    <div style={{ marginBottom: 10, fontFamily: 'Tahoma, sans-serif', fontSize: 11 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
        <span style={{ color: fillColor, fontWeight: 'bold' }}>{label}</span>
        <span style={{ color: '#666' }}>{count} 题 ({pct}%)</span>
      </div>
      <div style={{ height: 14, background: '#d4d0c8', border: '1px solid #808080', position: 'relative' }}>
        <div style={{
          height: '100%',
          width: `${pct}%`,
          background: fillColor,
          transition: 'width 0.6s ease',
        }} />
      </div>
    </div>
  );
}

function ProgressGauge({ value, solved, total }) {
  const circumference = 2 * Math.PI * 40;
  const offset = circumference - (value / 100) * circumference;
  const color = value >= 80 ? '#4a7a4a' : value >= 50 ? '#666666' : '#888888';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <svg width="100" height="100" viewBox="0 0 100 100">
        {/* 背景圆 */}
        <circle cx="50" cy="50" r="40" fill="none" stroke="#d4d0c8" strokeWidth="10" />
        {/* 进度圆 */}
        <circle
          cx="50" cy="50" r="40"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="butt"
          transform="rotate(-90 50 50)"
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
        {/* 中心文字 */}
        <text x="50" y="46" textAnchor="middle" fontSize="16" fontWeight="bold" fill={color} fontFamily="Courier New">{value}%</text>
        <text x="50" y="60" textAnchor="middle" fontSize="9" fill="#555" fontFamily="Tahoma">完成率</text>
      </svg>
      <div style={{ fontSize: 11, color: '#555', fontFamily: 'Tahoma', textAlign: 'center' }}>
        已完成 <strong style={{ color: '#444' }}>{solved}</strong> / <strong style={{ color: '#444' }}>{total}</strong> 道题目
      </div>
    </div>
  );
}

function TopicBar({ topic, pct, color, solved, total }) {
  return (
    <div style={{ fontFamily: 'Tahoma, sans-serif', fontSize: 11 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
        <span style={{ color: '#333333', fontWeight: 'bold' }}>{topic}</span>
        <span style={{ color: '#666' }}>
          {typeof solved === 'number' ? `${solved}/${total} ` : ''}{pct}%
        </span>
      </div>
      <div style={{ height: 10, background: '#d4d0c8', border: '1px solid #808080', marginBottom: 6 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, transition: 'width 0.6s ease' }} />
      </div>
    </div>
  );
}

function Badge({ label, unlocked, desc }) {
  return (
    <div title={desc} style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 4,
      padding: '8px 6px',
      background: unlocked ? '#f8f8f8' : '#f0f0f0',
      border: '2px solid',
      borderColor: unlocked ? '#888888 #555555 #555555 #888888' : '#fff #808080 #808080 #fff',
      opacity: unlocked ? 1 : 0.5,
      minWidth: 64,
      cursor: 'default',
      fontFamily: 'Tahoma, sans-serif',
    }}>
      <span style={{ fontSize: 10, fontWeight: 'bold', color: unlocked ? '#555555' : '#808080', textAlign: 'center' }}>{label}</span>
      {unlocked && <span style={{ fontSize: 9, color: '#666' }}>已解锁</span>}
    </div>
  );
}

// ── GitHub 风格刷题热力图（近 90 天）──
function SubmissionHeatmap({ data }) {
  const DAYS = 90;
  const today = new Date();
  const cells = [];

  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const count = data[key] || 0;
    let bg;
    if (count === 0) bg = '#e8e5dc';      // 暖白 — 融入背景
    else if (count === 1) bg = '#d4e8d4';  // 极浅绿
    else if (count <= 3) bg = '#a0c4a0';   // 浅哑光绿
    else if (count <= 5) bg = '#6a9e6a';   // 中哑光绿
    else bg = '#3a6e3a';                   // 深哑光绿

    cells.push({ key, count, bg });
  }

  // 按周分组（7行，每列是1周）
  const COLS = Math.ceil(DAYS / 7);
  const grid = Array.from({ length: COLS }, (_, c) =>
    cells.slice(c * 7, c * 7 + 7)
  );

  const monthLabels = [];
  let lastMonth = -1;
  grid.forEach((week, ci) => {
    if (week[0]) {
      const m = new Date(week[0].key).getMonth();
      if (m !== lastMonth) {
        monthLabels.push({ ci, label: new Date(week[0].key).toLocaleDateString('zh-CN', { month: 'short' }) });
        lastMonth = m;
      }
    }
  });

  const CELL = 11;
  const GAP = 2;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontFamily: 'Tahoma, sans-serif' }}>
      {/* 月份标签 */}
      <div style={{ display: 'flex', marginLeft: 22, position: 'relative', height: 14, fontSize: 9, color: '#555' }}>
        {monthLabels.map(({ ci, label }) => (
          <span key={ci} style={{ position: 'absolute', left: ci * (CELL + GAP) }}>{label}</span>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 2 }}>
        {/* 星期标签 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: GAP, marginTop: 0 }}>
          {['日', '一', '二', '三', '四', '五', '六'].map(d => (
            <div key={d} style={{ width: 18, height: CELL, fontSize: 9, color: '#888', textAlign: 'right', lineHeight: `${CELL}px` }}>{d}</div>
          ))}
        </div>

        {/* 格子 */}
        <div style={{ display: 'flex', gap: GAP }}>
          {grid.map((week, ci) => (
            <div key={ci} style={{ display: 'flex', flexDirection: 'column', gap: GAP }}>
              {Array.from({ length: 7 }, (_, ri) => {
                const cell = week[ri];
                if (!cell) return <div key={ri} style={{ width: CELL, height: CELL }} />;
                return (
                  <div
                    key={ri}
                    title={`${cell.key}: ${cell.count} 次提交`}
                    style={{
                      width: CELL,
                      height: CELL,
                      background: cell.bg,
                      border: '1px solid',
                      borderColor: '#808080 #fff #fff #808080',
                      cursor: 'default',
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* 图例 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 9, color: '#888', marginLeft: 22 }}>
        <span>少</span>
        {['#e8e5dc', '#d4e8d4', '#a0c4a0', '#6a9e6a', '#3a6e3a'].map(c => (
          <div key={c} style={{ width: 10, height: 10, background: c, border: '1px solid #808080' }} />
        ))}
        <span>多</span>
      </div>
    </div>
  );
}

// ── AC 题数累积折线图（纯 SVG，无依赖）──
function AcLineChart({ points = [], total = 0 }) {
  const W = 560, H = 110;
  const PAD = { top: 10, right: 16, bottom: 28, left: 36 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  if (points.length === 0) {
    // 无数据时展示占位
    return (
      <div style={{
        height: H, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        color: '#aaa', fontSize: 11, fontFamily: 'Tahoma, sans-serif', gap: 4,
      }}>
        <span>暂无 AC 记录，完成第一题后曲线将出现</span>
      </div>
    );
  }

  // 当前累积值（最后一个点）
  const maxCount = points[points.length - 1].count;
  const minDate = points[0].date;
  const maxDate = points[points.length - 1].date;

  // 日期转数值（天数偏移）
  const dateToNum = (d) => new Date(d).getTime();
  const minT = dateToNum(minDate);
  const maxT = dateToNum(maxDate);
  const rangeT = maxT === minT ? 1 : maxT - minT;

  const toX = (d) => PAD.left + ((dateToNum(d) - minT) / rangeT) * innerW;
  const toY = (c) => PAD.top + innerH - (c / (maxCount || 1)) * innerH;

  // 折线路径
  const linePath = points.map((p, i) => {
    const x = toX(p.date);
    const y = toY(p.count);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  // 面积填充路径（折线 + 底部闭合）
  const areaPath = linePath
    + ` L ${toX(maxDate).toFixed(1)} ${(PAD.top + innerH).toFixed(1)}`
    + ` L ${PAD.left.toFixed(1)} ${(PAD.top + innerH).toFixed(1)} Z`;

  // Y 轴刻度（0、中间、最大）
  const yTicks = [0, Math.ceil(maxCount / 2), maxCount];

  // X 轴刻度：取前、中、后三个日期
  const xTickIdxs = [0, Math.floor((points.length - 1) / 2), points.length - 1]
    .filter((v, i, a) => a.indexOf(v) === i);

  // 最后一个点高亮
  const lastPt = points[points.length - 1];
  const lx = toX(lastPt.date);
  const ly = toY(lastPt.count);

  return (
    <div style={{ fontFamily: 'Tahoma, sans-serif' }}>
      {/* 标题信息行 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, fontSize: 11 }}>
        <span style={{ color: '#555' }}>
          从 <strong>{minDate}</strong> 到 <strong>{maxDate}</strong>，共计 <strong style={{ color: '#4a7a4a' }}>{maxCount}</strong> 题 AC
        </span>
        {total > maxCount && (
          <span style={{ fontSize: 9, color: '#999' }}>
            （含今日未统计 {total - maxCount} 题）
          </span>
        )}
      </div>

      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <linearGradient id="acGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a7a4a" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#4a7a4a" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* 网格线 */}
        {yTicks.map(tick => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line x1={PAD.left} y1={y} x2={PAD.left + innerW} y2={y}
                stroke="#e0ddd5" strokeWidth="1" strokeDasharray={tick > 0 ? '3,3' : 'none'} />
              <text x={PAD.left - 4} y={y + 4} textAnchor="end" fontSize="9" fill="#888" fontFamily="Tahoma">{tick}</text>
            </g>
          );
        })}

        {/* 面积 */}
        <path d={areaPath} fill="url(#acGrad)" />

        {/* 折线 */}
        <path d={linePath} fill="none" stroke="#4a7a4a" strokeWidth="2" strokeLinejoin="round" />

        {/* 数据点（较少时显示） */}
        {points.length <= 20 && points.map((p, i) => (
          <circle key={i} cx={toX(p.date)} cy={toY(p.count)}
            r="3" fill="#fff" stroke="#4a7a4a" strokeWidth="1.5">
            <title>{p.date}: {p.count} 题 AC</title>
          </circle>
        ))}

        {/* 最后一个点高亮 */}
        <circle cx={lx} cy={ly} r="5" fill="#4a7a4a" opacity="0.9">
          <title>{lastPt.date}: 累积 {lastPt.count} 题</title>
        </circle>
        <text x={lx + 7} y={ly + 4} fontSize="10" fill="#4a7a4a" fontWeight="bold" fontFamily="Tahoma">
          {lastPt.count}
        </text>

        {/* X 轴刻度 */}
        {xTickIdxs.map(idx => {
          const p = points[idx];
          const x = toX(p.date);
          const label = p.date.slice(5); // MM-DD
          return (
            <g key={idx}>
              <line x1={x} y1={PAD.top + innerH} x2={x} y2={PAD.top + innerH + 4} stroke="#808080" strokeWidth="1" />
              <text x={x} y={PAD.top + innerH + 14} textAnchor="middle" fontSize="9" fill="#808080" fontFamily="Tahoma">{label}</text>
            </g>
          );
        })}

        {/* 坐标轴 */}
        <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + innerH} stroke="#808080" strokeWidth="1" />
        <line x1={PAD.left} y1={PAD.top + innerH} x2={PAD.left + innerW} y2={PAD.top + innerH} stroke="#808080" strokeWidth="1" />
      </svg>
    </div>
  );
}

export default DashboardPage;
