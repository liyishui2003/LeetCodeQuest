# LeetCodeQuest 功能简化分析

> 写于：2026-03-18（第一版）
> 更新：2026-03-18（第二版，深度精简）
> 更新：2026-03-18（第三版，用户确认修订）
> 更新：2026-03-19（第四版，代码通读后补充新发现）
> 目的：通过删减冗余功能，使产品核心路径更清晰、代码更易维护。

---

## 核心用户旅程（保留）

```
题目地图 → 刷题页（编码 + AI对话）→ 提交验证 → 回到地图
```

这是用户真正在用的主干路径，所有其他功能都应服务于这条主线。

---

## ✅ 已完成的精简（第一轮）

| 操作 | 文件 | 状态 |
|------|------|------|
| 删除 StartPage | `StartPage.jsx` → App.jsx 路由直接进 `/main` | ✅ 已完成 |
| 删除使用指南 Tab | `MainLayout.jsx` 内 GuideContent 组件 | ✅ 已完成 |
| 删除 SelectFileButton | `SelectFileButton.jsx` + CSS | ✅ 已完成 |
| 删除 /home 旧路由 | `App.jsx` | ✅ 已完成 |
| 迁移 review_agent.py 逻辑 | 合并至 `ai_server.py`，移除 spawn 子进程 | ✅ 已完成 |

---

## 一、待执行改动清单（第三版用户确认）

---

### 1. `AgentWorkflow` solve 模式——200行死代码
> **状态：✅ 已完成（代码通读发现早已清除，文档补确认）**

**文件**：`src/renderer/components/AgentWorkflow.jsx`（共 349 行）

**问题分析**：
- `solve` 模式从未被任何组件以 `mode='solve'` 调用，是纯死代码。
- `TOOL_CONFIGS`、`GRAPH_NODES`、`ToolCard`、`LangGraphViz`、`solve` 模式主体 ≈ **237 行**。

**操作**：删除上述 4 个组件/常量及 `solve` 分支，只保留 `review` 模式（约 110 行）。

**风险**：低。

---

### 2. `DashboardPage` 重构——精简为三件套
> **状态：✅ 已完成（2026-03-19）**

**文件**：`src/renderer/pages/DashboardPage.jsx`（共约 380 行）+ `DashboardPage.module.css`

**用户确认方案**：删除「难度分布饼图」「知识点雷达图」「成就徽章系统」，**保留并优化**：
1. **🗓 刷题热力图**（保留，按日期展示提交活跃度）
2. **📊 学习进度仪表盘**（保留，展示完成率/AC率等核心数字）
3. **📈 AC 题数曲线（新增）**：只增不减的折线图，X轴为日期，Y轴为历史累计 AC 题数。数据从 `submissions` 表中按日期累积计算，每次 AC 后曲线上升，永不下降，直观呈现成长轨迹。

**技术方案**（AC 曲线）：
- 后端：`/api/ac-curve` 端点，查询 `submissions` 表中 `status='Accepted'` 的记录，按日期 GROUP BY，累积求和。
- 前端：用 SVG 或 Canvas 绘制折线（不引入新依赖），X轴日期，Y轴累积 AC 数。
- 数据特性：仅追加，无删除，历史数据永久保留。

**删除内容**：
- 难度分布饼图（`DifficultyPie` 或类似组件）
- 知识点掌握雷达图（`TopicRadar` 或类似组件）
- 成就徽章系统（`AchievementBadges` 或类似组件，7枚徽章逻辑）

**风险**：中（修改现有页面，需保持布局稳定）。

---

### 3. `BottomPanel` DAILY WISDOM——替换内容，保留位置
> **状态：✅ 已完成（2026-03-19 再次更新）——更新为抗活微死风格小红书感幽默语录**

**文件**：`src/renderer/components/BottomPanel.jsx`（`WISDOM_QUOTES` 数组，第 18-24 行）

**用户确认方案**：**不删除**这个区域，替换引用内容为更温暖、更中二、更有人文关怀的中文语录。AI 时代人文关怀优先。

**新 WISDOM_QUOTES 内容方向**：
- 温暖向：关于坚持、成长、自我接纳的鼓励性话语
- 中二向：带点程序员/二次元热血感的宣言
- 人文关怀向：提醒休息、关注身体、不内卷的话
- 混合中英文，保留底部面板的个性

