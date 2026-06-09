CREATE TABLE user_progress (
  problem_id INTEGER PRIMARY KEY,
  status TEXT DEFAULT 'unlocked',  -- 'locked', 'unlocked', 'solved'
  best_time INTEGER,                -- 最佳用时（秒）
  solved_at DATETIME                -- 解决时间
);

CREATE TABLE hint_progress (
  problem_id INTEGER PRIMARY KEY,
  hint_index INTEGER DEFAULT 0,     -- 当前Hint索引
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE submit_count (
  problem_id INTEGER PRIMARY KEY,
  count INTEGER DEFAULT 0,          -- 提交次数
  last_submit_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE submit_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_id INTEGER,
  code TEXT,                        -- 提交的代码
  language TEXT,                    -- 编程语言
  result TEXT,                      -- 'method_wrong', 'code_wrong', 'accepted'
  feedback TEXT,                    -- AI反馈
  comments TEXT,                    -- JSON格式存储的注释列表
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE problem_timing (
  problem_id INTEGER PRIMARY KEY,
  start_time INTEGER,               -- Unix timestamp (毫秒)
  end_time INTEGER,                 -- Unix timestamp (毫秒)
  total_seconds INTEGER             -- 总用时（秒）
);

-- RAG Step 2: 用户错误记忆持久化
CREATE TABLE IF NOT EXISTS user_error_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_slug TEXT NOT NULL,
  error_type   TEXT NOT NULL,   -- WrongAnswer / TimeLimitExceeded / RuntimeError / etc.
  error_detail TEXT,            -- 具体错误信息（截断到200字）
  tags         TEXT,            -- 题目标签，用于跨题类型分析
  created_at   TEXT DEFAULT (datetime('now','localtime'))
);

-- MemoryIndex: 用户学习画像持久化（对应 ClaudeCode 的分层记忆架构）
-- memory_type 取值：
--   'habit'         — 用户习惯（偏好语言、解题风格）
--   'error_pattern' — 错误模式（跨题目的反复错误类型）
--   'mastery'       — 已掌握知识点（近期成功题目的归纳）
CREATE TABLE IF NOT EXISTS user_memory (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  memory_type  TEXT NOT NULL,    -- 'habit' | 'error_pattern' | 'mastery'
  memory_key   TEXT NOT NULL,    -- 同类型内的唯一标识，如 'preferred_lang', 'weak_tag'
  memory_value TEXT NOT NULL,    -- JSON 字符串，存结构化内容
  confidence   REAL DEFAULT 1.0, -- 置信度 0-1，随时间衰减（对应 ClaudeCode Memory Freshness）
  updated_at   TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(memory_type, memory_key) ON CONFLICT REPLACE
);
