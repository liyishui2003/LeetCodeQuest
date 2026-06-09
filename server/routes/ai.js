/**
 * ai.js — 复盘报告、AI 代理透传、记忆系统
 */
const express = require('express');
const axios = require('axios');
const db = require('../db');
const router = express.Router();

const { AI_SERVICE_URL, REVIEW_TIMEOUT, AI_REQUEST_TIMEOUT, HEALTH_CHECK_TIMEOUT, TOOL_RUN_TIMEOUT, SESSION_TIMEOUT, MEMORY_TYPES } = require('../constants');

// ── 复盘报告（SSE 流式转发） ────────────────────────────
router.post('/review/generate', async (req, res) => {
    const { problemId, problemSlug, currentSubmission, historySubmissions } = req.body;
    console.log('\n🤖 [Review] Generate request received, forwarding to FastAPI...');
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    db.get(`SELECT * FROM problems WHERE id = ?`, [problemId], async (err, problem) => {
        if (err || !problem) {
            res.write(`data: ${JSON.stringify({ type: 'error', message: 'Problem not found' })}\n\n`);
            return res.end();
        }
        console.log('✅ [Review] Problem found:', problem.title, '→ calling FastAPI');
        try {
            const response = await axios.post(`${AI_SERVICE_URL}/api/review/generate`, {
                problemId: String(problemId), problemSlug, problemTitle: problem.title,
                currentCode: currentSubmission?.code || '', currentStatus: currentSubmission?.status || '',
                historySubmissions: historySubmissions || [],
            }, { responseType: 'stream', timeout: REVIEW_TIMEOUT });
            response.data.on('data', (chunk) => res.write(chunk));
            response.data.on('end', () => { console.log('🏁 [Review] FastAPI stream ended'); res.end(); });
            response.data.on('error', (e) => { res.write(`data: ${JSON.stringify({ type: 'error', message: e.message })}\n\n`); res.end(); });
        } catch (e) {
            res.write(`data: ${JSON.stringify({ type: 'error', message: 'AI service unavailable: ' + e.message })}\n\n`);
            res.end();
        }
    });
});

// ── AI 健康检查 ──────────────────────────────────────────
router.get('/ai/health', async (req, res) => {
    try {
        const response = await axios.get(`${AI_SERVICE_URL}/health`, { timeout: HEALTH_CHECK_TIMEOUT });
        res.json(response.data);
    } catch { res.status(503).json({ status: 'offline', error: 'AI 服务不可达' }); }
});

// ── AI 代码分析 ──────────────────────────────────────────
router.post('/ai/analyze', async (req, res) => {
    const { problemId, problemSlug, code, judgeResult, ragEnabled, sessionId } = req.body;
    if (!problemSlug) return res.status(400).json({ error: '缺少 problemSlug' });
    try {
        const response = await axios.post(`${AI_SERVICE_URL}/api/agent/analyze`,
            { problemId: problemId || '', problemSlug, code: code || '', judgeResult: judgeResult || { isPass: false, type: 'Unknown', msg: '' }, ragEnabled: !!ragEnabled, sessionId: sessionId || '' },
            { timeout: AI_REQUEST_TIMEOUT });
        res.json(response.data);
    } catch { res.status(502).json({ error: 'AI 服务不可达' }); }
});

// ── AI 多轮对话 ──────────────────────────────────────────
router.post('/ai/chat', async (req, res) => {
    const { sessionId, problemSlug, problemId, code, message, ragEnabled } = req.body;
    if (!sessionId || !problemSlug || !message) return res.status(400).json({ error: '缺少参数' });
    try {
        const response = await axios.post(`${AI_SERVICE_URL}/api/agent/chat`,
            { sessionId, problemSlug, problemId: problemId || '', code: code || '', message, ragEnabled: !!ragEnabled },
            { timeout: AI_REQUEST_TIMEOUT });
        res.json(response.data);
    } catch { res.status(502).json({ error: 'AI 服务不可达' }); }
});

// ── 会话管理 ─────────────────────────────────────────────
router.get('/ai/session/:sessionId', async (req, res) => {
    try {
        const response = await axios.get(`${AI_SERVICE_URL}/api/session/${req.params.sessionId}`, { timeout: SESSION_TIMEOUT });
        res.json(response.data);
    } catch { res.json({ session_id: req.params.sessionId, message_count: 0, messages: [] }); }
});

router.delete('/ai/session/:sessionId', async (req, res) => {
    try {
        const response = await axios.delete(`${AI_SERVICE_URL}/api/session/${req.params.sessionId}`, { timeout: SESSION_TIMEOUT });
        res.json(response.data);
    } catch { res.json({ success: true }); }
});

// ── 工具列表 & 运行 ──────────────────────────────────────
router.get('/ai/tools', async (req, res) => {
    try {
        const response = await axios.get(`${AI_SERVICE_URL}/api/tools`, { timeout: SESSION_TIMEOUT });
        res.json(response.data);
    } catch { res.json({ tools: [], count: 0 }); }
});