**示例替换内容**（供确认）：
```js
const WISDOM_QUOTES = [
  "能看到这道题，说明你已经比昨天的自己更强了。",
  "Bug 是勋章，不是耻辱。每一个 bug 都是新知识的入口。",
  "代码写不出来的时候，先去喝杯水。大脑也需要重启。",
  "你不是在和别人比，你是在和三个月前的自己比。",
  "今天的 O(n²) 是明天的 O(n log n) 的动力。",
  "就算只做了一道题，今天也赢了。",
  "困惑是理解的前奏，你正在正确的路上。",
  "AC 了？记得复盘。没 AC？也记得复盘。",
  "写代码不是表演给别人看的，是写给未来的自己看的。",
  "想放弃的时候，再坚持五分钟。五分钟后再说放弃。",
];
```

**风险**：零（仅替换字符串数组内容）。

---

### 4. `SettingsPage` 邮件提醒功能——运维成本高
> **状态：待评估（用户未指示，暂缓）**

---

### 5. `BottomPanel` AI Feature Tag 行——保留
> **状态：✅ 用户确认保留，不做修改**

**原因**：显得有技术深度，保留 Memory / Tool Use / 反馈循环 三个特性标签及 Session ID。

---

### 6. `MainLayout` NotesCenter——修复为完整笔记管理器
> **状态：✅ 已完成（2026-03-19）——内联编辑、删除、XPDialog、PUT/DELETE API 全部落地**

**文件**：`src/renderer/pages/MainLayout.jsx`（`NotesCenter` 函数，第 434-577 行）

**用户确认方案**：采用**选项A**，升级 NotesCenter 为支持「编辑 + 删除」的完整笔记管理器。

**具体改动**：
1. **内联编辑**：右侧笔记正文区域点击后变为 `textarea`，失焦自动保存（调用 `PUT /api/notes/:id`）。显示状态：「只读模式」→ 点击 → 「编辑模式（蓝色边框）」→ 失焦保存 → 「已保存 ✓」提示。
2. **删除笔记**：标题栏右侧增加「🗑 删除」按钮，点击触发 XPDialog 二次确认，确认后调用 `DELETE /api/notes/:id`，从列表移除。
3. **"去做题"入口保留**：右上角「→ 去做题」按钮继续保留，方便从笔记跳转到题目。
4. **后端**：确认 `PUT /api/notes/:id` 和 `DELETE /api/notes/:id` 端点是否已存在，如不存在需在 `server/index.js` 新增。

**预期效果**：NotesCenter 成为独立完整的笔记管理中心，用户无需回到 ProblemPage 即可修改/删除历史笔记。

**风险**：中（涉及 API 调用和状态管理）。

---

### 7. `ReviewPage` AgentWorkflow——生成完毕后自动收起
> **状态：✅ 已完成（代码通读发现早已实现，文档补确认）**

**文件**：`src/renderer/pages/ReviewPage.jsx`

**用户确认方案**：`AgentWorkflow` 仅在生成报告时展示，生成完毕后自动收起，为 `ReviewReport` 腾出空间。

**改动**：在 `ReviewPage.jsx` 中将 `<AgentWorkflow />` 包裹条件渲染：
```jsx
{isGenerating && (
  <AgentWorkflow steps={agentSteps} isGenerating={isGenerating} />
)}
```

**风险**：极低（单处修改）。

---

### 8. `server/ai/review_agent.py`——死文件清理
> **状态：✅ 已完成（2026-03-19）**

**操作**：直接删除文件。

**风险**：零。

---

### 9. 语言选择——精简至 5 种主流语言
> **状态：✅ 已完成（代码通读发现 ControlPanel 早已是5种，文档补确认）**

**文件**：`src/renderer/components/ControlPanel.jsx`（`LANG_OPTIONS` 数组）+ `src/renderer/pages/ProblemPage/ProblemPage.jsx`（`autoDetectLanguage` 函数）

**用户确认方案**：移除 C、TypeScript、C# 三种低频语言，保留 5 种：

| 保留 | 移除 |
|------|------|
| Python3 ✅ | C ❌ |
| Java ✅ | TypeScript ❌ |
| C++ ✅ | C# ❌ |
| JavaScript ✅ | |
| Go ✅ | |

