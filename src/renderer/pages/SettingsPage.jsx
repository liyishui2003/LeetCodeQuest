import { API_BASE } from '../config';
import React, { useState, useEffect } from 'react';

// ============================================================
// 设置页面 - 用户配置（个人信息 / 行为配置 / 通知 / 凭证）
// ============================================================
function SettingsPage({ userSettings, onSettingsUpdate }) {
  const [formData, setFormData] = useState({
    nickname: '',
    avatar: '🧑‍💻',
    grind_duration_minutes: 300,
    pomodoro_work_minutes: 25,
    pomodoro_break_minutes: 5,
    email: '',
    smtp_auth_code: '',
    reminder_enabled: false,
    reminder_hour: 9,
    reminder_minute: 0,
  });
  const [saveSections, setSaveSections] = useState({});
  const [message, setMessage] = useState(null);

  // 测试邮件
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailMsg, setTestEmailMsg] = useState(null);
  const [showAuthCode, setShowAuthCode] = useState(false);

  // 凭证
  const [credentials, setCredentials] = useState({
    leetcode_cookie: '',
    leetcode_csrf: '',
    deepseek_api_key: '',
  });
  const [credPreview, setCredPreview] = useState({
    has_cookie: false, has_csrf: false, has_api_key: false,
    cookie_preview: '（未配置）', api_key_preview: '（未配置）',
  });
  const [savingCred, setSavingCred] = useState(false);
  const [credMsg, setCredMsg] = useState(null);
  const [showCookie, setShowCookie] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  // 头像自定义上传
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState(null);

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarMsg({ type: 'error', text: '请选择图片文件（jpg/png/gif等）' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarMsg({ type: 'error', text: '图片不能超过 5MB' });
      return;
    }
    setUploadingAvatar(true);
    setAvatarMsg(null);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const MAX = 200;
        const ratio = Math.min(MAX / img.width, MAX / img.height);
        canvas.width  = Math.round(img.width  * ratio);
        canvas.height = Math.round(img.height * ratio);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        try {
          const res = await fetch(`${API_BASE}/api/avatar-upload`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl }),
          });
          const d = await res.json();
          if (res.ok) {
            setFormData(prev => ({ ...prev, avatar: dataUrl }));
            onSettingsUpdate({ ...formData, avatar: dataUrl });
            setAvatarMsg({ type: 'success', text: '头像已更新' });
            setTimeout(() => setAvatarMsg(null), 2000);
          } else {
            setAvatarMsg({ type: 'error', text: d.error || '上传失败' });
          }
        } catch {
          setAvatarMsg({ type: 'error', text: '网络错误' });
        } finally {
          setUploadingAvatar(false);
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // 读取凭证状态（脱敏预览）
  useEffect(() => {
    fetch(`${API_BASE}/api/credentials`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setCredPreview(d); })
      .catch(() => {});
  }, []);

  // 保存凭证
  const handleSaveCred = async () => {
    const body = {};
    if (credentials.leetcode_cookie.trim())   body.leetcode_cookie   = credentials.leetcode_cookie.trim();
    if (credentials.leetcode_csrf.trim())     body.leetcode_csrf     = credentials.leetcode_csrf.trim();
    if (credentials.deepseek_api_key.trim()) body.deepseek_api_key = credentials.deepseek_api_key.trim();
    if (!Object.keys(body).length) {
      setCredMsg({ type: 'error', text: '请至少填写一项再保存' });
      return;
    }
    setSavingCred(true);
    setCredMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        setCredMsg({ type: 'success', text: '✅ 凭证已保存，立即生效' });
        setCredentials({ leetcode_cookie: '', leetcode_csrf: '', deepseek_api_key: '' });
        fetch(`${API_BASE}/api/credentials`).then(r => r.json()).then(setCredPreview).catch(() => {});
      } else {
        setCredMsg({ type: 'error', text: data.error || '保存失败' });
      }
    } catch {
      setCredMsg({ type: 'error', text: '网络错误，请确认后端服务已启动' });
    } finally {
      setSavingCred(false);
      setTimeout(() => setCredMsg(null), 3000);
    }
  };

  // 等真实数据返回后初始化表单
  const initializedRef = React.useRef(false);
  useEffect(() => {
    if (userSettings && userSettings.id && !initializedRef.current) {
      initializedRef.current = true;
      setFormData({
        nickname:               userSettings.nickname || '',
        avatar:                 userSettings.avatar || '🧑‍💻',
        grind_duration_minutes: userSettings.grind_duration_minutes || 300,
        pomodoro_work_minutes:  userSettings.pomodoro_work_minutes || 25,
        pomodoro_break_minutes: userSettings.pomodoro_break_minutes || 5,
        email:                  userSettings.email || '',
        smtp_auth_code:         userSettings.smtp_auth_code || '',
        reminder_enabled:       !!userSettings.reminder_enabled,
        reminder_hour:          userSettings.reminder_hour   !== undefined ? userSettings.reminder_hour   : 9,
        reminder_minute:        userSettings.reminder_minute !== undefined ? userSettings.reminder_minute : 0,
      });
    }
  }, [userSettings]);

  // 按功能区单独保存（每个 section 只发送自己的字段）
  const saveSection = async (sectionKey, fields, label) => {
    setSaveSections(prev => ({ ...prev, [sectionKey]: true }));
    try {
      const res = await fetch(`${API_BASE}/api/user-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      if (res.ok) {
        const updated = await res.json();
        onSettingsUpdate(updated);
        setMessage({ type: 'success', text: `✅ ${label}已保存` });
        setTimeout(() => setMessage(null), 2000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setMessage({ type: 'error', text: errData.error || '保存失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setSaveSections(prev => ({ ...prev, [sectionKey]: false }));
    }
  };

  const savePersonal = () => {
    if (!formData.nickname.trim()) {
      setMessage({ type: 'error', text: '请输入昵称' });
      return;
    }
    saveSection('personal', { nickname: formData.nickname.trim() }, '个人信息');
  };

  const saveGrind = () => saveSection('grind', {
    grind_duration_minutes: formData.grind_duration_minutes,
  }, '死磕模式');

  const savePomodoro = () => saveSection('pomodoro', {
    pomodoro_work_minutes: formData.pomodoro_work_minutes,
    pomodoro_break_minutes: formData.pomodoro_break_minutes,
  }, '番茄钟');

  const saveReminder = () => saveSection('reminder', {
    email: formData.email,
    smtp_auth_code: formData.smtp_auth_code,
    reminder_enabled: formData.reminder_enabled ? 1 : 0,
    reminder_hour: formData.reminder_hour,
    reminder_minute: formData.reminder_minute,
  }, '邮件提醒');

  // 测试邮件
  const handleTestEmail = async () => {
    if (!formData.email || !formData.smtp_auth_code) {
      setTestEmailMsg({ type: 'error', text: '请先填写 QQ 邮箱和授权码' });
      return;
    }
    setTestingEmail(true);
    setTestEmailMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/email/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email, smtp_auth_code: formData.smtp_auth_code }),
      });
      const data = await res.json();
      if (res.ok) {
        setTestEmailMsg({ type: 'success', text: data.message || '✅ 测试邮件发送成功！' });
      } else {
        setTestEmailMsg({ type: 'error', text: data.error || '发送失败，请检查配置' });
      }
    } catch {
      setTestEmailMsg({ type: 'error', text: '网络错误，请确认后端服务已启动' });
    } finally {
      setTestingEmail(false);
    }
  };

  // ---------- 通用样式 ----------
  const cardStyle = {
    background: '#fff',
    border: '2px solid',
    borderColor: '#808080 #fff #fff #808080',
    padding: 20,
  };
  const sectionTitleStyle = {
    fontSize: 14, fontWeight: 'bold', marginBottom: 15,
    color: '#1a1a1a', borderBottom: '1px solid #ccc', paddingBottom: 8,
  };
  const labelStyle = {
    display: 'block', fontSize: 12, fontWeight: 'bold', marginBottom: 5, color: '#333',
  };
  const inputStyle = {
    width: '100%', padding: '6px 8px', fontSize: 12,
    border: '2px solid', borderColor: '#808080 #fff #fff #808080',
    background: '#fff', outline: 'none', boxSizing: 'border-box',
  };
  const hintStyle = { fontSize: 11, color: '#888', lineHeight: 1.6, marginTop: 10 };

  const hourOptions   = Array.from({ length: 24 }, (_, i) => i);
  const minuteOptions = Array.from({ length: 12 }, (_, i) => i * 5);

  return (
    <div style={{
      width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
      background: '#ece9d8', fontFamily: 'Tahoma, Microsoft YaHei, sans-serif',
    }}>
      {/* 标题栏 */}
      <div style={{
        height: 28,
        background: 'linear-gradient(180deg, #555 0%, #333 55%, #1a1a1a 100%)',
        display: 'flex', alignItems: 'center', padding: '0 10px', flexShrink: 0,
      }}>
        <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>⚙️ 用户设置</span>
      </div>

      {/* 内容区 */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '20px 30px',
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        {/* 全局提示 */}
        {message && (
          <div style={{
            padding: '10px 15px',
            background: message.type === 'success' ? '#e8e8e8' : '#f5f5f5',
            border: `1px solid ${message.type === 'success' ? '#cccccc' : '#dddddd'}`,
            borderRadius: 3, fontSize: 12,
            color: message.type === 'success' ? '#333333' : '#666666',
          }}>{message.text}</div>
        )}

        {/* ── 个人信息 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>👤 个人信息</div>

          {/* 昵称 */}
          <div style={{ marginBottom: 15 }}>
            <label style={labelStyle}>昵称</label>
            <input
              type="text" value={formData.nickname}
              onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
              style={inputStyle} placeholder="输入你的昵称"
            />
          </div>

          {/* 头像 */}
          <div>
            <label style={labelStyle}>头像</label>

            {/* 自定义上传区 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12,
              padding: '10px 12px', background: '#f0f0f0', border: '1px solid #cccccc', borderRadius: 3 }}>
              {formData.avatar?.startsWith('data:image')
                ? <img src={formData.avatar} alt="avatar" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid #888888', flexShrink: 0 }} />
                : <span style={{ fontSize: 36, width: 48, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #d4d0c8', background: '#d4d0c8', flexShrink: 0 }}>{formData.avatar}</span>
              }
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: '#666666', marginBottom: 6 }}>上传自定义头像（≤5MB，支持 jpg/png/gif）</div>
                <label style={{
                  display: 'inline-block', height: 28, padding: '0 12px', lineHeight: '28px',
                  fontSize: 11, cursor: uploadingAvatar ? 'wait' : 'pointer',
                  background: 'linear-gradient(180deg, #f0ece4 0%, #d4d0c8 100%)',
                  border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                  fontFamily: 'Tahoma, sans-serif', userSelect: 'none',
                }}>
                  {uploadingAvatar ? '上传中...' : '选择图片'}
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarUpload} disabled={uploadingAvatar} />
                </label>
                {avatarMsg && (
                  <span style={{ marginLeft: 8, fontSize: 11, color: avatarMsg.type === 'success' ? '#333333' : '#666666' }}>
                    {avatarMsg.text}
                  </span>
                )}
              </div>
            </div>

          </div>

          {/* 个人信息保存按钮 */}
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={savePersonal}
              disabled={saveSections.personal}
              style={{
                height: 28, padding: '0 16px', fontSize: 12,
                cursor: saveSections.personal ? 'wait' : 'pointer',
                background: saveSections.personal
                  ? 'linear-gradient(180deg, #a0a0a0 0%, #808080 100%)'
                  : 'linear-gradient(180deg, #444 0%, #222 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                fontFamily: 'Tahoma, sans-serif', color: '#fff', fontWeight: 'bold',
              }}
            >{saveSections.personal ? '保存中...' : '💾 保存'}</button>
          </div>
        </div>

        {/* ── 死磕模式 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>🔥 死磕模式</div>
          <div style={{ marginBottom: 10 }}>
            <label style={labelStyle}>默认时长（分钟）</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                type="number" min="1" max="1440"
                value={formData.grind_duration_minutes}
                onChange={(e) => setFormData({ ...formData, grind_duration_minutes: parseInt(e.target.value) || 300 })}
                style={{ ...inputStyle, width: 100 }}
              />
              <span style={{ fontSize: 11, color: '#666' }}>（推荐：300 分钟 = 5 小时）</span>
            </div>
          </div>
          <div style={hintStyle}>💡 开启死磕模式后，在设定时间内将无法离开题目页面，强制专注刷题</div>
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={saveGrind}
              disabled={saveSections.grind}
              style={{
                height: 28, padding: '0 16px', fontSize: 12,
                cursor: saveSections.grind ? 'wait' : 'pointer',
                background: saveSections.grind
                  ? 'linear-gradient(180deg, #a0a0a0 0%, #808080 100%)'
                  : 'linear-gradient(180deg, #444 0%, #222 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                fontFamily: 'Tahoma, sans-serif', color: '#fff', fontWeight: 'bold',
              }}
            >{saveSections.grind ? '保存中...' : '💾 保存'}</button>
          </div>
        </div>

        {/* ── 番茄钟 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>🍅 番茄钟</div>
          <div style={{ display: 'flex', gap: 30 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>工作时长（分钟）</label>
              <input
                type="number" min="1" max="60"
                value={formData.pomodoro_work_minutes}
                onChange={(e) => setFormData({ ...formData, pomodoro_work_minutes: parseInt(e.target.value) || 25 })}
                style={inputStyle}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>休息时长（分钟）</label>
              <input
                type="number" min="1" max="30"
                value={formData.pomodoro_break_minutes}
                onChange={(e) => setFormData({ ...formData, pomodoro_break_minutes: parseInt(e.target.value) || 5 })}
                style={inputStyle}
              />
            </div>
          </div>
          <div style={hintStyle}>💡 推荐配置：工作 25 分钟 + 休息 5 分钟</div>
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={savePomodoro}
              disabled={saveSections.pomodoro}
              style={{
                height: 28, padding: '0 16px', fontSize: 12,
                cursor: saveSections.pomodoro ? 'wait' : 'pointer',
                background: saveSections.pomodoro
                  ? 'linear-gradient(180deg, #a0a0a0 0%, #808080 100%)'
                  : 'linear-gradient(180deg, #444 0%, #222 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                fontFamily: 'Tahoma, sans-serif', color: '#fff', fontWeight: 'bold',
              }}
            >{saveSections.pomodoro ? '保存中...' : '💾 保存'}</button>
          </div>
        </div>

        {/* ── 邮件提醒 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>📧 每日刷题邮件提醒</div>

          <div style={{
            background: '#f0f7ff', border: '1px solid #b3d7ff', borderRadius: 3,
            padding: '10px 12px', fontSize: 11, color: '#0054a3', marginBottom: 15, lineHeight: 1.7,
          }}>
            <strong>配置步骤：</strong><br />
            1. 登录 QQ 邮箱网页版 → 设置 → 账户 → 开启「POP3/SMTP 服务」<br />
            2. 按提示发短信验证，获得 <strong>16 位授权码</strong>（形如 <code style={{ background: '#dce8f7', padding: '1px 4px' }}>abcdabcdabcdabcd</code>）<br />
            3. 将 QQ 邮箱地址和授权码填入下方即可，发送时用授权码代替密码
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>QQ 邮箱地址</label>
            <input
              type="email" value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              style={inputStyle} placeholder="例如：123456789@qq.com"
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>
              QQ 邮箱授权码
              <span style={{ fontWeight: 'normal', color: '#888', marginLeft: 6 }}>（非登录密码！）</span>
            </label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type={showAuthCode ? 'text' : 'password'}
                value={formData.smtp_auth_code}
                onChange={(e) => setFormData({ ...formData, smtp_auth_code: e.target.value })}
                style={{ ...inputStyle, flex: 1 }} placeholder="16 位授权码" autoComplete="new-password"
              />
              <button
                onClick={() => setShowAuthCode(v => !v)}
                style={{
                  height: 30, padding: '0 10px', fontSize: 11, cursor: 'pointer',
                  background: 'linear-gradient(180deg, #f0ece4 0%, #d4d0c8 100%)',
                  border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                  fontFamily: 'Tahoma, sans-serif', flexShrink: 0,
                }}
              >{showAuthCode ? '🙈 隐藏' : '👁 显示'}</button>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <div
                onClick={() => setFormData(prev => ({ ...prev, reminder_enabled: !prev.reminder_enabled }))}
                style={{
                  width: 40, height: 20, borderRadius: 10,
                  background: formData.reminder_enabled ? '#444444' : '#c0bcb4',
                  border: '2px solid',
                  borderColor: formData.reminder_enabled ? '#444444' : '#808080 #fff #fff #808080',
                  position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0,
                }}
              >
                <div style={{
                  position: 'absolute', top: 1, left: formData.reminder_enabled ? 20 : 1,
                  width: 14, height: 14, borderRadius: 7,
                  background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.3)', transition: 'left 0.2s',
                }} />
              </div>
              <span style={{ color: formData.reminder_enabled ? '#333333' : '#666' }}>
                {formData.reminder_enabled ? '✅ 每日提醒已开启' : '每日提醒（关闭中）'}
              </span>
            </label>
          </div>

          {formData.reminder_enabled && (
            <div style={{ marginBottom: 14, padding: '12px 14px', background: '#f0f7ff', border: '1px solid #b3d7ff', borderRadius: 3 }}>
              <label style={{ ...labelStyle, marginBottom: 10 }}>⏰ 每天提醒时间</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <select
                  value={formData.reminder_hour}
                  onChange={(e) => setFormData({ ...formData, reminder_hour: parseInt(e.target.value) })}
                  style={{ padding: '5px 8px', fontSize: 13, border: '2px solid', borderColor: '#808080 #fff #fff #808080', background: '#fff', outline: 'none', cursor: 'pointer', minWidth: 64 }}
                >
                  {hourOptions.map(h => <option key={h} value={h}>{String(h).padStart(2, '0')}</option>)}
                </select>
                <span style={{ fontSize: 16, fontWeight: 'bold', color: '#333' }}>:</span>
                <select
                  value={formData.reminder_minute}
                  onChange={(e) => setFormData({ ...formData, reminder_minute: parseInt(e.target.value) })}
                  style={{ padding: '5px 8px', fontSize: 13, border: '2px solid', borderColor: '#808080 #fff #fff #808080', background: '#fff', outline: 'none', cursor: 'pointer', minWidth: 64 }}
                >
                  {minuteOptions.map(m => <option key={m} value={m}>{String(m).padStart(2, '0')}</option>)}
                </select>
                <span style={{ fontSize: 11, color: '#666' }}>
                  每天 {String(formData.reminder_hour).padStart(2,'0')}:{String(formData.reminder_minute).padStart(2,'0')} 发邮件提醒你刷题
                </span>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              onClick={handleTestEmail}
              disabled={testingEmail || !formData.email || !formData.smtp_auth_code}
              style={{
                height: 30, padding: '0 16px', fontSize: 12,
                cursor: (testingEmail || !formData.email || !formData.smtp_auth_code) ? 'not-allowed' : 'pointer',
                background: (testingEmail || !formData.email || !formData.smtp_auth_code)
                  ? 'linear-gradient(180deg, #d4d0c8 0%, #c0bcb4 100%)'
                  : 'linear-gradient(180deg, #f0ece4 0%, #d4d0c8 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                fontFamily: 'Tahoma, sans-serif',
                opacity: (testingEmail || !formData.email || !formData.smtp_auth_code) ? 0.7 : 1,
              }}
            >
              {testingEmail ? '发送中...' : '📨 发送测试邮件'}
            </button>
            {testEmailMsg && (
              <span style={{
                fontSize: 11, color: testEmailMsg.type === 'success' ? '#333333' : '#666666',
                padding: '4px 8px',
                background: testEmailMsg.type === 'success' ? '#e8e8e8' : '#f5f5f5',
                border: `1px solid ${testEmailMsg.type === 'success' ? '#cccccc' : '#dddddd'}`,
                borderRadius: 3, maxWidth: 300,
              }}>{testEmailMsg.text}</span>
            )}
          </div>
          <div style={hintStyle}>
            💡 保存设置后定时任务即时生效；开关关闭时定时任务暂停。邮件将发送到您填写的 QQ 邮箱。
          </div>
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={saveReminder}
              disabled={saveSections.reminder}
              style={{
                height: 28, padding: '0 16px', fontSize: 12,
                cursor: saveSections.reminder ? 'wait' : 'pointer',
                background: saveSections.reminder
                  ? 'linear-gradient(180deg, #a0a0a0 0%, #808080 100%)'
                  : 'linear-gradient(180deg, #444 0%, #222 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                fontFamily: 'Tahoma, sans-serif', color: '#fff', fontWeight: 'bold',
              }}
            >{saveSections.reminder ? '保存中...' : '💾 保存'}</button>
          </div>
        </div>

        {/* ── LeetCode 认证 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>🔑 LeetCode 认证</div>

          <div style={{
            background: '#f8f8f8', border: '1px solid #dddddd',
            padding: '10px 12px', marginBottom: 14, fontSize: 11,
            display: 'flex', flexDirection: 'column', gap: 4,
          }}>
            <div style={{ fontWeight: 'bold', color: '#555555', marginBottom: 4 }}>当前凭证状态</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <span style={{ color: credPreview.has_cookie ? '#555555' : '#888888' }}>
                {credPreview.has_cookie ? '✅' : '❌'} Cookie
              </span>
              <span style={{ color: credPreview.has_csrf ? '#555555' : '#888888' }}>
                {credPreview.has_csrf ? '✅' : '❌'} CSRF Token
              </span>
            </div>
            {credPreview.has_cookie && (
              <div style={{ color: '#888', fontFamily: 'Courier New', fontSize: 10 }}>
                Cookie 预览: {credPreview.cookie_preview}
              </div>
            )}
          </div>

          <div style={{
            background: '#f8f8f8', border: '1px solid #dddddd', borderRadius: 3,
            padding: '10px 12px', fontSize: 11, color: '#555555', lineHeight: 1.8, marginBottom: 14,
          }}>
            <strong>如何获取 Cookie：</strong><br />
            1. 浏览器打开 <strong>leetcode.cn</strong> 并登录<br />
            2. 按 <code style={{ background: '#f0f0f0', padding: '1px 4px' }}>F12</code> 打开开发者工具 → <strong>Application</strong> 标签<br />
            3. 左侧找到 <strong>Cookies → https://leetcode.cn</strong><br />
            4. 复制 <strong>LEETCODE_SESSION</strong> 和 <strong>csrftoken</strong> 的值<br />
            5. 将完整 Cookie 字符串（浏览器 → 网络 → 请求头里 Cookie 一整行）粘贴到下面
          </div>

          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>完整 Cookie 字符串</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <textarea
                rows={3}
                value={credentials.leetcode_cookie}
                onChange={e => {
                  const cookie = e.target.value;
                  setCredentials(p => ({
                    ...p,
                    leetcode_cookie: cookie,
                    leetcode_csrf: cookie.match(/csrftoken=([^;]+)/)?.[1]?.trim() || '',
                  }));
                }}
                style={{
                  ...inputStyle, flex: 1, resize: 'vertical',
                  fontFamily: 'Courier New', fontSize: 11,
                  filter: showCookie ? 'none' : 'blur(3px)', transition: 'filter 0.2s',
                }}
                placeholder="LEETCODE_SESSION=eyJ...; csrftoken=abc..."
              />
              <button
                onClick={() => setShowCookie(v => !v)}
                style={{
                  height: 30, padding: '0 10px', fontSize: 11, cursor: 'pointer',
                  background: 'linear-gradient(180deg, #f0ece4 0%, #d4d0c8 100%)',
                  border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                  fontFamily: 'Tahoma, sans-serif', flexShrink: 0,
                }}
              >{showCookie ? '🙈 隐藏' : '👁 显示'}</button>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>
              csrftoken
              <span style={{ fontWeight: 'normal', color: '#666666' }}>
                ✅ 粘贴 Cookie 后自动解析，无需手动填写
              </span>
            </label>
            <div style={{
              padding: '8px 10px', background: '#f5f5f5', border: '1px solid #dddddd',
              fontSize: 11, fontFamily: 'Courier New', color: '#555555', minHeight: 18,
              borderRadius: 2, wordBreak: 'break-all',
            }}>
              {(() => {
                // 实时预览从 Cookie 中解析出的 csrftoken
                const match = credentials.leetcode_cookie.match(/csrftoken=([^;]+)/);
                return match
                  ? `✅ 自动解析: ${match[1].trim()}`
                  : credentials.leetcode_cookie
                    ? '⚠️ Cookie 中未找到 csrftoken，请检查是否完整复制'
                    : '粘贴 Cookie 后此处自动填充';
              })()}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              onClick={handleSaveCred} disabled={savingCred}
              style={{
                height: 30, padding: '0 16px', fontSize: 12,
                cursor: savingCred ? 'wait' : 'pointer',
                background: 'linear-gradient(180deg, #444 0%, #222 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                color: '#fff', fontWeight: 'bold', fontFamily: 'Tahoma, sans-serif',
              }}
            >
              {savingCred ? '保存中...' : '💾 保存 LeetCode 凭证'}
            </button>
            {credMsg && (
              <span style={{
                fontSize: 11, color: credMsg.type === 'success' ? '#333333' : '#666666',
                padding: '4px 8px',
                background: credMsg.type === 'success' ? '#e8e8e8' : '#f5f5f5',
                border: `1px solid ${credMsg.type === 'success' ? '#cccccc' : '#dddddd'}`,
              }}>{credMsg.text}</span>
            )}
          </div>
          <div style={hintStyle}>💡 Cookie 约 30 天过期，过期后提交会报 403，届时重新粘贴即可。所有凭证仅存在本机 .env 文件中，不会上传任何服务器。</div>
        </div>

        {/* ── AI 配置 ── */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>🤖 AI 配置（DeepSeek）</div>

          <div style={{
            background: '#f5f5f5', border: '1px solid #dddddd',
            padding: '8px 12px', marginBottom: 14, fontSize: 11,
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <span style={{ color: credPreview.has_api_key ? '#555555' : '#888888' }}>
              {credPreview.has_api_key ? '✅ API Key 已配置' : '❌ API Key 未配置'}
            </span>
            {credPreview.has_api_key && (
              <span style={{ color: '#888', fontFamily: 'Courier New', fontSize: 10 }}>
                {credPreview.api_key_preview}
              </span>
            )}
          </div>

          <div style={{
            background: '#f8f8f8', border: '1px solid #dddddd', borderRadius: 3,
            padding: '10px 12px', fontSize: 11, color: '#555555', lineHeight: 1.8, marginBottom: 14,
          }}>
            <strong>如何获取 DeepSeek API Key：</strong><br />
            1. 打开 <strong>platform.deepseek.com</strong> → 注册/登录<br />
            2. 进入 <strong>API Keys</strong> → 创建 Key<br />
            3. 复制 <code style={{ background: '#f0f0f0', padding: '1px 4px' }}>sk-</code> 开头的字符串粘贴到下方<br />
            4. 保存后请 <strong>重启 AI 服务</strong>（关闭再开 start.bat / AI 窗口）
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>DeepSeek API Key</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type={showApiKey ? 'text' : 'password'}
                value={credentials.deepseek_api_key}
                onChange={e => setCredentials(p => ({ ...p, deepseek_api_key: e.target.value }))}
                style={{ ...inputStyle, flex: 1, fontFamily: 'Courier New' }}
                placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                autoComplete="new-password"
              />
              <button
                onClick={() => setShowApiKey(v => !v)}
                style={{
                  height: 30, padding: '0 10px', fontSize: 11, cursor: 'pointer',
                  background: 'linear-gradient(180deg, #f0ece4 0%, #d4d0c8 100%)',
                  border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                  fontFamily: 'Tahoma, sans-serif', flexShrink: 0,
                }}
              >{showApiKey ? '🙈 隐藏' : '👁 显示'}</button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={handleSaveCred} disabled={savingCred}
              style={{
                height: 30, padding: '0 16px', fontSize: 12,
                cursor: savingCred ? 'wait' : 'pointer',
                background: 'linear-gradient(180deg, #444 0%, #222 100%)',
                border: '2px solid', borderColor: '#fff #808080 #808080 #fff',
                color: '#fff', fontWeight: 'bold', fontFamily: 'Tahoma, sans-serif',
              }}
            >
              {savingCred ? '保存中...' : '💾 保存 API Key'}
            </button>
            {credMsg && (
              <span style={{
                fontSize: 11, color: credMsg.type === 'success' ? '#333333' : '#666666',
                padding: '4px 8px',
                background: credMsg.type === 'success' ? '#e8e8e8' : '#f5f5f5',
                border: `1px solid ${credMsg.type === 'success' ? '#cccccc' : '#dddddd'}`,
              }}>{credMsg.text}</span>
            )}
          </div>
          <div style={hintStyle}>💡 API Key 仅存在本机 .env 文件中，不会上传。AI 功能由你自己的账号调用，费用自理（新用户有免费额度）。</div>
        </div>

      </div>
    </div>
  );
}

export default SettingsPage;
