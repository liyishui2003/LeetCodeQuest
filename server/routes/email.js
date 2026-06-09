/**
 * email.js — 邮件提醒（QQ 邮箱 SMTP + node-cron）
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const cron = require('node-cron');
const db = require('../db');
const { SMTP_HOST, SMTP_PORT, DEFAULT_SETTINGS, QQ_EMAIL_REGEX, DEFAULT_REMINDER_HOUR, DEFAULT_REMINDER_MINUTE } = require('../constants');
const router = express.Router();

let reminderJob = null;

function createTransporter(email, authCode) {
    return nodemailer.createTransport({
        host: SMTP_HOST, port: SMTP_PORT, secure: true,
        auth: { user: email, pass: authCode },
    });
}

const _EMAIL_TEMPLATE = fs.readFileSync(path.join(__dirname, '..', 'templates', 'reminder-email.html'), 'utf-8');

async function buildReminderEmail(toEmail) {
    return new Promise((resolve) => {
        db.get(`SELECT (SELECT COUNT(CASE WHEN status='solved' THEN 1 END) FROM user_progress) as solved_total,
                       (SELECT COUNT(*) FROM wrong_problems WHERE resolved=0) as wrong_count`,
            [], (err, stats) => {
                const solved = stats?.solved_total || 0;
                const wrong = stats?.wrong_count || 0;
                const now = new Date();
                const dateStr = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
                resolve({
                    subject: `📅 LeetCodeQuest 每日刷题提醒 - ${dateStr}`,
                    html: _EMAIL_TEMPLATE
                        .replace('{{solved}}', String(solved))
                        .replace('{{wrong}}', String(wrong))
                        .replace('{{wrongColor}}', wrong > 0 ? '#e53e3e' : '#38a169')
                        .replace('{{dateStr}}', dateStr),
                });
            });
    });
}

function rescheduleReminder(settings) {
    if (reminderJob) { reminderJob.stop(); reminderJob = null; }
    if (!settings?.reminder_enabled || !settings.email || !settings.smtp_auth_code) return;
    const h = parseInt(settings.reminder_hour, 10) || DEFAULT_REMINDER_HOUR;
    const m = parseInt(settings.reminder_minute, 10) || DEFAULT_REMINDER_MINUTE;
    console.log(`⏰ 邮件提醒已设置：每天 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} 发送至 ${settings.email}`);
    reminderJob = cron.schedule(`${m} ${h} * * *`, async () => {
        console.log(`📧 [${new Date().toLocaleString()}] 发送每日提醒邮件`);
        try {
            const transporter = createTransporter(settings.email, settings.smtp_auth_code);
            const { subject, html } = await buildReminderEmail(settings.email);
            await transporter.sendMail({ from: `"LeetCodeQuest" <${settings.email}>`, to: settings.email, subject, html });
            console.log(`✅ 提醒邮件已发送`);
        } catch (err) { console.error(`❌ 提醒邮件发送失败:`, err.message); }
    }, { timezone: 'Asia/Shanghai' });
}

// ── 测试邮件 API ─────────────────────────────────────────
router.post('/email/test', async (req, res) => {
    const { email, smtp_auth_code } = req.body;
    if (!email || !smtp_auth_code) return res.status(400).json({ error: '请填写 QQ 邮箱地址和授权码' });
    if (!QQ_EMAIL_REGEX.test(email)) return res.status(400).json({ error: '目前仅支持 QQ 邮箱' });
    try {
        const transporter = createTransporter(email, smtp_auth_code);
        const { subject, html } = await buildReminderEmail(email);
        await transporter.sendMail({ from: `"LeetCodeQuest" <${email}>`, to: email, subject: `[测试] ${subject}`, html });
        res.json({ success: true, message: '✅ 测试邮件发送成功！' });
    } catch (err) { res.status(500).json({ error: `发送失败：${err.message}` }); }
});

module.exports = router;
module.exports.rescheduleReminder = rescheduleReminder;