**改动点**：
1. `LANG_OPTIONS` 数组从 8 项缩减为 5 项。
2. `autoDetectLanguage` 中移除 C 的检测逻辑（保留其他 5 种）。
3. 若 `LANG_ROW_SIZE = 4`（每行 4 个按钮），5 个按钮将排成 4+1，视觉上可调整为一行平铺（`LANG_ROW_SIZE = 5`）。

**风险**：低（确认题库中无纯 C/TS/C# 的参考解法后执行）。

---

### 10. `HomePage.jsx` 职责混乱——清理死代码
> **状态：✅ 已完成（代码通读发现文件已是纯 MapContent，无死代码，文档补确认）**

**文件**：`src/renderer/pages/HomePage.jsx`（约 460 行）

**问题**：文件中 `HomePage` 默认导出（约 200 行）是无入口的死代码，只有 `MapContent` 命名导出在实际使用。

**操作**：
1. 删除 `HomePage.jsx` 中的 `HomePage` 默认导出函数及其依赖代码（约 200 行）。
2. 将文件重命名为 `MapContent.jsx`（可选，更明确）或保留原文件名但清空死代码。
3. 同步更新 `MainLayout.jsx` 的 import 路径（如重命名）。

**风险**：低。

---

## 二、执行计划（用户确认后按此顺序落地）

### 第一批：零/极低风险（纯删除/替换）
| # | 任务 | 文件 |
|---|------|------|
| 8 | 删除 `review_agent.py` | `server/ai/review_agent.py` |
| 1 | 删除 `AgentWorkflow` solve 模式 | `AgentWorkflow.jsx` |
| 3 | 替换 WISDOM_QUOTES 为中文人文语录 | `BottomPanel.jsx` |
| 7 | AgentWorkflow 改条件渲染 | `ReviewPage.jsx` |
| 10 | 清理 `HomePage.jsx` 死代码 | `HomePage.jsx` |

### 第二批：低风险（小范围修改）
| # | 任务 | 文件 |
|---|------|------|
| 9 | 语言选择精简至 5 种 | `ControlPanel.jsx` + `ProblemPage.jsx` |

### 第三批：中风险（需充分测试）
| # | 任务 | 文件 |
|---|------|------|
| 6 | NotesCenter 升级（内联编辑 + 删除） | `MainLayout.jsx` + `server/index.js` |
| 2 | DashboardPage 重构（保留热力图+仪表盘，新增AC曲线） | `DashboardPage.jsx` + `server/index.js` |

### 暂缓
| # | 任务 | 原因 |
|---|------|------|
| 4 | SettingsPage 邮件提醒 | 用户未指示，暂缓 |
| 5 | BottomPanel 特性标签 | 用户确认保留 |

---

## 二·五、第四版补充发现（代码通读新增）

> 以下问题在第三版文档完成后，通过对全部代码逐文件通读发现，尚未纳入执行计划。

---

### 11. `StartPage.jsx`——无路由入口的死文件
> **状态：✅ 已完成（2026-03-19）**

**文件**：`src/renderer/pages/StartPage.jsx`（64 行）

**问题**：`App.jsx` 当前路由表只有 `/`、`/main`、`/problem`、`/review` 四条，没有任何一条指向 `StartPage`。`StartPage` 组件从未被渲染，是彻底的死文件。资产 `src/renderer/assets/button.png` 和 `ui_enter_pure.jpeg` 也仅被该页面引用。

**操作**：
1. 删除 `StartPage.jsx`。
2. 确认 `button.png`、`ui_enter_pure.jpeg` 是否仅被 `StartPage` 引用，若是则一并删除。

**风险**：零（无任何入口调用）。

---

### 12. `ProblemPage.jsx` 里的 `DISPLAY_LANG_MAP`——声明即弃的死常量
> **状态：✅ 已完成（2026-03-19）**

**文件**：`src/renderer/pages/ProblemPage/ProblemPage.jsx`，第 12-21 行。

**问题**：
```js
const DISPLAY_LANG_MAP = {
  'python3': 'python',
  'golang': 'go',
  ...
};
```
该常量在整个文件中**从未被读取**，是一次声明即弃的残留。语言→编辑器的映射已通过 `LANG_OPTIONS[x].editor` 完成，`DISPLAY_LANG_MAP` 是重复且冗余的。

**操作**：直接删除第 12-21 行。

**风险**：零。