router.post('/ai/tools/run', async (req, res) => {
    const { tool, params } = req.body;
    if (!tool) return res.status(400).json({ error: '缺少 tool' });
    try {
        const response = await axios.post(`${AI_SERVICE_URL}/api/tools/run`, { tool, params: params || {} }, { timeout: TOOL_RUN_TIMEOUT });
        res.json(response.data);
    } catch { res.status(502).json({ error: 'AI 服务不可达' }); }
});

// ════════════════════════════════════════════════════════
// 🧠 记忆系统
// ════════════════════════════════════════════════════════

router.get('/memory/index', (req, res) => {
    db.all(`SELECT memory_type, memory_key, memory_value, confidence, updated_at FROM user_memory ORDER BY memory_type, updated_at DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const now = Date.now();
        const grouped = { habit: [], error_pattern: [], mastery: [] };
        rows.forEach(row => {
            const age = Math.floor((now - new Date(row.updated_at).getTime()) / 86400000);
            let note = '';
            if (age > 30) note = `（⚠️ ${age}天前，可能已改善）`;
            else if (age > 7) note = `（${age}天前）`;
            let val; try { val = JSON.parse(row.memory_value); } catch { val = row.memory_value; }
            if (grouped[row.memory_type] !== undefined) {
                grouped[row.memory_type].push({ key: row.memory_key, value: val, confidence: row.confidence, age_days: age, freshness_note: note });
            }
        });
        const lines = [];
        if (grouped.habit.length) lines.push(`用户习惯: ${grouped.habit.map(h => `${h.key}: ${typeof h.value === 'object' ? (h.value.summary || JSON.stringify(h.value)) : h.value}${h.freshness_note}`).join('; ')}`);
        if (grouped.error_pattern.length) lines.push(`薄弱点: ${grouped.error_pattern.sort((a, b) => b.confidence - a.confidence).slice(0, 3).map(e => `${typeof e.value === 'object' ? (e.value.summary || e.value.tag || e.key) : e.value}${e.freshness_note}`).join(', ')}`);
        if (grouped.mastery.length) lines.push(`近期掌握: ${grouped.mastery.slice(0, 3).map(m => (typeof m.value === 'object' ? (m.value.tag || m.key) : m.key)).join(', ')}`);
        res.json({ index_text: lines.join('; ') || '暂无学习记录', grouped, total: rows.length });
    });
});

router.post('/memory/upsert', (req, res) => {
    const { memory_type, memory_key, memory_value, confidence } = req.body;
    if (!memory_type || !memory_key || memory_value === undefined) return res.status(400).json({ error: '缺少参数' });
    const { MEMORY_TYPES } = require('../constants');
    const valid = MEMORY_TYPES;
    if (!valid.includes(memory_type)) return res.status(400).json({ error: `memory_type 必须是 ${valid.join('/')}` });
    const val = typeof memory_value === 'string' ? memory_value : JSON.stringify(memory_value);
    db.run(`INSERT INTO user_memory (memory_type, memory_key, memory_value, confidence, updated_at) VALUES (?, ?, ?, ?, datetime('now','localtime'))
            ON CONFLICT(memory_type, memory_key) DO UPDATE SET memory_value = excluded.memory_value, confidence = excluded.confidence, updated_at = excluded.updated_at`,
        [memory_type, memory_key, val, confidence ?? 1.0], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ ok: true, id: this.lastID });
        });
});

router.post('/memory/batch-upsert', (req, res) => {
    const { memories } = req.body;
    if (!Array.isArray(memories) || !memories.length) return res.status(400).json({ error: '缺少 memories' });
    const stmt = db.prepare(`INSERT INTO user_memory (memory_type, memory_key, memory_value, confidence, updated_at) VALUES (?, ?, ?, ?, datetime('now','localtime'))
            ON CONFLICT(memory_type, memory_key) DO UPDATE SET memory_value = excluded.memory_value, confidence = excluded.confidence, updated_at = excluded.updated_at`);
    const errors = [];
    db.serialize(() => {
        db.run('BEGIN');
        for (const m of memories) {
            const val = typeof m.memory_value === 'string' ? m.memory_value : JSON.stringify(m.memory_value);
            stmt.run([m.memory_type, m.memory_key, val, m.confidence ?? 1.0], (err) => { if (err) errors.push(err.message); });
        }
        db.run('COMMIT', (err) => {
            stmt.finalize();
            if (err || errors.length) return res.status(500).json({ error: errors[0] || err.message });
            res.json({ ok: true, count: memories.length });
        });
    });
});

router.delete('/memory/:type/:key', (req, res) => {
    db.run(`DELETE FROM user_memory WHERE memory_type = ? AND memory_key = ?`, [req.params.type, req.params.key],
        function (err) { if (err) return res.status(500).json({ error: err.message }); res.json({ ok: true, deleted: this.changes }); });
});

module.exports = router;
