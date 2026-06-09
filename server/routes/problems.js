/**
 * problems.js — 题目地图、详情、提示、自定义题目管理
 */
const express = require('express');
const db = require('../db');
const lcClient = require('../lc-client');
const { IMPORT_MAX_COUNT } = require('../constants');
const GQL = require('../graphql-queries');
const router = express.Router();

// ── 共享地图构建逻辑 ─────────────────────────────────────
function _buildMapResponse(problems, dependencies) {
    const depMap = {};
    dependencies.forEach(d => {
        if (!depMap[d.problem_id]) depMap[d.problem_id] = [];
        depMap[d.problem_id].push(d.prerequisite_id);
    });
    const nodes = problems.map(problem => {
        let status = problem.user_status || 'locked';
        if (status === 'solved') return { ...problem, status };
        const prerequisites = depMap[problem.id] || [];
        if (prerequisites.length === 0 || prerequisites.every(preId => problems.find(p => p.id === preId)?.user_status === 'solved'))
            status = 'unlocked';
        return { ...problem, status };
    });
    return {
        nodes: nodes.map(n => ({ id: n.id, slug: n.slug, title: n.title, difficulty: n.difficulty, ...(n.tags ? { tags: n.tags } : {}), status: n.status, position: { x: n.position_x, y: n.position_y } })),
        edges: dependencies.map(d => ({ source: d.prerequisite_id, target: d.problem_id })),
    };
}

// ── 题目地图（拓扑关系） ───────────────────────────────
router.get('/problems/map', (req, res) => {
    const sqlProblems = `SELECT p.*, up.status as user_status FROM problems p LEFT JOIN user_progress up ON p.id = up.problem_id`;
    db.all(sqlProblems, [], (err, problems) => {
        if (err) return res.status(500).json({ error: err.message });
        db.all(`SELECT * FROM problem_dependencies`, [], (err, dependencies) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(_buildMapResponse(problems, dependencies));
        });
    });
});

// ── 按 Tag 筛选题目地图 ────────────────────────────────
router.get('/problems/map/by-tag', (req, res) => {
    const { tag } = req.query;
    let sqlProblems = `SELECT p.*, up.status as user_status FROM problems p LEFT JOIN user_progress up ON p.id = up.problem_id`;
    let params = [];
    const _TAG_FILTERS = {
        '__user_all__': { clause: ` WHERE p.source = 'user'`, params: [] },
        'all': { clause: '', params: [] },
    };
    const filter = _TAG_FILTERS[tag] || (tag ? { clause: ` WHERE p.tags LIKE ?`, params: [`%${tag}%`] } : { clause: '', params: [] });
    sqlProblems += filter.clause;
    params.push(...filter.params);
    db.all(sqlProblems, params, (err, problems) => {
        if (err) return res.status(500).json({ error: err.message });
        const ids = problems.map(p => p.id);
        const placeholders = ids.map(() => '?').join(',') || '?';
        const allParams = [...ids, ...ids];
        db.all(`SELECT * FROM problem_dependencies WHERE problem_id IN (${placeholders}) AND prerequisite_id IN (${placeholders})`, allParams, (err, dependencies) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(_buildMapResponse(problems, dependencies));
        });
    });
});

// ── 标签列表 ────────────────────────────────────────────
router.get('/tags', (req, res) => {
    db.all(`SELECT DISTINCT tags FROM problems WHERE tags IS NOT NULL AND tags != ''`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const tagSet = new Set();
        rows.forEach(r => { if (r.tags) r.tags.split(',').forEach(t => tagSet.add(t.trim())); });
        res.json([...tagSet].sort());
    });
});

// ── 题目详情 ─────────────────────────────────────────────
router.get('/problems/:slug', (req, res) => {
    const { slug } = req.params;
    db.get(`SELECT * FROM problems WHERE slug = ?`, [slug], (err, problem) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!problem) return res.status(404).json({ error: 'Problem not found' });
        db.get(`SELECT hint_index FROM hint_progress WHERE problem_id = ?`, [problem.id], (err, progress) => {
            const currentHintIndex = progress ? progress.hint_index : -1;
            db.all(`SELECT content, order_index FROM problem_hints WHERE problem_id = ? ORDER BY order_index ASC`, [problem.id], (err, hints) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({
                    id: problem.id, slug: problem.slug, title: problem.title,
                    description: problem.description,
                    examples: JSON.parse(problem.examples_json || '[]'),
                    constraints: JSON.parse(problem.constraints_json || '[]'),
                    initialCode: problem.initial_code,
                    unlockedHints: hints.filter(h => h.order_index <= currentHintIndex).map(h => h.content),
                    hasMoreHints: hints.length > (currentHintIndex + 1)
                });
            });
        });
    });
});

