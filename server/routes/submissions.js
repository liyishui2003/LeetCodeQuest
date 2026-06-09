/**
 * submissions.js — 提交、检查、错误日志、错题本
 */
const express = require('express');
const db = require('../db');
const lcClient = require('../lc-client');
const router = express.Router();

const { NON_AC_STATUSES, ERROR_DETAIL_MAX_LENGTH } = require('../constants');

// ── 提交代码到 LeetCode ─────────────────────────────────
router.post('/submit', async (req, res) => {
    const { slug, questionId, lang, code } = req.body;
    console.log(`\n[Proxy] Request received for: ${slug} (${lang})`);

    let realQid = questionId;
    try {
        const row = await new Promise((resolve, reject) =>
            db.get(`SELECT question_id FROM problems WHERE slug = ?`, [slug], (err, r) => err ? reject(err) : resolve(r)));
        if (row?.question_id) realQid = row.question_id;
    } catch { /* 用前端传入值 */ }

    try {
        const response = await lcClient.post(`/problems/${slug}/submit/`,
            { lang, question_id: String(realQid), typed_code: code },
            { headers: { 'Referer': `https://leetcode.cn/problems/${slug}/` } });
        db.run(`INSERT INTO submissions (user_id, problem_id, code, language, status) VALUES (?, ?, ?, ?, 'PENDING')`,
            [1, questionId, code, lang], () => {});
        res.json(response.data);
    } catch (error) {
        res.status(error.response?.status || 500).json(error.response?.data || { error: error.message });
    }
});

// ── 查询提交结果 ─────────────────────────────────────────
router.get('/check/:submissionId', async (req, res) => {
    const { submissionId } = req.params;
    const { slug, tags } = req.query;
    try {
        const response = await lcClient.get(`/submissions/detail/${submissionId}/check/`);
        const d = response.data;
        if (d.state === 'SUCCESS') {
            const status = d.status_msg;
            db.run(`UPDATE submissions SET status = ?, runtime_ms = ?, memory_kb = ?, error_message = ? WHERE id = (SELECT MAX(id) FROM submissions)`,
                [status, d.status_runtime ? parseInt(d.status_runtime.replace('ms', '')) : null,
                 d.status_memory ? parseInt(d.status_memory.replace(/[^\d]/g, '')) : null,
                 d.full_compile_error || d.runtime_error || null]);
            if (slug && NON_AC_STATUSES.includes(status)) {
                const detail = (d.full_compile_error || d.runtime_error || d.code_output || d.input || '').slice(0, ERROR_DETAIL_MAX_LENGTH);
                const doWrite = (t) => db.run(`INSERT INTO user_error_log (problem_slug, error_type, error_detail, tags) VALUES (?, ?, ?, ?)`,
                    [slug, status, detail, t || null], (e) => { if (e) console.error('[ErrorLog]', e.message); });
                tags ? doWrite(tags) : db.get(`SELECT tags FROM problems WHERE slug = ?`, [slug], (_, r) => doWrite(r?.tags));
            }
        }
        res.json(d);
    } catch (error) {
        res.status(500).json({ error: 'Failed to check status' });
    }
});

// ── 用户历史提交 ─────────────────────────────────────────
router.get('/submissions/:userId/:problemId', (req, res) => {
    db.all(`SELECT * FROM submissions WHERE user_id = ? AND problem_id = ? ORDER BY created_at DESC`,
        [req.params.userId, req.params.problemId], (err, rows) => { if (err) return res.status(500).json({ error: err.message }); res.json(rows); });
});

// ── 错误日志 ─────────────────────────────────────────────
router.post('/error-log', (req, res) => {
    const { problem_slug, error_type, error_detail, tags } = req.body;
    if (!problem_slug || !error_type) return res.status(400).json({ error: '缺少参数' });
    db.run(`INSERT INTO user_error_log (problem_slug, error_type, error_detail, tags) VALUES (?, ?, ?, ?)`,
        [problem_slug, error_type, (error_detail || '').slice(0, ERROR_DETAIL_MAX_LENGTH), tags || null],
        function (err) { if (err) return res.status(500).json({ error: err.message }); res.json({ success: true, id: this.lastID }); });
});