---

### 13. `WrongProblemPage` 用原生 `window.confirm`——风格破坏
> **状态：✅ 已完成（2026-03-19）— 替换为 XPDialog，同步给 XPDialog 添加 `onButton` prop**

**文件**：`src/renderer/pages/WrongProblemPage.jsx`，第 49 行。

**问题**：删除错题时调用 `window.confirm('确定要删除这条错题记录吗？')`，弹出浏览器原生对话框，与整个应用的 Windows XP 风格完全割裂——其他所有确认操作都使用 `XPDialog`。

**操作**：将 `window.confirm` 替换为 `XPDialog` 二次确认弹窗（与 `NotesCenter` 删除笔记逻辑一致）。

**风险**：低（小范围修改，逻辑不变）。

---

### 14. `MainLayout` 题库总数硬编码 15——脆弱的初始状态
> **状态：✅ 已完成（2026-03-19）— `useState(15)` → `useState(0)`**

**文件**：`src/renderer/pages/MainLayout.jsx`，第 138 行。

**问题**：
```js
const [total, setTotal] = useState(15); // 题库总数，默认15
```
`15` 是硬编码的魔法数字，随着题库扩充必然过期失效。实际数据在 `fetchStreak` 里已从 `/api/problems/map` 正确加载，初始值改为 `0` 即可。

**操作**：将 `useState(15)` 改为 `useState(0)`，并在侧边栏进度条加 `total === 0` 时显示 loading 态而非错误进度。

**风险**：极低（单行修改）。

---

### 15. `server/index.js` 第3行硬编码 API Key——安全隐患
> **状态：✅ 已完成（2026-03-19）— Key 已迁入 `.env`，源文件第3行已删除**

**文件**：`server/index.js`，第 3 行。

**问题**：
```js
process.env.DASHSCOPE_API_KEY = "sk-3843404563084bea9dbf753cb8a45816";
```
API Key 直接硬编码在源文件中，绕过了 `.env` 配置机制，存在密钥泄露风险（如不小心推送到公开 repo）。

**操作**：删除该行，在 `server/.env` 中保留 `DASHSCOPE_API_KEY=sk-...` 即可（`dotenv` 已在第1行 `require('dotenv').config()` 中加载）。

**风险**：低（需确认 `.env` 文件中已有该 Key）。

---

### 16. `/api/streak` 嵌套四层回调——后端可读性极差
> **状态：✅ 已完成（2026-03-19）— 重构为 async/await + Promise.all，约50行→35行**

**文件**：`server/index.js`，第 505-558 行。

**问题**：`/api/streak` 中为计算 streak + solved + langs + noHintSolved + fastAC，嵌套了 **4 层回调**（callback hell），极难阅读和维护。每次请求 `MainLayout` 都会触发这 4 条并行查询，但它们可以用 `Promise.all` 展平。

**操作**：将 4 个内嵌 `db.get` 改为 `Promise.all` + `util.promisify(db.get.bind(db))`，代码从约 50 行缩减为约 25 行。

**风险**：低（逻辑不变，仅重构结构）。

---

### 17. `DashboardPage` 知识点数据来源——关键词硬匹配极脆弱
> **✅ 已完成（与 #2 合并 2026-03-19）**

**文件**：`server/index.js`，`/api/stats` 端点，第 117-166 行。

**问题**：`TOPIC_KEYWORDS` 用题目 slug/title 的**关键词字符串匹配**来推断知识点归属（如 `two-sum` 属于「哈希表」和「数组」）。这是一种极其脆弱的做法：
- 新增题目后不会自动归类
- 题目名称改变即失效
- 题库中 `problems` 表实际上有 `tags` 字段，可以直接用

既然计划删除知识点掌握面板（见 #2），该端点的 `topicStats` 部分也可以一并移除，只保留提交统计数字（`totalSubmissions`、`acceptedSubmissions`）。

**操作**：在执行 #2 时，同步删除 `server/index.js` `/api/stats` 中的 `TOPIC_KEYWORDS` 和 `topicStats` 计算逻辑。

**风险**：中（与 #2 同批执行）。

---

### 暂缓
| # | 任务 | 原因 |
|---|------|------|
| 4 | SettingsPage 邮件提醒 | 用户未指示，暂缓 |
| 5 | BottomPanel 特性标签 | 用户确认保留 |