// ── 标记完成 ─────────────────────────────────────────────
router.post('/problems/:id/complete', (req, res) => {
    db.run(`INSERT OR REPLACE INTO user_progress (problem_id, status, completed_at) VALUES (?, 'solved', CURRENT_TIMESTAMP)`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

// ── 解锁提示 ─────────────────────────────────────────────
router.post('/problems/:id/hint/unlock', (req, res) => {
    const { id } = req.params;
    db.get(`SELECT hint_index FROM hint_progress WHERE problem_id = ?`, [id], (err, row) => {
        const nextIndex = (row ? row.hint_index : -1) + 1;
        db.get(`SELECT content FROM problem_hints WHERE problem_id = ? AND order_index = ?`, [id, nextIndex], (err, hint) => {
            if (!hint) return res.json({ success: false, message: "No more hints" });
            db.run(`INSERT OR REPLACE INTO hint_progress (problem_id, hint_index, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)`, [id, nextIndex], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ success: true, newHint: hint.content });
            });
        });
    });
});

// ── 最佳时间 ─────────────────────────────────────────────
router.post('/problems/:id/best-time', (req, res) => {
    const { seconds } = req.body;
    db.run(`INSERT INTO problem_best_times (problem_id, best_seconds) VALUES (?, ?) ON CONFLICT(problem_id) DO UPDATE SET best_seconds = MIN(best_seconds, ?), updated_at = CURRENT_TIMESTAMP`,
        [req.params.id, seconds, seconds], (err) => { if (err) return res.status(500).json({ error: err.message }); res.json({ success: true }); });
});

router.get('/problems/:id/best-time', (req, res) => {
    db.get(`SELECT best_seconds FROM problem_best_times WHERE problem_id = ?`, [req.params.id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row || { best_seconds: null });
    });
});

// ── 用户自定义题目 ───────────────────────────────────────
router.get('/problems/user-list', (req, res) => {
    db.all(`SELECT p.id, p.slug, p.title, p.difficulty, p.tags, p.source, COALESCE(up.status, 'unlocked') as status FROM problems p LEFT JOIN user_progress up ON p.id = up.problem_id WHERE p.source = 'user' ORDER BY p.id ASC`,
        [], (err, rows) => { if (err) return res.status(500).json({ error: err.message }); res.json(rows); });
});

router.delete('/problems/user/:id', (req, res) => {
    const { id } = req.params;
    db.get(`SELECT id, source FROM problems WHERE id = ?`, [id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: '题目不存在' });
        if (row.source !== 'user') return res.status(403).json({ error: '官方预设题目不允许删除' });
        db.serialize(() => {
            db.run(`DELETE FROM problem_dependencies WHERE problem_id = ? OR prerequisite_id = ?`, [id, id]);
            db.run(`DELETE FROM user_progress WHERE problem_id = ?`, [id]);
            db.run(`DELETE FROM problems WHERE id = ?`, [id], (err2) => { if (err2) return res.status(500).json({ error: err2.message }); res.json({ success: true }); });
        });
    });
});

router.patch('/problems/user/:id', (req, res) => {
    const { id } = req.params;
    const { tags, title } = req.body;
    if (!tags && !title) return res.status(400).json({ error: '至少提供 tags 或 title' });
    db.get(`SELECT id, source FROM problems WHERE id = ?`, [id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: '题目不存在' });
        if (row.source !== 'user') return res.status(403).json({ error: '官方预设题目不允许直接修改' });
        const fields = []; const params = [];
        if (tags !== undefined) { fields.push('tags = ?'); params.push(tags); }
        if (title !== undefined) { fields.push('title = ?'); params.push(title); }
        params.push(id);
        db.run(`UPDATE problems SET ${fields.join(', ')} WHERE id = ?`, params, (err2) => { if (err2) return res.status(500).json({ error: err2.message }); res.json({ success: true }); });
    });
});

