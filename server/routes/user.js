/**
 * user.js — 笔记、用户设置、凭证管理、头像、导入导出
 */
const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const lcClient = require('../lc-client');
const { AVATAR_MAX_BYTES, DEFAULT_SETTINGS, ALLOWED_SETTINGS_FIELDS, EXPORT_SUBMISSIONS_LIMIT, EXPORT_ERROR_LOG_LIMIT } = require('../constants');
const router = express.Router();

// ── 加密/解密工具（AES-256-GCM）─────────────────────────
const ALGORITHM = 'aes-256-gcm';
const SECRET_KEY = crypto.scryptSync(
    process.env.CREDENTIAL_ENCRYPT_KEY || 'leetcodequest-default-key-change-in-production',
    'salt', 32
);

function encrypt(text) {
    if (!text) return { encrypted: '', iv: '', tag: '' };
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, SECRET_KEY, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return { encrypted, iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex') };
}

function decrypt(encrypted, ivHex, tagHex) {
    if (!encrypted || !ivHex) return '';
    try {
        const decipher = crypto.createDecipheriv(ALGORITHM, SECRET_KEY, Buffer.from(ivHex, 'hex'));
        decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch { return ''; }
}

function getCredentials() {
    return new Promise((resolve) => {
        db.get(`SELECT * FROM user_credentials WHERE id = 1`, [], (err, row) => {
            if (err || !row) resolve({ leetcode_cookie: '', leetcode_csrf: '', deepseek_api_key: '', daskscope_api_key: '' });
            else resolve({
                leetcode_cookie: decrypt(row.leetcode_cookie_enc, row.leetcode_cookie_iv, row.leetcode_cookie_tag),
                leetcode_csrf: decrypt(row.leetcode_csrf_enc, row.leetcode_csrf_iv, row.leetcode_csrf_tag),
                deepseek_api_key: decrypt(row.deepseek_api_key_enc, row.deepseek_api_key_iv, row.deepseek_api_key_tag),
                daskscope_api_key: decrypt(row.daskscope_api_key_enc, row.daskscope_api_key_iv, row.daskscope_api_key_tag),
            });
        });
    });
}

function saveCredentials(creds) {
    return new Promise((resolve, reject) => {
        const fields = {};
        const vals = [];
        for (const [key, value] of Object.entries(creds)) {
            if (value === undefined) continue;
            const { encrypted, iv, tag } = encrypt(value);
            fields[`${key}_enc`] = encrypted;
            fields[`${key}_iv`] = iv;
            fields[`${key}_tag`] = tag;
        }
        const setClause = Object.keys(fields).map(k => `${k} = ?`).join(', ');
        vals.push(...Object.values(fields));
        db.run(`INSERT OR REPLACE INTO user_credentials (id, ${Object.keys(fields).join(', ')}, updated_at) VALUES (1, ${Object.keys(fields).map(() => '?').join(', ')}, CURRENT_TIMESTAMP)`,
            vals, (err) => err ? reject(err) : resolve());
    });
}

// ── 笔记 CRUD ─────────────────────────────────────────
router.get('/notes', (req, res) => {
    db.all(`SELECT pn.*, p.title, p.slug, p.difficulty FROM problem_notes pn JOIN problems p ON p.id = pn.problem_id ORDER BY pn.updated_at DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message }); res.json(rows);
    });
});

router.get('/notes/:problemId', (req, res) => {
    db.get(`SELECT * FROM problem_notes WHERE problem_id = ?`, [req.params.problemId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message }); res.json(row || { content: '' });
    });
});

router.post('/notes/:problemId', (req, res) => {
    db.run(`INSERT OR REPLACE INTO problem_notes (problem_id, content, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)`, [req.params.problemId, req.body.content || ''], (err) => {
        if (err) return res.status(500).json({ error: err.message }); res.json({ success: true });
    });
});

router.put('/notes/:id', (req, res) => {
    db.run(`UPDATE problem_notes SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE problem_id = ?`, [req.body.content || '', req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message }); res.json({ success: true });
    });
});

router.delete('/notes/:id', (req, res) => {
    db.run(`DELETE FROM problem_notes WHERE problem_id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message }); res.json({ success: true });
    });
});

// ── 用户设置 ─────────────────────────────────────────────
router.get('/user-settings', (req, res) => {
    db.get(`SELECT * FROM user_settings WHERE id = 1`, [], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row || { ...DEFAULT_SETTINGS });
    });
});