---

## 三、建议保留的核心功能清单

| 功能 | 文件 | 原因 |
|------|------|------|
| 题目地图（拓扑解锁） | `MapContent`（in `HomePage.jsx`） | 核心游戏机制 |
| 刷题页 | `ProblemPage.jsx` | 核心使用场景 |
| AI 对话（多轮 + Tool Use） | `BottomPanel.jsx` + `ai_server.py` | 最大差异化特性 |
| AI Feature Tags | `BottomPanel.jsx` 聊天窗口 | 技术深度感，用户确认保留 |
| Hint 系统 | `BottomPanel.jsx` | 引导学习 |
| 思路笔记 | `BottomPanel.jsx` | 低成本高价值 |
| 错题本（来时路） | `WrongProblemPage.jsx` | 复习闭环 |
| 复盘报告 | `ReviewPage.jsx` + `ReviewReport.jsx` | AI 核心输出 |
| 番茄钟 | `Timer.jsx`（ControlPanel 内） | 专注工具 |
| 用户设置（昵称/头像/死磕/番茄钟） | `SettingsPage.jsx` | 个性化（轻量） |
| 连击/进度条 | `MainLayout.jsx` streakCard | 成就感反馈 |
| 刷题热力图 | `DashboardPage.jsx` | 活跃度可视化 |
| 学习进度仪表盘 | `DashboardPage.jsx` | 完成率激励 |
| AC 题数累积曲线（新增） | `DashboardPage.jsx` | 成长轨迹，只增不减 |

---

## 四、第四版执行计划补充

> 将 11-17 号任务整合进原计划。

### ✅ 第零批：安全与清理（已全部完成 2026-03-19）
| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 15 | 删除硬编码 API Key | `server/index.js` 第3行 → 迁入 `.env` | ✅ |
| 11 | 删除 `StartPage.jsx` 及资产 | `StartPage.jsx` + `button.png` + `ui_enter_pure.jpeg` | ✅ |
| 12 | 删除 `DISPLAY_LANG_MAP` 死常量 | `ProblemPage.jsx` 第12-21行 | ✅ |

### ✅ 第一批：零/极低风险（已全部完成 2026-03-19）
| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 8 | 删除 `review_agent.py` | `server/ai/review_agent.py` | ✅ |
| 1 | 删除 `AgentWorkflow` solve 模式 | `AgentWorkflow.jsx` | ✅ 早已清除 |
| 3 | 替换 WISDOM_QUOTES 为中文人文语录 | `BottomPanel.jsx` | ✅ |
| 7 | AgentWorkflow 改条件渲染 | `ReviewPage.jsx` | ✅ 早已实现 |
| 10 | 清理 `HomePage.jsx` 死代码 | `HomePage.jsx` | ✅ 早已无死代码 |
| 14 | 修复 `MainLayout` 题库总数硬编码 | `MainLayout.jsx` | ✅ |

### ✅ 第二批：低风险（已全部完成 2026-03-19）
| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 9 | 语言选择精简至 5 种 | `ControlPanel.jsx` + `ProblemPage.jsx` | ✅ 早已是5种 |
| 13 | `WrongProblemPage` 替换为 XPDialog | `WrongProblemPage.jsx` | ✅ |
| 16 | 重构 `/api/streak` 回调地狱 | `server/index.js` | ✅ |

### ✅ 第三批：中风险（已全部完成 2026-03-19）
| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 6 | NotesCenter 升级（内联编辑 + 删除） | `MainLayout.jsx` + `server/index.js` | ✅ |
| 2 + 17 | DashboardPage 重构 + 删除 topicStats | `DashboardPage.jsx` + `server/index.js` | ✅ |

---

## 五、精简后预期效果

| 指标 | 当前 | 精简后（第四版） |
|------|------|--------|
| 前端组件总行数 | ~3500 | ~2450（-1050行） |
| 死文件/死代码清除 | 5+ | 0 |
| Python 后端文件 | 2 | 1（删 review_agent.py） |
| DashboardPage Panel 数 | 5 | 3（删 2 个，新增 1 个） |
| 侧边栏默认 Tab | 数据统计（最无用的） | 题目地图（最直接的） |
| 语言选项 | 8 种 | 5 种 |
| WISDOM_QUOTES | 5条英文格言 | 10条中文人文语录 |
| ReviewPage AgentWorkflow | 常驻静态卡片 | 仅生成中动态展示 |
| 安全隐患 | API Key 硬编码在源文件 | 迁移至 `.env` |
| 后端可读性 | 4层回调地狱 | Promise.all 展平 |