router.get('/error-patterns', async (req, res) => {
    const { slug } = req.query;
    if (!slug) return res.status(400).json({ error: '缺少 slug' });
    try {
        const row = await new Promise((resolve, reject) =>
            db.get(`SELECT tags FROM problems WHERE slug = ?`, [slug], (e, r) => e ? reject(e) : resolve(r)));
        const tags = (row?.tags || '').split(',').map(t => t.trim()).filter(Boolean);
        const direct = await new Promise((resolve, reject) =>
            db.all(`SELECT error_type, COUNT(*) as count, GROUP_CONCAT(problem_slug) as slugs FROM user_error_log WHERE problem_slug = ? GROUP BY error_type ORDER BY count DESC LIMIT ${TOP_ERROR_PATTERNS_LIMIT}`,
                [slug], (e, r) => e ? reject(e) : resolve(r || [])));
        const top = direct.map(r => ({ type: r.error_type, count: r.count, slugs: [...new Set((r.slugs || '').split(','))] }));
        const total = top.reduce((s, r) => s + r.count, 0);
        if (!tags.length) return res.json({ top_errors: top, same_tag_errors: [], total_errors: total });
        const conds = tags.map(() => `e.tags LIKE ?`).join(' OR ');
        const same = await new Promise((resolve, reject) =>
            db.all(`SELECT e.error_detail FROM user_error_log e WHERE (${conds}) AND e.problem_slug != ? AND e.error_detail IS NOT NULL ORDER BY e.created_at DESC LIMIT ${SAME_TAG_ERRORS_LIMIT}`,
                [...tags.map(t => `%${t}%`), slug], (e, r) => e ? reject(e) : resolve(r || [])));
        res.json({ top_errors: top, same_tag_errors: same.map(r => r.error_detail).filter(Boolean).slice(0, SAME_TAG_ERRORS_SHOW), total_errors: total });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── 错题本 ───────────────────────────────────────────────
router.get('/wrong-problems', (req, res) => {
    db.all(`SELECT wp.*, p.title, p.slug, p.difficulty, p.tags FROM wrong_problems wp LEFT JOIN problems p ON p.id = wp.problem_id ORDER BY wp.created_at DESC`,
        [], (err, rows) => { if (err) return res.status(500).json({ error: err.message }); res.json(rows || []); });
});

router.get('/wrong-problems/unsolved', (req, res) => {
    db.all(`SELECT wp.*, p.title, p.slug, p.difficulty, p.tags FROM wrong_problems wp LEFT JOIN problems p ON p.id = wp.problem_id WHERE wp.resolved = 0 ORDER BY wp.last_retry_at DESC NULLS FIRST, wp.created_at DESC`,
        [], (err, rows) => { if (err) return res.status(500).json({ error: err.message }); res.json(rows || []); });
});

router.post('/wrong-problems', (req, res) => {
    const { problem_id, submission_id, error_type, error_detail } = req.body;
    // 同一题目已存在则更新 retry_count，否则插入新记录
    db.get(`SELECT id FROM wrong_problems WHERE problem_id = ?`, [problem_id], (selErr, row) => {
        if (selErr) return res.status(500).json({ error: selErr.message });
        if (row) {
            db.run(`UPDATE wrong_problems SET retry_count = retry_count + 1, submission_id = ?, error_type = ?, error_detail = ?, last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [submission_id || null, error_type || 'Wrong Answer', error_detail || '', row.id],
                function (updErr) { if (updErr) return res.status(500).json({ error: updErr.message }); res.json({ success: true, id: row.id }); });
        } else {
            db.run(`INSERT INTO wrong_problems (problem_id, submission_id, error_type, error_detail, retry_count) VALUES (?, ?, ?, ?, 1)`,
                [problem_id, submission_id || null, error_type || 'Wrong Answer', error_detail || ''],
                function (insErr) { if (insErr) return res.status(500).json({ error: insErr.message }); res.json({ success: true, id: this.lastID }); });
        }
    });
});

router.post('/wrong-problems/:id/resolve', (req, res) => {
    db.run(`UPDATE wrong_problems SET resolved = 1, last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, [req.params.id],
        (err) => { if (err) return res.status(500).json({ error: err.message }); res.json({ success: true }); });
});

router.post('/wrong-problems/:id/retry', (req, res) => {
    db.run(`UPDATE wrong_problems SET retry_count = retry_count + 1, last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, [req.params.id],
        (err) => { if (err) return res.status(500).json({ error: err.message }); res.json({ success: true }); });
});

router.delete('/wrong-problems/:id', (req, res) => {
    db.run(`DELETE FROM wrong_problems WHERE id = ?`, [req.params.id],
        (err) => { if (err) return res.status(500).json({ error: err.message }); res.json({ success: true }); });
});

module.exports = router;