router.post('/user-settings', (req, res) => {
    const fields = req.body;
    if (!fields || !Object.keys(fields).length) return res.status(400).json({ error: '请提供至少一个字段' });
    const allowed = ALLOWED_SETTINGS_FIELDS;
    const sets = []; const vals = [];
    for (const key of allowed) {
        if (fields[key] !== undefined) {
            sets.push(`${key} = ?`);
            vals.push(key === 'reminder_enabled' ? (fields[key] ? 1 : 0) : fields[key]);
        }
    }
    if (!sets.length) return res.status(400).json({ error: '未提供有效字段' });
    sets.push(`updated_at = CURRENT_TIMESTAMP`);
    db.run(`UPDATE user_settings SET ${sets.join(', ')} WHERE id = 1`, vals, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        db.get(`SELECT * FROM user_settings WHERE id = 1`, [], (e2, row) => {
            if (e2) return res.status(500).json({ error: e2.message });
            // 通知 email 模块重新调度（通过全局事件，或直接调用）
            const { rescheduleReminder } = require('./email');
            if (typeof rescheduleReminder === 'function') rescheduleReminder(row);
            res.json(row || fields);
        });
    });
});

// ── 凭证管理（加密存储于 SQLite）─────────────────────────
router.get('/credentials', async (req, res) => {
    try {
        const creds = await getCredentials();
        res.json({
            has_cookie: creds.leetcode_cookie.length > 10,
            has_csrf: creds.leetcode_csrf.length > 5,
            has_api_key: creds.deepseek_api_key.length > 5,
            cookie_preview: creds.leetcode_cookie ? creds.leetcode_cookie.slice(0, 30) + '...' : '（未配置）',
            api_key_preview: creds.deepseek_api_key ? creds.deepseek_api_key.slice(0, 8) + '****' : '（未配置）',
        });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/credentials', async (req, res) => {
    let { leetcode_cookie, leetcode_csrf, deepseek_api_key } = req.body;
    if (!leetcode_cookie && !leetcode_csrf && !deepseek_api_key) return res.status(400).json({ error: '至少提供一个字段' });
    try {
        const creds = await getCredentials();
        if (leetcode_cookie) {
            creds.leetcode_cookie = leetcode_cookie;
            const match = leetcode_cookie.match(/csrftoken=([^;]+)/);
            if (match) { creds.leetcode_csrf = match[1].trim(); leetcode_csrf = match[1].trim(); }
        }
        if (leetcode_csrf) creds.leetcode_csrf = leetcode_csrf;
        if (deepseek_api_key) creds.deepseek_api_key = deepseek_api_key;
        await saveCredentials(creds);
        // 更新运行时状态
        if (leetcode_cookie) {
            lcClient.defaults.headers['Cookie'] = leetcode_cookie;
            process.env.LEETCODE_COOKIE = leetcode_cookie;
        }
        if (leetcode_csrf) {
            lcClient.defaults.headers['x-csrftoken'] = leetcode_csrf;
            process.env.LEETCODE_CSRF_TOKEN = leetcode_csrf;
        }
        if (deepseek_api_key) process.env.DEEPSEEK_API_KEY = deepseek_api_key;
        res.json({ ok: true, message: '凭证已保存，立即生效' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── 头像上传 ─────────────────────────────────────────────
router.post('/avatar-upload', (req, res) => {
    const { dataUrl } = req.body;
    if (!dataUrl?.startsWith('data:image/')) return res.status(400).json({ error: '请提供有效的图片 dataUrl' });
    if (dataUrl.length > AVATAR_MAX_BYTES) return res.status(400).json({ error: '图片过大' });
    db.run(`UPDATE user_settings SET avatar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`, [dataUrl], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

// ── 导入数据 ─────────────────────────────────────────────
router.post('/import', async (req, res) => {
    const data = req.body;
    if (!data?.version) return res.status(400).json({ error: '无效的导入文件' });
    const report = { restored: {}, errors: [] };

    const _run = (sql, params) => new Promise((resolve, reject) =>
        db.run(sql, params, (e) => e ? reject(e) : resolve()));

    const _get = (sql, params) => new Promise((resolve, reject) =>
        db.get(sql, params, (e, r) => e ? reject(e) : resolve(r)));

    try {
        if (data.user_settings?.length) {
            const s = data.user_settings[0];
            await _run(`UPDATE user_settings SET nickname = COALESCE(?, nickname), avatar = COALESCE(?, avatar), grind_duration_minutes = COALESCE(?, grind_duration_minutes), pomodoro_work_minutes = COALESCE(?, pomodoro_work_minutes), pomodoro_break_minutes = COALESCE(?, pomodoro_break_minutes), updated_at = CURRENT_TIMESTAMP WHERE id = 1`,
                [s.nickname || null, s.avatar || null, s.grind_duration_minutes || null, s.pomodoro_work_minutes || null, s.pomodoro_break_minutes || null]);
            report.restored.user_settings = 1;
        }
        if (Array.isArray(data.user_progress)) {
            for (const row of data.user_progress) {
                const prob = await _get(`SELECT id FROM problems WHERE slug = ?`, [row.slug]);
                if (!prob) continue;
                await _run(`INSERT OR REPLACE INTO user_progress (problem_id, status, completed_at, attempts) VALUES (?, ?, ?, ?)`,
                    [prob.id, row.status || 'unlocked', row.completed_at || null, row.attempts || 0]);
            }
            report.restored.user_progress = data.user_progress.length;
        }
        if (Array.isArray(data.user_memory)) {
            for (const row of data.user_memory) {
                await _run(`INSERT OR REPLACE INTO user_memory (memory_type, memory_key, memory_value, confidence, updated_at) VALUES (?, ?, ?, ?, ?)`,
                    [row.memory_type, row.memory_key, row.memory_value, row.confidence || 1.0, row.updated_at || null]);
            }
            report.restored.user_memory = data.user_memory.length;
        }
        if (Array.isArray(data.user_error_log)) {
            for (const row of data.user_error_log) {
                await _run(`INSERT INTO user_error_log (problem_slug, error_type, error_detail, tags, created_at) VALUES (?, ?, ?, ?, ?)`,
                    [row.problem_slug, row.error_type, row.error_detail || '', row.tags || '', row.created_at || null]);
            }
            report.restored.user_error_log = data.user_error_log.length;
        }
        if (Array.isArray(data.problems)) {
            let imported = 0;
            for (const p of data.problems) {
                const existing = await _get(`SELECT id FROM problems WHERE slug = ?`, [p.slug]);
                if (existing) continue;
                await _run(`INSERT INTO problems (slug, title, difficulty, tags) VALUES (?, ?, ?, ?)`, [p.slug, p.title, p.difficulty || '', p.tags || '']);
                imported++;
            }
            report.restored.problems_imported = imported;
        }
    } catch (e) { report.errors.push(e.message); }
    res.json({ message: '数据还原完成', report, errors: report.errors.length ? report.errors : undefined });
});

// ── 导出数据 ─────────────────────────────────────────────
router.get('/export', (req, res) => {
    const exportData = {};
    const queries = [
        ['problems', `SELECT id, slug, title, difficulty, tags FROM problems ORDER BY id`],
        ['user_progress', `SELECT p.slug, p.title, up.status, up.completed_at, up.attempts FROM user_progress up JOIN problems p ON p.id = up.problem_id ORDER BY up.problem_id`],
        ['submissions', `SELECT p.slug, s.language, s.status, s.runtime_ms, s.error_message, s.created_at FROM submissions s JOIN problems p ON p.id = s.problem_id ORDER BY s.created_at DESC LIMIT ${EXPORT_SUBMISSIONS_LIMIT}`],
        ['user_memory', `SELECT memory_type, memory_key, memory_value, confidence, updated_at FROM user_memory ORDER BY memory_type, memory_key`],
        ['user_error_log', `SELECT problem_slug, error_type, error_detail, tags, created_at FROM user_error_log ORDER BY created_at DESC LIMIT ${EXPORT_ERROR_LOG_LIMIT}`],
        ['user_settings', `SELECT nickname, avatar, grind_duration_minutes, pomodoro_work_minutes, pomodoro_break_minutes, email FROM user_settings WHERE id = 1`],
    ];
    let pending = queries.length;
    let hasError = false;
    queries.forEach(([key, sql]) => {
        db.all(sql, [], (err, rows) => {
            if (hasError) return;
            if (err) { hasError = true; return res.status(500).json({ error: `查询 ${key} 失败: ${err.message}` }); }
            exportData[key] = rows;
            if (--pending === 0) {
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename="leetcodequest_export_${new Date().toISOString().slice(0, 10)}.json"`);
                res.json({ exported_at: new Date().toISOString(), version: '1.0', ...exportData });
            }
        });
    });
});

module.exports = router;
