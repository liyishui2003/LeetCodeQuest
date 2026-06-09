/**
 * ddl.js — 共享 DDL 定义
 * db.js 和 init_db.js 共用此文件中的表创建语句。
 */
module.exports = {
    TABLES: [
        `CREATE TABLE IF NOT EXISTS problems (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            difficulty TEXT,
            tags TEXT DEFAULT '',
            examples_json TEXT,
            constraints_json TEXT,
            initial_code TEXT,
            position_x REAL DEFAULT 0,
            position_y REAL DEFAULT 0,
            source TEXT DEFAULT 'preset',
            question_id INTEGER
        )`,
        `CREATE TABLE IF NOT EXISTS problem_dependencies (
            problem_id INTEGER NOT NULL,
            prerequisite_id INTEGER NOT NULL,
            PRIMARY KEY (problem_id, prerequisite_id),
            FOREIGN KEY (problem_id) REFERENCES problems(id),
            FOREIGN KEY (prerequisite_id) REFERENCES problems(id)
        )`,
        `CREATE TABLE IF NOT EXISTS user_progress (
            problem_id INTEGER PRIMARY KEY,
            status TEXT DEFAULT 'unlocked',
            completed_at DATETIME,
            attempts INTEGER DEFAULT 0,
            FOREIGN KEY (problem_id) REFERENCES problems(id)
        )`,
        `CREATE TABLE IF NOT EXISTS problem_hints (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            problem_id INTEGER NOT NULL,
            order_index INTEGER NOT NULL,
            content TEXT NOT NULL,
            FOREIGN KEY (problem_id) REFERENCES problems(id)
        )`,
        `CREATE TABLE IF NOT EXISTS hint_progress (
            problem_id INTEGER PRIMARY KEY,
            hint_index INTEGER DEFAULT -1,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS submissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            problem_id INTEGER NOT NULL,
            code TEXT,
            language TEXT,
            status TEXT DEFAULT 'Pending',
            runtime_ms INTEGER,
            memory_kb INTEGER,
            error_message TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (problem_id) REFERENCES problems(id)
        )`,
        `CREATE TABLE IF NOT EXISTS problem_notes (
            problem_id INTEGER PRIMARY KEY,
            content TEXT DEFAULT '',
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS problem_best_times (
            problem_id INTEGER PRIMARY KEY,
            best_seconds INTEGER NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS user_error_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            problem_slug TEXT NOT NULL,
            error_type TEXT NOT NULL,
            error_detail TEXT,
            tags TEXT,
            created_at TEXT DEFAULT (datetime('now','localtime'))
        )`,
        `CREATE TABLE IF NOT EXISTS user_settings (
            id INTEGER PRIMARY KEY DEFAULT 1,
            nickname TEXT DEFAULT 'Player 1',
            avatar TEXT DEFAULT '🧑‍💻',
            grind_duration_minutes INTEGER DEFAULT 300,
            pomodoro_work_minutes INTEGER DEFAULT 25,
            pomodoro_break_minutes INTEGER DEFAULT 5,
            email TEXT DEFAULT '',
            smtp_auth_code TEXT DEFAULT '',
            reminder_enabled INTEGER DEFAULT 0,
            reminder_hour INTEGER DEFAULT 9,
            reminder_minute INTEGER DEFAULT 0,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS wrong_problems (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            problem_id INTEGER NOT NULL,
            submission_id INTEGER,
            error_type TEXT DEFAULT 'Wrong Answer',
            error_detail TEXT,
            retry_count INTEGER DEFAULT 0,
            last_retry_at DATETIME,
            resolved INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (problem_id) REFERENCES problems(id),
            FOREIGN KEY (submission_id) REFERENCES submissions(id)
        )`,
        `CREATE TABLE IF NOT EXISTS user_memory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            memory_type TEXT NOT NULL,
            memory_key TEXT NOT NULL,
            memory_value TEXT NOT NULL,
            confidence REAL DEFAULT 1.0,
            updated_at TEXT DEFAULT (datetime('now','localtime')),
            UNIQUE(memory_type, memory_key) ON CONFLICT REPLACE
        )`,
        `CREATE TABLE IF NOT EXISTS user_credentials (
            id INTEGER PRIMARY KEY DEFAULT 1,
            leetcode_cookie_enc TEXT DEFAULT '',
            leetcode_cookie_iv TEXT DEFAULT '',
            leetcode_cookie_tag TEXT DEFAULT '',
            leetcode_csrf_enc TEXT DEFAULT '',
            leetcode_csrf_iv TEXT DEFAULT '',
            leetcode_csrf_tag TEXT DEFAULT '',
            deepseek_api_key_enc TEXT DEFAULT '',
            deepseek_api_key_iv TEXT DEFAULT '',
            deepseek_api_key_tag TEXT DEFAULT '',
            daskscope_api_key_enc TEXT DEFAULT '',
            daskscope_api_key_iv TEXT DEFAULT '',
            daskscope_api_key_tag TEXT DEFAULT '',
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
    ],
    MIGRATIONS: [
        `ALTER TABLE problems ADD COLUMN source TEXT DEFAULT 'preset'`,
        `ALTER TABLE problems ADD COLUMN question_id INTEGER`,
        `ALTER TABLE user_settings ADD COLUMN email TEXT DEFAULT ''`,
        `ALTER TABLE user_settings ADD COLUMN smtp_auth_code TEXT DEFAULT ''`,
        `ALTER TABLE user_settings ADD COLUMN reminder_enabled INTEGER DEFAULT 0`,
        `ALTER TABLE user_settings ADD COLUMN reminder_hour INTEGER DEFAULT 9`,
        `ALTER TABLE user_settings ADD COLUMN reminder_minute INTEGER DEFAULT 0`,
        `ALTER TABLE user_credentials ADD COLUMN leetcode_cookie_enc TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN leetcode_cookie_iv TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN leetcode_cookie_tag TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN leetcode_csrf_enc TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN leetcode_csrf_iv TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN leetcode_csrf_tag TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN deepseek_api_key_enc TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN deepseek_api_key_iv TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN deepseek_api_key_tag TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN daskscope_api_key_enc TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN daskscope_api_key_iv TEXT DEFAULT ''`,
        `ALTER TABLE user_credentials ADD COLUMN daskscope_api_key_tag TEXT DEFAULT ''`,
    ],
};
