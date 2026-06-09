import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import ProblemWindow from '../../components/ProblemWindow';
import ControlPanel, { LANG_OPTIONS } from '../../components/ControlPanel';
import CodeViewer from '../../components/CodeViewer';
import TerminalOutput from '../../components/TerminalOutput';
import BottomPanel from '../../components/BottomPanel';
import { useGrindMode }     from '../../hooks/useGrindMode';
import { useTimer }         from '../../hooks/useTimer';
import { useNoteAutoSave }  from '../../hooks/useNoteAutoSave';
import { useRagHealth }     from '../../hooks/useRagHealth';
import {
  getProblem, unlockHint, getBestTime, saveBestTime,
  markComplete, getNote,
} from '../../services/problemService';
import { submitCode, checkSubmission } from '../../services/problemService';
import { API_BASE } from '../../config';
import { analyzeCode } from '../../services/aiService';
import SubmissionHistory from '../../components/SubmissionHistory';
import ReviewOverlay from '../../components/ReviewOverlay';
import SplitPane from '../../components/SplitPane';
import styles from './ProblemPage.module.css';

// ── 会话 ID（每次进入题目页时固定）───────────────────────────
const generateSessionId = (slug) => `${slug}_${Date.now().toString(36)}`;

// ── 语言自动检测 ──────────────────────────────────────────────
const autoDetectLanguage = (code) => {
  if (!code) return 'python3';
  const c = code.trim();
  if (/def\s+\w+\(self/.test(c) || /class\s+Solution:/.test(c) || /import\s+sys/.test(c)) return 'python3';
  if (/#include\s+<|using\s+namespace\s+std|vector<|class\s+Solution\s*\{/.test(c)) return 'cpp';
  if (/public\s+class\s+Solution|public\s+.*\s+.*\s*\(|System\.out\.println/.test(c)) return 'java';
  if (/var\s+.*=.*function|console\.log|const\s+.*=|let\s+.*=/.test(c)) return 'javascript';
  if (/func\s+.*\(|package\s+main/.test(c)) return 'golang';
  return 'python3';
};

// ── AI 回复格式化（Markdown → terminalLogs 行）────────────────
const formatAIResponse = (text) => {
  text = text.replace(/```[\w]*\n?([\s\S]*?)```/g, (_, code) =>
    code.trim().split('\n').map(l => '  \u2502 ' + l).join('\n')
  );
  text = text.replace(/^#{1,3}\s+(.+)$/mg, '\u258c $1');
  text = text.replace(/^(\s*)[-*]\s+/mg, '$1\u2022 ');
  text = text.replace(/^-{3,}$/mg, '');
  return text.split('\n');
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ─────────────────────────────────────────────────────────────
function ProblemPage() {
  const location    = useLocation();
  const problemSlug = location.state?.slug || 'two-sum';
  const sessionId   = useMemo(() => generateSessionId(problemSlug), [problemSlug]);

  // ── 题目数据 ──
  const [problem,             setProblem]             = useState(null);
  const [uploadedCode,        setUploadedCode]        = useState('');
  const [terminalLogs,        setTerminalLogs]        = useState([]);
  const [isSubmitting,        setIsSubmitting]        = useState(false);
  const [detectedLang,        setDetectedLang]        = useState('python3');
  const [manualLang,          setManualLang]          = useState(null);
  const [allUnlockedHints,    setAllUnlockedHints]    = useState([]);
  const [hasMoreHintsFromServer, setHasMoreHintsFromServer] = useState(false);
  const [ragEnabled,          setRagEnabled]          = useState(false);
  const [bestSeconds,         setBestSeconds]         = useState(null);

  // ── 提交历史 ──
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [showHistory, setShowHistory] = useState(false);

  // ── 复盘弹窗 ──
  const [showReview, setShowReview] = useState(false);

  const fetchSubmissions = async () => {
    if (!problem) return;
    try {
      const res = await fetch(`${API_BASE}/api/submissions/1/${problem.id}`);
      const data = await res.json();
      setSubmissions(data || []);
    } catch (err) {
      console.error('Failed to fetch submissions:', err);
    }
  };

  useEffect(() => {
    if (showHistory && problem) fetchSubmissions();
  }, [showHistory, problem]);

  // ── 自定义 Hooks ──
  const { grindMode, grindLeft, grindMaxSecs, grindCloseWarning,
          releaseGrind, handleGrindToggle, showGrindWarning } = useGrindMode();
  const { timerSeconds, formatTime } = useTimer(problemSlug);
  const { note, noteSaved, handleNoteChange, setNote } = useNoteAutoSave(problem?.id);
  const { ragHealth, fetchRagHealth } = useRagHealth();

  // ── 加载题目数据 ──────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const res  = await getProblem(problemSlug);
        if (!res.ok) throw new Error('Failed to load problem');
        const data = await res.json();
        setProblem(data);
        setUploadedCode(data.initialCode || '');
        if (data.unlockedHints) setAllUnlockedHints(data.unlockedHints);
        setHasMoreHintsFromServer(data.hasMoreHints);

        localStorage.setItem('lastProblem', JSON.stringify({
          id: data.id, slug: data.slug, title: data.title,
        }));

        // 最佳用时
        try {
          const btRes = await getBestTime(data.id);
          if (btRes.ok) { const btData = await btRes.json(); setBestSeconds(btData.best_seconds); }
        } catch {}

        // 笔记
        try {
          const noteRes = await getNote(data.id);
          if (noteRes.ok) { const noteData = await noteRes.json(); setNote(noteData.content || ''); }
        } catch {}

      } catch (err) {
        console.error(err);
        setTerminalLogs([{ type: 'Error', message: 'Failed to load problem data from database.' }]);
      }
    };
    load();
  }, [problemSlug, setNote]);

  // ── RAG 健康检测 ──────────────────────────────────────────
  useEffect(() => { fetchRagHealth(); }, [fetchRagHealth]);

  // ── 语言自动检测 ──────────────────────────────────────────
  useEffect(() => {
    if (manualLang) return;
    const lang = autoDetectLanguage(uploadedCode);
    if (lang !== detectedLang) setDetectedLang(lang);
  }, [uploadedCode, detectedLang, manualLang]);

  const activeLang = manualLang || detectedLang;
  const editorLang = (LANG_OPTIONS.find(o => o.key === activeLang) || LANG_OPTIONS[0]).editor;

  const handleLangChange  = (langKey) => { setManualLang(langKey); setDetectedLang(langKey); };
  const handleEditorChange = (newCode) => setUploadedCode(newCode);
  const handleCodeUpload   = (code) => {
    setUploadedCode(code);
    const lang = autoDetectLanguage(code);
    setTerminalLogs([{ type: 'Info', message: `File loaded. Detected language: ${lang}` }]);
  };

  // ── 解锁提示 ──────────────────────────────────────────────
  const handleUnlockHint = async () => {
    if (!problem) return;
    try {
      const res  = await unlockHint(problem.id);
      const data = await res.json();
      if (data.success && data.newHint) {
        setAllUnlockedHints(prev => (
          prev.includes(data.newHint) ? prev : [...prev, data.newHint]
        ));
      } else {
        setHasMoreHintsFromServer(false);
      }
    } catch (err) {
      setTerminalLogs(prev => [...prev, { type: 'Error', message: 'Failed to unlock hint.' }]);
    }
  };

  // ── AI 引导 ───────────────────────────────────────────────
  const requestAIGuidance = async (judgeResult, currentCode) => {
    setTerminalLogs(prev => [
      ...prev,
      { type: 'Info', message: '🤖 AI 导师正在分析你的代码...' },
    ]);

    try {
      const response = await analyzeCode({
        problemId:   String(problem.id),
        problemSlug: problem.slug,
        code:        currentCode,
        judgeResult,
        ragEnabled,
        sessionId,
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'AI Request failed');

      // ── Agent 工作流面板（结构化展示）──────────────────────
      const TOOL_ICONS  = { analyze_complexity: '📊', check_edge_cases: '🔍', search_knowledge_base: '🧠', get_user_error_pattern: '📈', check_style: '📐' };
      const TOOL_LABELS = { analyze_complexity: '复杂度分析', check_edge_cases: '边界检测', search_knowledge_base: 'RAG 知识库', get_user_error_pattern: '错误模式', check_style: '风格审查' };

      // 构造工具调用步骤
      const toolSteps = (data.tool_calls || []).map(tc => ({
        icon: TOOL_ICONS[tc.tool] || '⚙️',
        label: TOOL_LABELS[tc.tool] || tc.tool,
        result: tc.result_summary || '',
      }));

      // RAG 文档摘要（嵌入工作流）
      const ragDocs = (ragEnabled && data.rag_docs?.length > 0) ? data.rag_docs.map(doc => {
        const rel = Math.max(0, Math.min(1, Number.isFinite(doc.relevance) ? doc.relevance : 0));
        return { title: doc.title || '未命名模式', relevance: rel, tags: doc.tags || '' };
      }) : [];

      // Adversary 质量评估
      const quality = data.quality_score ?? null;
      const retryCount = data.retry_count ?? 0;
      const ragMode = data.rag_mode || null;
      const ragMessage = data.rag_message || '';

      // 代码风格审查结果（仅 AC 时存在）
      const styleResult = data.tool_results?.check_style || null;

      // 注入一条 Workflow 类型日志（由 CodeViewer 渲染为卡片）
      if (toolSteps.length > 0 || ragDocs.length > 0 || quality !== null) {
        setTerminalLogs(prev => [...prev, {
          type: 'Workflow',
          toolSteps,
          ragDocs,
          ragMode,
          ragMessage,
          quality,
          retryCount,
          ragEnabled,
          styleResult,
        }]);
      }

      // 打字机输出（每次替换全部 AI 行，避免多次提交后终端 AI 内容越堆越多）
      const fullText = formatAIResponse(data.ai_response).join('\n');
      const CHARS_PER_FRAME = 3;
      const setStreamingAiLogs = (partialText) => {
        const aiLines = partialText.split('\n').map(l => ({ type: 'AI', message: l }));
        setTerminalLogs(prev => [...prev.filter(l => l.type !== 'AI'), ...aiLines]);
      };
      await new Promise((resolve) => {
        let charIndex = 0;
        const tick = () => {
          charIndex = Math.min(charIndex + CHARS_PER_FRAME, fullText.length);
          setStreamingAiLogs(fullText.slice(0, charIndex));
          if (charIndex < fullText.length) {
            requestAnimationFrame(tick);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(tick);
      });

    } catch (error) {
      console.error('AI Guidance Error:', error);
      if (ragEnabled) {
        setTerminalLogs(prev => [...prev, { type: 'Warn', message: '⚠️ AI 服务暂时不可连接，知识库功能已降级。' }]);
      } else {
        setTerminalLogs(prev => [...prev, { type: 'Warn', message: '⚠️ AI 导师暂时无法连接，请稍后再试。' }]);
      }
    }
  };

  // ── 代码提交主流程 ────────────────────────────────────────
  const handleSubmit = async () => {
    if (!uploadedCode || uploadedCode.trim().length < 5) {
      setTerminalLogs(prev => [...prev, { type: 'Error', message: 'Error: Code is empty.' }]);
      return;
    }

    setIsSubmitting(true);
    setTerminalLogs([
      { type: 'Info', message: `Language: ${activeLang}` },
      { type: 'Info', message: 'Sending code to judge server...' },
    ]);

    try {
      const submitRes  = await submitCode({ slug: problem.slug, questionId: problem.id, lang: activeLang, code: uploadedCode });
      const submitData = await submitRes.json();
      if (!submitRes.ok) throw new Error(submitData.error || 'Submission failed');

      const submissionId = submitData.submission_id;
      setTerminalLogs(prev => [
        ...prev,
        { type: 'Info', message: `Submission sent. ID: ${submissionId}` },
        { type: 'Warn', message: 'Pending results...' },
      ]);

      let status = 'PENDING', attempts = 0;
      while (['PENDING', 'STARTED'].includes(status) && attempts < 20) {
        await sleep(1500);
        attempts++;
        const checkRes  = await checkSubmission(submissionId, problem.slug);
        const checkData = await checkRes.json();
        status = checkData.state;

        if (status === 'STARTED') {
          setTerminalLogs(prev => {
            if (prev.length > 0 && prev[prev.length - 1].message.includes('Running')) return prev;
            return [...prev, { type: 'Info', message: 'Judge started. Running test cases...' }];
          });
        }

        if (status === 'SUCCESS') {
          const msg = checkData.status_msg;
          if (msg === 'Accepted') {
            setTerminalLogs(prev => [...prev, {
              type: 'Success',
              message: `Accepted! Runtime: ${checkData.status_runtime}, Memory: ${checkData.status_memory}`,
            }]);
            window.dispatchEvent(new CustomEvent('leetquest:accepted'));
            if (grindMode) releaseGrind();

            // 保存最佳用时
            try {
              const btRes  = await saveBestTime(problem.id, timerSeconds);
              const btData = await btRes.json();
              if (btData.newRecord) {
                setBestSeconds(timerSeconds);
                setTerminalLogs(prev => [...prev, { type: 'Info', message: `🏆 新最佳用时: ${formatTime(timerSeconds)}!` }]);
              }
            } catch {}

            // 标记完成
            try {
              await markComplete(problem.id);
              setTerminalLogs(prev => [...prev, { type: 'Info', message: '✅ Problem marked as solved! Next problems unlocked.' }]);
            } catch (err) { console.error('Failed to mark problem as complete:', err); }

            await requestAIGuidance(
              { isPass: true, type: 'Accepted', details: `Runtime: ${checkData.status_runtime}, Memory: ${checkData.status_memory}` },
              uploadedCode
            );

          } else {
            let errorDetail = msg;
            if (checkData.input)              errorDetail += `\nInput: ${checkData.input}`;
            if (checkData.code_output)        errorDetail += `\nOutput: ${checkData.code_output}`;
            if (checkData.expected_output)    errorDetail += `\nExpected: ${checkData.expected_output}`;
            if (checkData.full_compile_error) errorDetail += `\nError: ${checkData.full_compile_error}`;
            if (checkData.runtime_error)      errorDetail += `\nRuntime Error: ${checkData.runtime_error}`;
            setTerminalLogs(prev => [...prev, { type: 'Error', message: errorDetail }]);
            await requestAIGuidance({ isPass: false, type: msg, details: errorDetail }, uploadedCode);
            // 记录错题
            try {
              const wpRes = await fetch(`${API_BASE}/api/wrong-problems`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ problem_id: problem.id, submission_id: submissionId, error_type: msg, error_detail: errorDetail })
              });
              if (!wpRes.ok) console.error('[WrongProblem] 写入失败:', wpRes.status, await wpRes.text());
            } catch (e) { console.error('[WrongProblem] 请求异常:', e); }
          }
          setIsSubmitting(false);
          return;
        }

        if (status === 'COMPILE_ERROR') {
          const compileErr = checkData.compile_error || 'Check syntax.';
          setTerminalLogs(prev => [...prev, { type: 'Error', message: `Compile Error: ${compileErr}` }]);
          await requestAIGuidance({ isPass: false, type: 'COMPILE_ERROR', details: compileErr }, uploadedCode);
          // 记录错题
          try {
            const wpRes = await fetch(`${API_BASE}/api/wrong-problems`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ problem_id: problem.id, submission_id: submissionId, error_type: 'COMPILE_ERROR', error_detail: compileErr })
            });
            if (!wpRes.ok) console.error('[WrongProblem] 写入失败:', wpRes.status, await wpRes.text());
          } catch (e) { console.error('[WrongProblem] 请求异常:', e); }
          setIsSubmitting(false);
          return;
        }
      }

      if (attempts >= 20) {
        setTerminalLogs(prev => [...prev, { type: 'Error', message: 'Timeout: Judge took too long.' }]);
      }

    } catch (error) {
      console.error(error);
      setTerminalLogs(prev => [...prev, { type: 'Error', message: `Network Error: ${error.message}` }]);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!problem) return <div style={{ color: 'white', padding: 20 }}>Loading Problem Data...</div>;

  return (
    <div className={styles.problemPage}>
      <SplitPane
        direction="horizontal"
        defaultSize={Math.round(window.innerWidth * 0.33)}
        minSize={250}
        maxSize={window.innerWidth - 300}
        persistKey="lcq_left_pane_width"
        left={
          <ProblemWindow
            problem={problem}
            note={note}
            noteSaved={noteSaved}
            onNoteChange={handleNoteChange}
            timerSeconds={timerSeconds}
            bestSeconds={bestSeconds}
            formatTime={formatTime}
          />
        }
        right={
          <div className={styles.rightColumn}>
            <div className={styles.topRow}>
              <ControlPanel
                onSubmit={handleSubmit}
                isSubmitting={isSubmitting}
                problemId={problem.id}
                problemSlug={problem.slug}
                problemTitle={problem.title}
                ragEnabled={ragEnabled}
                ragHealth={ragHealth}
                onRagToggle={() => setRagEnabled(prev => !prev)}
                onRagRefresh={fetchRagHealth}
                selectedLang={activeLang}
                onLangChange={handleLangChange}
                grindMode={grindMode}
                onGrindToggle={handleGrindToggle}
                grindMaxSecs={grindMaxSecs}
                onReview={() => setShowReview(true)}
              />
            </div>

            <SplitPane
              direction="vertical"
              className={styles.vertSplitPane}
              defaultSize={Math.round((window.innerHeight - 100) * 0.65)}
              minSize={150}
              maxSize={window.innerHeight - 200}
              persistKey="lcq_code_pane_height"
              left={
                <div className={styles.codeRow} style={{ flex: 1, minHeight: 0 }}>
                  <CodeViewer
                    code={uploadedCode}
                    onCodeChange={handleEditorChange}
                    language={editorLang}
                  />
                </div>
              }
              right={
                <div className={styles.bottomPane}>
                  {/* ── 提交历史 ── */}
                  {showHistory && (
                    <div className={styles.historyRow}>
                      <SubmissionHistory
                        submissions={submissions}
                        selectedSubmission={selectedSubmission}
                        onSelect={(sub) => {
                          setSelectedSubmission(sub);
                          if (sub?.code) setUploadedCode(sub.code);
                        }}
                      />
                    </div>
                  )}
                  {/* ── Build / Output 终端 ── */}
                  <div className={styles.terminalRow}>
                    <TerminalOutput logs={terminalLogs} />
                  </div>
                  {/* ── 底部按钮栏 ── */}
                  <div className={styles.bottomToolRow}>
                    <BottomPanel
                      unlockedHints={allUnlockedHints}
                      hasMoreHints={hasMoreHintsFromServer}
                      onUnlockHint={handleUnlockHint}
                      grindMode={grindMode}
                      onGrindBlocked={() => showGrindWarning()}
                      problem={problem ? { id: problem.id, slug: problem.slug, title: problem.title } : null}
                      currentCode={uploadedCode}
                      sessionId={sessionId}
                      ragEnabled={ragEnabled}
                      showHistory={showHistory}
                      onToggleHistory={() => setShowHistory(v => !v)}
                    />
                  </div>
                </div>
              }
            />
          </div>
        }
      />

      {/* 死磕状态条 */}
      {grindMode && (
        <div className={styles.grindStatusBar}>
          <span className={styles.grindStatusIcon}>💀</span>
          <span className={styles.grindStatusLabel}>死磕模式</span>
          <span className={styles.grindStatusDivider}>|</span>
          <span className={styles.grindStatusTime}>剩余 {formatTime(grindLeft)}</span>
          <span className={styles.grindStatusTip}>· AC 后自动解锁</span>
        </div>
      )}

      {/* 被拦截提示气泡 */}
      {grindCloseWarning && (
        <div className={styles.grindWarning}>
          💀 死磕模式：本题未 AC，无法离开！
        </div>
      )}

      {/* ── 复盘报告弹窗 ── */}
      {showReview && problem && (
        <ReviewOverlay
          problemId={problem.id}
          problemSlug={problem.slug}
          problemTitle={problem.title}
          onClose={() => setShowReview(false)}
        />
      )}
    </div>
  );
}

export default ProblemPage;