---

## 六、第五批：Bug 修复 + 视觉改进（2026-03-19，待确认）

### 🐛 Bug A：AC 折线图不显示
- **根因**：服务端之前运行旧版 `index.js`，`/api/ac-curve` 路由不存在（404）。新代码已写入但服务未重启。
- **修复**：强杀旧进程并重启服务端 ✅（已执行）
- **影响文件**：无代码改动，运维操作

### 🐛 Bug B：NotesCenter 编辑后题目页笔记不同步
- **根因**：`NotesCenter` 保存用 `PUT /api/notes/:id`，后端对应的是 `UPDATE problem_notes WHERE problem_id = ?`。若该题目**从未在题目页写过笔记**（表里无此行），`UPDATE` 更新0行，数据静默丢失，题目页也读不到。`ProblemPage` 用的是 `POST`（`INSERT OR REPLACE`），两者语义不一致。
- **计划修复**：将 `PUT /api/notes/:problemId` 的 SQL 改为 `INSERT OR REPLACE INTO problem_notes (problem_id, content, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)`，与 `POST` 接口保持 upsert 语义一致
- **影响文件**：`server/index.js`（约3行）

### 🎨 Visual C：来时路视觉改版
- **当前问题**：棕色（`#8b4513` / `#654321`）调色板缺乏公路感，显得像"泥土路"而不是"来时路"
- **计划修复**：
  - **标题栏配色**：改为深蓝灰公路夜色调：`linear-gradient(180deg, #1a2a3a 0%, #2c3e50 100%)`
  - **选中项高亮**：棕色 `#8b4513` → 深青蓝 `#1a3a5c`
  - **Logo emoji**：`🛤️` → `🛣️`（双车道公路，更有公路片感）
  - **辅助色调**：已攻克绿色保持 `#00b894`，错误红色保持 `#e74c3c`，整体克制不花哨
- **影响文件**：`src/renderer/pages/WrongProblemPage.jsx`（约5处颜色改动）

---

## 七、RAG 深度升级方案（待用户确认）

> 写于：2026-03-20
> 目标：将现有 RAG 从"管道通但库空"升级为真正可用的工业级混合检索系统。
> 毕设标题方向：**"基于混合检索增强生成的算法学习个性化辅导系统"**

---

### 现状诊断

| 组件 | 当前状态 | 问题 |
|------|---------|------|
| LangGraph 状态机 | ✅ 完整运行 | 无 |
| Chroma 向量数据库 | ✅ 文件存在 | `kb_vectors.json` 不存在，从未填充 |
| DashScope Embedding | ✅ 代码写好 | 因无知识库内容，实际从未调用 |
| 知识库内容 | ⚠️ 只有 5 条硬编码 fallback | 质量极低，覆盖不到 10% 题目 |
| 用户错误记忆 | ❌ 内存字典，重启清空 | `get_user_error_pattern` 永远返回"无记录" |
| 检索策略 | ⚠️ 仅余弦相似度 | 缺少关键词检索，短查询效果差 |

**结论**：RAG 管道是通的，但"库"是空的，"记忆"是假的。

---

### Step 1：构建算法知识库（填充 kb_vectors.json）

#### 原理

RAG（Retrieval-Augmented Generation）的核心是：**先检索，再生成**。

```
用户查询 → Embedding向量化 → 在知识库中找最相似的文档 → 把文档塞进 Prompt → LLM 生成回复
```

没有高质量的知识库，RAG 就是空架子。当前系统在 `init_vector_store()` 里加载 `kb_vectors.json`，但这个文件从未被创建。

#### 知识库结构（每条文档）

```json
{
  "id": "two-sum-pattern",
  "title": "两数之和 · 哈希表一次遍历",
  "tags": "哈希表,数组",
  "problem_slug": "two-sum",
  "content": "核心思路：遍历数组时，用哈希表记录【值→索引】映射。对每个元素 x，检查 target-x 是否在哈希表中。时间复杂度 O(n)，空间复杂度 O(n)。常见错误：同一元素不能重复使用（i!=j 约束），注意数组中有重复值时的处理。",
  "error_patterns": "忘记 i!=j 约束；先 put 后 check 导致使用同一元素",
  "embedding": [0.023, -0.187, ...]  // 由脚本自动生成
}
```

