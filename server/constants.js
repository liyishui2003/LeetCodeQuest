/**
 * constants.js — 全局常量定义
 * 所有硬编码的魔法数字、状态列表、URL 集中在此，其他模块从此 import。
 */
module.exports = {
    // ── 服务器 ────────────────────────────────────────────────
    PORT: parseInt(process.env.PORT, 10) || 4000,
    AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
    LEETCODE_BASE_URL: process.env.LEETCODE_BASE_URL || 'https://leetcode.cn',
    SMTP_HOST: process.env.SMTP_HOST || 'smtp.qq.com',
    SMTP_PORT: parseInt(process.env.SMTP_PORT, 10) || 465,
    DB_PATH_REL: process.env.DB_PATH || 'leetcode.db',

    // ── 超时（ms） ────────────────────────────────────────────
    REVIEW_TIMEOUT: 300000,      // 复盘报告 SSE 超时
    AI_REQUEST_TIMEOUT: 90000,   // AI 分析/对话超时
    HEALTH_CHECK_TIMEOUT: 3000,  // 健康检查超时
    TOOL_RUN_TIMEOUT: 10000,     // 工具执行超时
    SESSION_TIMEOUT: 5000,       // 会话管理超时
    STARTUP_DELAY: 1000,         // 启动后初始化延迟
    HTTP_SHORT_TIMEOUT: 3,       // memory.py HTTP 短超时（秒）

    // ── 数据限制 ─────────────────────────────────────────────
    IMPORT_MAX_COUNT: 50,        // 单次最多导入题数
    EXPORT_SUBMISSIONS_LIMIT: 500,
    EXPORT_ERROR_LOG_LIMIT: 200,
    ERROR_DETAIL_MAX_LENGTH: 200,
    TOP_ERROR_TAGS_LIMIT: 8,
    TOP_ERROR_PATTERNS_LIMIT: 5,
    RECENT_ERRORS_LIMIT: 20,
    BODY_PARSER_LIMIT: '5mb',
    AVATAR_MAX_BYTES: 400000,
    STREAK_MAX_DAYS: 365,
    ERROR_STATS_WINDOW_DAYS: 30,
    ERROR_TREND_LIMIT: 10,
    SAME_TAG_ERRORS_LIMIT: 10,
    SAME_TAG_ERRORS_SHOW: 5,
    HELP_HINT_DAYS_WARN: 30,     // 记忆超过 30 天警告
    HELP_HINT_DAYS_NOTE: 7,      // 记忆超过 7 天提示
    MEMORY_INDEX_MAX_TOKENS: 200,

    // ── 默认用户设置 ─────────────────────────────────────────
    DEFAULT_SETTINGS: {
        nickname: 'Player 1',
        avatar: '🧑‍💻',
        grind_duration_minutes: 300,
        pomodoro_work_minutes: 25,
        pomodoro_break_minutes: 5,
        email: '',
        smtp_auth_code: '',
        reminder_enabled: 0,
        reminder_hour: 9,
        reminder_minute: 0,
    },

    // ── 非 AC 状态列表 ──────────────────────────────────────
    NON_AC_STATUSES: [
        'Wrong Answer', 'Time Limit Exceeded', 'Runtime Error',
        'Memory Limit Exceeded', 'Compile Error', 'Output Limit Exceeded',
    ],

    // ── 内存类型 ────────────────────────────────────────────
    MEMORY_TYPES: ['habit', 'error_pattern', 'mastery'],

    // ── 正则 ────────────────────────────────────────────────
    QQ_EMAIL_REGEX: /^\d+@qq\.com$/,
    DEFAULT_REMINDER_HOUR: 9,
    DEFAULT_REMINDER_MINUTE: 0,

    // ── 用户设置允许字段 ────────────────────────────────────
    ALLOWED_SETTINGS_FIELDS: [
        'nickname', 'avatar', 'grind_duration_minutes', 'pomodoro_work_minutes',
        'pomodoro_break_minutes', 'email', 'smtp_auth_code', 'reminder_enabled',
        'reminder_hour', 'reminder_minute',
    ],
};
