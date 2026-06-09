import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AgentWorkflow from '../components/AgentWorkflow';
import ReviewReport from '../components/ReviewReport';
import { getProblem, getBestTime } from '../services/problemService';
import { get, post } from '../services/api';
import styles from './ReviewPage.module.css';

function ReviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  
  const { problemId, problemSlug } = location.state || {};
  
  const [problem, setProblem] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [agentSteps, setAgentSteps] = useState([]);
  const [finalReport, setFinalReport] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [bestSeconds, setBestSeconds] = useState(null);
  const [reportQuality, setReportQuality] = useState(null); // { score, comment, key_strength }

  const formatTime = (s) => {
    if (!s) return '--:--:--';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}`;
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const problemRes = await getProblem(problemSlug);
        const problemData = await problemRes.json();
        setProblem(problemData);

        const userId = localStorage.getItem('userId') || 1;
        const subRes = await get(`/api/submissions/${userId}/${problemId}`);
        const submissionsData = subRes.ok ? await subRes.json() : [];
        setSubmissions(submissionsData);
        
        if (submissionsData.length > 0) {
          setSelectedSubmission(submissionsData[0]);
        }

        // 最佳用时
        try {
          const btRes = await getBestTime(problemId);
          if (btRes.ok) {
            const bt = await btRes.json();
            setBestSeconds(bt.best_seconds);
          }
        } catch {}
      } catch (err) {
        console.error('Failed to load data:', err);
      }
    };

    if (problemId && problemSlug) {
      fetchData();
    }
  }, [problemId, problemSlug]);

  const handleGenerateReview = async () => {
    if (!selectedSubmission || isGenerating) return;

    setIsGenerating(true);
    setAgentSteps([]);
    setFinalReport('');
    setReportQuality(null);

    try {
      const response = await post('/api/review/generate', {
        problemId,
        problemSlug,
        currentSubmission: selectedSubmission,
        historySubmissions: submissions,
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = JSON.parse(line.slice(6));
            
            if (data.type === 'agent_update') {
              setAgentSteps(prev => {
                const newSteps = [...prev];
                const index = newSteps.findIndex(s => s.name === data.agent);
                if (index >= 0) {
                  newSteps[index] = {
                    ...newSteps[index],
                    status: data.status,
                    progress: data.progress,
                    thought: data.thought
                  };
                } else {
                  newSteps.push({
                    name: data.agent,
                    status: data.status,
                    progress: data.progress,
                    thought: data.thought || ''
                  });
                }
                return newSteps;
              });
            } else if (data.type === 'report_chunk') {
              setFinalReport(prev => prev + data.content);
            } else if (data.type === 'quality_score') {
              setReportQuality({ score: data.score, comment: data.comment, key_strength: data.key_strength });
            } else if (data.type === 'complete') {
              setIsGenerating(false);
            }
          }
        }
      }
    } catch (err) {
      console.error('Generate review failed:', err);
      setIsGenerating(false);
    }
  };

  const handleBack = () => {
    navigate('/main');
  };

  if (!problem) {
    return (
      <div className={styles.reviewPage}>
        <div className={styles.loadingWindow}>
          <div className={styles.loadingTitleBar}>系统消息</div>
          <div className={styles.loadingContent}>
            <div className={styles.hourglass}>⌛</div>
            <p>正在加载复盘数据...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.reviewPage}>
      {/* Windows XP 风格主窗口 */}
      <div className={styles.mainWindow}>
        {/* 标题栏 */}
        <div className={styles.titleBar}>
          <div className={styles.titleLeft}>
            <span className={styles.titleIcon}>📄</span>
            <span className={styles.titleText}>AI Review Report — {problem.title}</span>
          </div>
          <div className={styles.titleButtons}>
            <button className={styles.btnMinimize}>_</button>
            <button className={styles.btnMaximize}>□</button>
            <button className={styles.btnClose} onClick={handleBack} title="关闭并返回">✕</button>
          </div>
        </div>

        {/* 菜单栏 */}
        <div className={styles.menuBar}>
          <button className={styles.menuItem} onClick={handleBack}>
            ← 返回主页
          </button>
          <button
            className={styles.menuItem}
            onClick={handleGenerateReview}
            disabled={isGenerating || !selectedSubmission}
          >
            {isGenerating ? '⏳ 生成中...' : '🚀 生成复盘报告'}
          </button>
          <span className={styles.menuSep}>|</span>
          <span className={styles.menuInfo}>
            📌 Problem #{problemId} · {submissions.length} 次提交
          </span>
          {bestSeconds !== null && (
            <>
              <span className={styles.menuSep}>|</span>
              <span className={styles.menuInfo} style={{ color: '#666666' }}>
                🏆 最佳用时: {formatTime(bestSeconds)}
              </span>
            </>
          )}
        </div>

        {/* 主体内容（全宽显示复盘报告） */}
        <div className={styles.mainContent}>
          <div className={styles.rightPanel} style={{ width: '100%' }}>
            {isGenerating && (
              <>
                <div className={styles.panelTitleBar}>
                  <span>🤖 AI 多 Agent 分析工作流</span>
                </div>
                <div className={styles.agentArea}>
                  <AgentWorkflow steps={agentSteps} isGenerating={isGenerating} />
                </div>
              </>
            )}
            {finalReport && (
              <>
                <div className={styles.panelTitleBar} style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>📊 复盘报告</span>
                  {reportQuality && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {reportQuality.key_strength && (
                        <span style={{ fontSize: 9, color: '#888888' }}>✨ {reportQuality.key_strength}</span>
                      )}
                      <span style={{
                        fontSize: 10, padding: '1px 7px', fontWeight: 'bold',
                        background: reportQuality.score >= 8 ? '#e8e8e8' : reportQuality.score >= 6 ? '#f0f0f0' : '#f5f5f5',
                        color:      reportQuality.score >= 8 ? '#333333' : reportQuality.score >= 6 ? '#555555' : '#777777',
                        border: '1px solid',
                        borderColor: reportQuality.score >= 8 ? '#cccccc' : reportQuality.score >= 6 ? '#dddddd' : '#e0e0e0',
                        title: reportQuality.comment,
                      }} title={reportQuality.comment}>
                        质量 {reportQuality.score}/10
                      </span>
                    </div>
                  )}
                </div>
                <div className={styles.reportArea}>
                  <ReviewReport report={finalReport} />
                </div>
              </>
            )}
          </div>
        </div>

        {/* 状态栏 */}
        <div className={styles.statusBar}>
          <div className={styles.statusSection}>
            <span>🌐 已连接</span>
          </div>
          <div className={styles.statusSection}>
            {isGenerating
              ? <span>⏳ AI 正在分析中...</span>
              : finalReport
                ? <span>✅ 报告生成完毕{reportQuality ? ` · 质量 ${reportQuality.score}/10` : ''}</span>
                : <span>就绪</span>
            }
          </div>
          <div className={styles.statusSection}>
            <span>{new Date().toLocaleString('zh-CN')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ReviewPage;