router.post('/problems/user/dependency', (req, res) => {
    const { problem_id, prerequisite_id, action } = req.body;
    if (!problem_id || !prerequisite_id || !action) return res.status(400).json({ error: '缺少参数' });
    if (problem_id === prerequisite_id) return res.status(400).json({ error: '题目不能依赖自身' });
    if (action === 'add') {
        db.run(`INSERT OR IGNORE INTO problem_dependencies (problem_id, prerequisite_id) VALUES (?, ?)`, [problem_id, prerequisite_id], (err) => {
            if (err) return res.status(500).json({ error: err.message }); res.json({ success: true });
        });
    } else if (action === 'remove') {
        db.run(`DELETE FROM problem_dependencies WHERE problem_id = ? AND prerequisite_id = ?`, [problem_id, prerequisite_id], (err) => {
            if (err) return res.status(500).json({ error: err.message }); res.json({ success: true });
        });
    } else res.status(400).json({ error: 'action 只能是 add 或 remove' });
});

// ── 批量导入自定义题目 ──────────────────────────────────
router.post('/problems/import', async (req, res) => {
    const { problemIds } = req.body;
    if (!Array.isArray(problemIds) || problemIds.length === 0) return res.status(400).json({ error: '请提供 problemIds 数组' });
    if (problemIds.length > IMPORT_MAX_COUNT) return res.status(400).json({ error: `单次最多导入 ${IMPORT_MAX_COUNT} 道题目` });

    const results = { success: [], failed: [], skipped: [] };
    for (const pid of problemIds) {
        const numId = parseInt(pid);
        if (!numId || numId <= 0) { results.failed.push({ id: pid, reason: '无效 ID' }); continue; }
        try {
            const listResp = await lcClient.post('/graphql/', {
                query: GQL.PROBLEM_SET_LIST,
                variables: { categorySlug: '', limit: 1, skip: 0, filters: { searchKeywords: String(numId) } }
            });
            const q = (listResp.data?.data?.problemsetQuestionList?.questions || []).find(q => String(q.frontendQuestionId) === String(numId));
            if (!q) { results.failed.push({ id: numId, reason: '在 LeetCode CN 未找到该题目' }); continue; }

            const slug = q.titleSlug;
            const existing = await new Promise((resolve, reject) => db.get(`SELECT id FROM problems WHERE slug = ?`, [slug], (err, row) => err ? reject(err) : resolve(row)));
            if (existing) { results.skipped.push({ id: numId, slug, title: q.title, reason: '已存在' }); continue; }

            const detailResp = await lcClient.post('/graphql/', {
                query: GQL.QUESTION_DATA,
                variables: { titleSlug: slug }
            });
            const detail = detailResp.data?.data?.question;
            if (!detail) { results.failed.push({ id: numId, slug, reason: 'GraphQL 返回空' }); continue; }

            const tags = (detail.topicTags || []).map(t => t.name).join(',');
            const pythonCode = (detail.codeSnippets || []).find(s => s.langSlug === 'python3');
            const maxPos = await new Promise((resolve, reject) => db.get(`SELECT MAX(position_y) as max_y FROM problems`, [], (err, row) => err ? reject(err) : resolve(row?.max_y || 0)));
            await new Promise((resolve, reject) => db.run(
                `INSERT INTO problems (slug, title, description, difficulty, tags, examples_json, constraints_json, initial_code, position_x, position_y, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user')`,
                [slug, detail.title, detail.content || '', detail.difficulty || q.difficulty || '', tags,
                    JSON.stringify((detail.exampleTestcases || '').split('\n').map(s => s.trim()).filter(Boolean)), '[]',
                    pythonCode ? pythonCode.code : '# 请在此处实现你的解法\n', Math.random() * 400, maxPos + 150],
                function (err) { if (err) reject(err); else resolve(); }
            ));
            const newProblem = await new Promise((resolve, reject) => db.get(`SELECT id FROM problems WHERE slug = ?`, [slug], (err, row) => err ? reject(err) : resolve(row)));
            if (newProblem) db.run(`INSERT OR IGNORE INTO user_progress (problem_id, status) VALUES (?, 'unlocked')`, [newProblem.id]);
            results.success.push({ id: numId, slug, title: detail.title });
        } catch (err) { results.failed.push({ id: pid, reason: err.message }); }
    }
    res.json({ message: `导入完成：成功 ${results.success.length} 题，跳过 ${results.skipped.length} 题，失败 ${results.failed.length} 题`, ...results });
});

module.exports = router;
