import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardPage    from '../DashboardPage';
import MapContent       from '../HomePage';
import WrongProblemPage from '../WrongProblemPage';
import DataCenterPage   from '../DataCenterPage';
import SettingsPage     from '../SettingsPage';
import { NotesCenter }  from './NotesCenter';
import { XPDialog }     from '../../components/ui/XPDialog';
import { AcCelebration } from '../../components/ui/AcCelebration';
import { useAiStatus }  from '../../hooks/useAiStatus';
import { useStreak }    from '../../hooks/useStreak';
import styles from '../MainLayout.module.css';

function MainLayout() {
  const navigate   = useNavigate();
  const [activeTab, setActiveTab]       = useState('map');
  const [lastProblem, setLastProblem]   = useState(null);
  const [dialog, setDialog]             = useState(null);
  const [showCelebration, setShowCelebration] = useState(false);

  const { aiStatus }                             = useAiStatus();
  const { streak, solved, total, wrongCount,
          userSettings, setUserSettings, fetchAll } = useStreak();

  // 读取上次打开的题目
  useEffect(() => {
    const saved = localStorage.getItem('lastProblem');
    if (saved) setLastProblem(JSON.parse(saved));
  }, []);

  // 监听 AC 庆祝全局事件
  useEffect(() => {
    const handler = () => { setShowCelebration(true); fetchAll(); };
    window.addEventListener('leetquest:accepted', handler);
    return () => window.removeEventListener('leetquest:accepted', handler);
  }, [fetchAll]);

  const handleContinue = () => {
    if (lastProblem) {
      navigate('/problem', { state: { slug: lastProblem.slug, problemId: lastProblem.id } });
    } else {
      setDialog({ title: '提示', message: '暂无未完成的题目，请先从题目地图选择一道题目开始！', icon: '📝' });
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':   return <DashboardPage />;
      case 'map':         return <MapContent />;
      case 'notes':       return <NotesCenter />;
      case 'wrong':       return <WrongProblemPage />;
      case 'datacenter':  return <DataCenterPage />;
      case 'settings':    return <SettingsPage userSettings={userSettings} onSettingsUpdate={setUserSettings} />;
      default:          return <MapContent />;
    }
  };

  const aiDotColor = aiStatus === 'online' ? '#555555' : aiStatus === 'offline' ? '#888888' : '#aaaaaa';
  const aiDotTitle = aiStatus === 'online' ? 'AI 服务在线' : aiStatus === 'offline' ? 'AI 服务离线' : '检测中...';

  return (
    <div className={styles.mainLayout}>
      {dialog && (
        <XPDialog
          title={dialog.title} message={dialog.message} icon={dialog.icon}
          onClose={() => setDialog(null)}
        />
      )}
      {showCelebration && <AcCelebration onDone={() => setShowCelebration(false)} />}

      <div className={styles.mainWindow}>

        {/* 主体 */}
        <div className={styles.mainContent}>
          {/* 左侧导航 */}
          <div className={styles.sidebar}>
            <div className={styles.sidebarTitle}><span>导航</span></div>

            <div className={styles.navList}>
              {[
                { key: 'dashboard', label: '数据统计' },
                { key: 'map',       label: '题目地图'  },
                { key: 'notes',     label: '笔记中心' },
              ].map(({ key, icon, label }) => (
                <button
                  key={key}
                  className={`${styles.navItem} ${activeTab === key ? styles.active : ''}`}
                  onClick={() => setActiveTab(key)}
            >
                  <div className={styles.navTextGroup}>
                    <span className={styles.navText}>{label}</span>
                  </div>
                </button>
              ))}

              {/* 继续刷题 */}
              <button
                className={styles.navItem}
                onClick={handleContinue}
                disabled={!lastProblem}
              >
                <div className={styles.navTextGroup}>
                  <span className={styles.navText}>继续刷题</span>
                  {lastProblem && (
                    <span className={styles.navSubtext}>#{lastProblem.id} {lastProblem.title}</span>
                  )}
                </div>
              </button>

              {/* 来时路 */}
              <button
                className={`${styles.navItem} ${activeTab === 'wrong' ? styles.active : ''}`}
                onClick={() => setActiveTab('wrong')}
              >
                <div className={styles.navTextGroup}>
                  <span className={styles.navText}>来时路</span>
                  {wrongCount > 0 && (
                    <span className={styles.navSubtext}>{wrongCount} 道错题待攻克</span>
                  )}
                </div>
              </button>

              {/* 分隔线 */}
              <div className={styles.navSeparator} />

              {/* 数据中心 */}
              <button
                className={`${styles.navItem} ${activeTab === 'datacenter' ? styles.active : ''}`}
                onClick={() => setActiveTab('datacenter')}
              >
                <div className={styles.navTextGroup}>
                  <span className={styles.navText}>数据中心</span>
                  <span className={styles.navSubtext}>导入 / 导出 / 备份</span>
                </div>
              </button>
            </div>

            {/* 连击卡片 */}
            <div className={styles.streakCard}>
              <div className={styles.streakRow}>
  
                <div>
                  <div className={styles.streakNum}>{streak} 天连击</div>
                  <div className={styles.streakSub}>已完成 {solved} 道题</div>
                </div>
              </div>
              <div className={styles.streakBar}>
                <div
                  className={styles.streakBarFill}
                  style={{ width: `${total > 0 ? Math.min(100, (solved / total) * 100) : 0}%` }}
                />
              </div>
              <div className={styles.streakBarLabel}>
                {solved}/{total} 题 · {total > 0 ? Math.round((solved / total) * 100) : 0}% 完成
              </div>
            </div>

            {/* 用户卡片 */}
            <div
              className={`${styles.navItem} ${activeTab === 'settings' ? styles.active : ''}`}
              onClick={() => setActiveTab('settings')}
              style={{ margin: '4px 6px', cursor: 'pointer' }}
            >
              {userSettings.avatar?.startsWith('data:image')
                ? <img src={userSettings.avatar} alt="avatar" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                : <span className={styles.navIcon}>{userSettings.avatar || '👤'}</span>
              }
              <div className={styles.navTextGroup}>
                <span className={styles.navText}>{userSettings.nickname}</span>
                <span className={styles.navSubtext} style={{ color: '#555555' }}>设置</span>
              </div>
            </div>

            <div className={styles.sidebarFooter}>
              <div className={styles.footerItem}><span>版本: v1.1.0</span></div>
            </div>
          </div>

          {/* 右侧内容区 */}
          <div className={styles.contentArea}>{renderContent()}</div>
        </div>

        {/* 状态栏 */}
        <div className={styles.statusBar}>
          <div className={styles.statusSection}><span>已连接</span></div>
          <div className={styles.statusSection}>
            <span
              title={aiDotTitle}
              style={{
                display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
                background: aiDotColor, marginRight: 5, verticalAlign: 'middle',
                boxShadow: aiStatus === 'online' ? '0 0 4px #00cc44' : 'none',
                transition: 'background 0.4s',
              }}
            />
            <span style={{ fontSize: 10, verticalAlign: 'middle' }}>AI</span>
          </div>
          <div className={styles.statusSection}>
            <span>{new Date().toLocaleString('zh-CN')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MainLayout;