#### 需要准备的材料

**方式 A（推荐，半自动）**：写一个 `build_kb.py` 脚本：
1. 从 `leetcode.db` 读取全部 50 道题的 `slug`、`title`、`tags`
2. 对每道题，调用 Qwen 生成结构化知识文档（思路 + 常见错误 + 模板代码片段）
3. 对每条文档调用 DashScope `text_embedding_v1` 生成向量
4. 保存为 `server/ai/kb_vectors.json`

**方式 B（手动，质量更高）**：直接手写 50 条知识文档，然后只调脚本做 Embedding。

**预估工作量**：
- 写脚本：2-3小时
- 跑脚本（自动生成）：~30分钟（API 调用）
- 手动校对：1天

**影响文件**：新增 `server/ai/build_kb.py`，生成 `server/ai/kb_vectors.json`

---

### Step 2：用户错误记忆持久化

#### 原理

目前的 `SESSION_MEMORY` 是 Python 内存字典，进程重启即清空。`get_user_error_pattern` 工具每次都返回"暂无历史记录"，个性化辅导形同虚设。

**核心思想**：把用户每次的提交错误写入 SQLite，跨会话、跨重启永久保留。下次做类似题型时，AI 能说：

> "你上次做链表题（#26 remove-nth-node-from-end-of-list）也遇到了 Wrong Answer，当时的错误是边界索引问题。这次注意一下。"

#### 数据库改动

在 `server/leetcode.db` 新增一张表：

```sql
CREATE TABLE IF NOT EXISTS user_error_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_slug TEXT NOT NULL,
  error_type   TEXT NOT NULL,   -- WrongAnswer / TimeLimitExceeded / RuntimeError / etc.
  error_detail TEXT,            -- 具体错误信息（截断到200字）
  tags         TEXT,            -- 题目标签，用于跨题类型分析
  created_at   TEXT DEFAULT (datetime('now','localtime'))
);
```

#### 数据写入时机

每次提交到 LeetCode 并收到非 Accepted 结果时，Express 后端在 `/api/submit` 或 `/api/check` 的 WA/TLE/RE 分支里写入一条记录。

#### AI 端的读取

`tool_get_user_error_pattern` 改为通过 HTTP 调用 Express 的新接口 `/api/error-patterns?slug=xxx`，返回该用户在同标签题目上的历史错误统计：

```json
{
  "top_errors": [
    { "type": "Wrong Answer", "count": 4, "slugs": ["two-sum", "three-sum"] },
    { "type": "Runtime Error", "count": 2, "slugs": ["merge-two-sorted-lists"] }
  ],
  "same_tag_errors": ["忘记处理空链表", "边界索引 off-by-one"]
}
```

**影响文件**：`server/index.js`（新增路由 + 写入逻辑），`server/ai/ai_server.py`（改 `tool_get_user_error_pattern`），`src/database/schema.sql`（新增表定义）

---

### Step 3：Hybrid Search（混合检索）

#### 原理——为什么单一向量检索不够

| 场景 | 向量检索（密集） | BM25（稀疏） |
|------|--------------|------------|
| "两数之和 哈希表" | ✅ 语义相似都能找到 | ✅ 关键词精确命中 |
| "sliding window template" | ✅ 能跨语言找到"滑动窗口" | ❌ 英文关键词可能漏 |
| "O(n) 空间换时间" | ✅ 语义理解好 | ❌ 数学符号难匹配 |
| "#1 two-sum" | ❌ 编号不在语义空间 | ✅ 精确匹配题号 |

**结论**：两者互补。工业界标准做法是把两路检索的排名融合，叫 **Reciprocal Rank Fusion（RRF）**。

#### RRF 公式

```
RRF_score(doc) = Σ  1 / (k + rank_i(doc))
                 i∈{BM25, vector}
```

其中 k=60 是平滑常数（防止排名靠前的文档权重过高）。

**举例**：
- 某文档在 BM25 结果里排第 1，在向量结果里排第 3
- RRF = 1/(60+1) + 1/(60+3) = 0.0164 + 0.0159 = 0.0323
- 另一文档只在向量里排第 2
- RRF = 1/(60+2) = 0.0161

