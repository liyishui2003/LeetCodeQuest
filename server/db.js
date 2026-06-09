/**
 * db.js — 数据库初始化 + 表迁移
 */
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const { DB_PATH_REL } = require('./constants');
const { TABLES, MIGRATIONS } = require('./ddl');

const dbPath = path.resolve(__dirname, DB_PATH_REL);
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('❌ Could not connect to database:', err.message);
    } else {
        console.log('✅ Connected to SQLite database');
        db.run(`DELETE FROM problem_hints WHERE id NOT IN (
          SELECT MIN(id) FROM problem_hints GROUP BY problem_id, order_index
        )`, (err) => {
            if (!err) console.log('✅ Hint 去重检查完成');
        });
    }
});

// ── 表创建 + 迁移（幂等，热启动安全） ────────────────
db.serialize(() => {
    TABLES.forEach(sql => db.run(sql, () => {}));
    MIGRATIONS.forEach(sql => db.run(sql, () => {}));
    db.run(`INSERT OR IGNORE INTO user_settings (id) VALUES (1)`);
});

module.exports = db;
