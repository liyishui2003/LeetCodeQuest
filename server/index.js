/**
 * index.js — 应用入口
 * 职责：加载配置、挂载中间件、注册路由、启动服务器
 */
require('dotenv').config({ path: __dirname + '/.env' });
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { PORT, BODY_PARSER_LIMIT, STARTUP_DELAY } = require('./constants');

// ── DB 初始化（引入即建表） ──────────────────────────
require('./db');

// ── 路由模块 ──────────────────────────────────────────
const analyticsRouter = require('./routes/analytics');
const problemsRouter   = require('./routes/problems');
const submissionsRouter = require('./routes/submissions');
const aiRouter          = require('./routes/ai');
const emailRouter       = require('./routes/email');
const userRouter        = require('./routes/user');

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: BODY_PARSER_LIMIT }));

// 所有 API 路由统一挂载到 /api
app.use('/api', analyticsRouter);
app.use('/api', problemsRouter);
app.use('/api', submissionsRouter);
app.use('/api', aiRouter);
app.use('/api', emailRouter);
app.use('/api', userRouter);

// ── 启动服务器 ──────────────────────────────────────────
const db = require('./db');
app.listen(PORT, '127.0.0.1', () => {
    console.log(`✅ Server running on http://127.0.0.1:${PORT}`);
    setTimeout(() => {
        db.get(`SELECT * FROM user_settings WHERE id = 1`, [], (err, row) => {
            if (!err && row) {
                try {
                    const { rescheduleReminder } = require('./routes/email');
                    if (typeof rescheduleReminder === 'function') rescheduleReminder(row);
                } catch (e) { /* email 模块可能未完整加载 */ }
            }
        });
    }, STARTUP_DELAY);
});