→ 两路都命中的文档得分更高，这正是我们想要的。

#### 实现方案

1. 安装 `rank_bm25` 库（纯 Python，无需外部依赖）：`pip install rank-bm25`
2. 启动时对知识库文档做 BM25 索引（分词：中英文混合，jieba 分词）
3. 查询时同时跑 BM25 + 向量检索，用 RRF 融合排名
4. 向 `search_kb()` 函数新增 `mode` 参数：`"vector"` / `"bm25"` / `"hybrid"`

```python
# 核心逻辑（约40行）
def hybrid_search(query, records, api_key, top_k=3, k=60):
    # BM25 路
    corpus = [tokenize(r["content"] + r["title"]) for r in records]
    bm25 = BM25Okapi(corpus)
    bm25_scores = bm25.get_scores(tokenize(query))
    bm25_ranking = {i: rank for rank, i in enumerate(np.argsort(bm25_scores)[::-1])}

    # 向量路
    query_vec = get_embedding(query, api_key)
    vec_scores = [cosine_similarity(query_vec, r["embedding"]) for r in records]
    vec_ranking = {i: rank for rank, i in enumerate(np.argsort(vec_scores)[::-1])}

    # RRF 融合
    rrf_scores = {}
    for i in range(len(records)):
        rrf_scores[i] = (1/(k + bm25_ranking.get(i, len(records))) +
                         1/(k + vec_ranking.get(i, len(records))))

    top_indices = sorted(rrf_scores, key=rrf_scores.get, reverse=True)[:top_k]
    return [(rrf_scores[i], records[i]) for i in top_indices]
```

**影响文件**：`server/ai/ai_server.py`（改 `search_kb`，新增 `hybrid_search`），`requirements.txt`（新增 `rank-bm25`, `jieba`）

---

### 三步整合后的效果

```
用户提交代码（WA）
       ↓
1. 写入 user_error_log（Step 2）
       ↓
2. AI 分析请求触发 LangGraph
       ↓
3. tool_selector 触发 search_knowledge_base
       ↓
4. hybrid_search：BM25 + 向量 → RRF 融合（Step 3）
       ↓
5. 检索到：[两数之和思路] + [该用户历史：链表题总 off-by-one]（Step 2）
       ↓
6. Prompt 注入检索结果 → Qwen 生成个性化回复
       ↓
7. "你在哈希表题目上一共错了3次，上次也是忘记了 i!=j 的约束..."
```

---

### 实施优先级与工作量估算

| Step | 名称 | 工作量 | 毕设价值 | 依赖 |
|------|------|--------|---------|------|
| 1 | 构建知识库 | 1-2天 | ⭐⭐⭐ 基础，其他步骤依赖此步 | 无 |
| 2 | 错误记忆持久化 | 半天 | ⭐⭐⭐⭐ 个性化核心 | 无（独立） |
| 3 | Hybrid Search | 半天 | ⭐⭐⭐⭐⭐ 技术亮点，可做对比实验 | Step 1 |

**建议顺序**：Step 2 → Step 1 → Step 3（Step 2 最快，先有成就感）

---

### 毕设写法

> *"本系统在检索层采用稀疏-密集混合检索策略（Hybrid Retrieval），将基于 BM25 Okapi 的词频倒排检索与基于 DashScope text-embedding-v1 的语义向量检索通过 Reciprocal Rank Fusion（RRF）算法进行排名融合，相较于单一向量检索方法，在短查询和精确关键词场景下显著提升了召回率。同时，系统将用户历史错误模式持久化至本地数据库，结合题目知识图谱实现跨会话的个性化辅导，构成完整的 Personalized RAG（个性化检索增强生成）闭环。"*

---

### 待用户确认的问题

1. **知识库内容生成方式**：自动（Qwen 批量生成，质量一般但快）还是手动（质量高但需要你写50条文档）？
2. **Step 2 错误记忆**：是否需要展示给用户看（在"来时路"页面加一个"错误分析"Tab）？
3. **Hybrid Search 的 A/B 实验**：是否要在毕设里加一个对比实验（关闭/开启 BM25 对 AI 回复相关性的影响）？如果要做，需要设计评估指标。
4. **实施顺序确认**：是否按 Step 2 → Step 1 → Step 3 的顺序来？


