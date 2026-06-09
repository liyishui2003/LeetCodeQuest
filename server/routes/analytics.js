/**
 * analytics.js — 统计、图表、成就
 */
const express = require('express');
const db = require('../db');
const { STREAK_MAX_DAYS, ERROR_STATS_WINDOW_DAYS, TOP_ERROR_TAGS_LIMIT, RECENT_ERRORS_LIMIT } = require('../constants');
const router = express.Router();

// ── Dashboard 统计数据 ──────────────────────────────────
router.get('/stats', (req, res) => {
    db.all(`SELECT p.id, p.slug, p.title, p.tags, up.status FROM problems p LEFT JOIN user_progress up ON p.id = up.problem_id`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const tagMap = {};
        rows.forEach(r => {
            const tags = (r.tags || '').split(',').map(t => t.trim()).filter(Boolean);
            tags.forEach(tag => {
                if (!tagMap[tag]) tagMap[tag] = { total: 0, solved: 0, seen: new Set() };
                if (!tagMap[tag].seen.has(r.id)) {
                    tagMap[tag].total++;
                    tagMap[tag].seen.add(r.id);
                }
                if (r.status === 'solved') tagMap[tag].solved++;
            });
        });
        const topicStats = {};
        Object.entries(tagMap).forEach(([tag, data]) => {
            topicStats[tag] = { total: data.total, solved: data.solved };
        });
        db.all(`SELECT status, COUNT(*) as cnt FROM submissions GROUP BY status`, [], (e2, subRows) => {
            const m = {}; (subRows || []).forEach(r => m[r.status] = r.cnt);
            const total = Object.values(m).reduce((a, b) => a + b, 0);
            res.json({ topicStats, totalSubmissions: total, acceptedSubmissions: m['Accepted'] || 0 });
        });
    });
});

// ── AC 曲线（按天累积，从首次 AC 到今天，无增长则保持）──
router.get('/ac-curve', (req, res) => {
    db.all(
        `SELECT DATE(s.created_at) as date, p.slug
         FROM submissions s
         JOIN problems p ON p.id = s.problem_id
         WHERE s.status = 'Accepted'
         GROUP BY p.slug
         ORDER BY MIN(s.created_at) ASC`,
        [],
        (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            const byDate = {};
            (rows || []).forEach(r => { byDate[r.date] = (byDate[r.date] || 0) + 1; });
            const sortedDates = Object.keys(byDate).sort();
            if (sortedDates.length === 0) return res.json({ points: [] });
            const start = new Date(sortedDates[0]);
            const end = new Date();
            const points = [];
            let cumulative = 0;
            const dateMap = new Map(sortedDates.map(d => [d, byDate[d]]));
            for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
                const key = d.toISOString().slice(0, 10);
                if (dateMap.has(key)) cumulative += dateMap.get(key);
                points.push({ date: key, count: cumulative });
            }
            res.json({ points });
        }
    );
});

// ── 错误分析统计（多维） ────────────────────────────────
router.get('/error-stats', (req, res) => {
    const p1 = new Promise((resolve) => db.all(`SELECT error_type, COUNT(*) as count FROM user_error_log GROUP BY error_type ORDER BY count DESC`, [], (err, rows) => resolve(err ? [] : (rows || []))));
    const p2 = new Promise((resolve) => db.all(`SELECT DATE(created_at) as date, COUNT(*) as count FROM user_error_log WHERE created_at >= DATE('now', '-${ERROR_STATS_WINDOW_DAYS} days') GROUP BY DATE(created_at) ORDER BY date ASC`, [], (err, rows) => resolve(err ? [] : (rows || []))));
    const p3 = new Promise((resolve) => db.all(`SELECT tags, COUNT(*) as count FROM user_error_log WHERE tags IS NOT NULL AND tags != '' GROUP BY tags ORDER BY count DESC LIMIT 10`, [], (err, rows) => resolve(err ? [] : (rows || []))));
    const p4 = new Promise((resolve) => db.all(`SELECT e.problem_slug, e.error_type, e.error_detail, e.created_at, p.title FROM user_error_log e LEFT JOIN problems p ON p.slug = e.problem_slug ORDER BY e.created_at DESC LIMIT ${RECENT_ERRORS_LIMIT}`, [], (err, rows) => resolve(err ? [] : (rows || []))));
    const p5 = new Promise((resolve) => db.get(`SELECT COUNT(*) as total_errors, COUNT(DISTINCT problem_slug) as affected_problems, MAX(created_at) as last_error_at FROM user_error_log`, [], (err, row) => resolve(err ? {} : (row || {}))));

    Promise.all([p1, p2, p3, p4, p5]).then(([errorTypes, trend, tagErrors, recent, summary]) => {
        const tagMap = {};
        tagErrors.forEach(r => {
            (r.tags || '').split(',').map(t => t.trim()).filter(Boolean).forEach(t => { tagMap[t] = (tagMap[t] || 0) + r.count; });
        });
        res.json({
            error_types: errorTypes, trend,
            top_error_tags: Object.entries(tagMap).sort((a, b) => b[1] - a[1]).slice(0, TOP_ERROR_TAGS_LIMIT).map(([tag, count]) => ({ tag, count })),
            recent_errors: recent, summary,
        });
    });
});

// ── 热力图 ───────────────────────────────────────────────
router.get('/heatmap', (req, res) => {
    db.all(`SELECT DATE(created_at) as date, COUNT(*) as count FROM submissions GROUP BY DATE(created_at) ORDER BY date ASC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const map = {}; rows.forEach(r => map[r.date] = r.count);
        res.json(map);
    });
});

// ── Streak & 成就 ────────────────────────────────────────
router.get('/streak', (req, res) => {
    db.all(`SELECT DISTINCT DATE(completed_at) as date FROM user_progress WHERE status = 'solved' AND completed_at IS NOT NULL ORDER BY date DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const dates = rows.map(r => r.date);
        let streak = 0;
        const today = new Date();
        for (let i = 0; i < STREAK_MAX_DAYS; i++) {
            const d = new Date(today); d.setDate(d.getDate() - i);
            if (dates.includes(d.toISOString().slice(0, 10))) streak++;
            else if (i > 0) break;
        }
        const q = `SELECT (SELECT COUNT(*) FROM user_progress WHERE status = 'solved') as solved,
            (SELECT COUNT(DISTINCT language) FROM submissions WHERE status = 'Accepted') as langs,
            (SELECT COUNT(*) FROM user_progress WHERE status = 'solved' AND problem_id NOT IN (SELECT DISTINCT problem_id FROM hint_progress WHERE hint_index >= 0)) as noHint,
            (SELECT COUNT(*) FROM problem_best_times pbt JOIN problems p ON p.id = pbt.problem_id WHERE p.difficulty = '中等' AND pbt.best_seconds <= 600) as fastAC`;
        db.get(q, [], (e2, r) => {
            if (e2) return res.status(500).json({ error: e2.message });
            res.json({ streak, ...r });
        });
    });
});

module.exports = router;
