# -*- coding: utf-8 -*-
"""系统架构图 v4 — 清晰三层布局"""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
import matplotlib.font_manager as fm

FP = fm.FontProperties(fname='/System/Library/Fonts/STHeiti Medium.ttc')
fig, ax = plt.subplots(figsize=(22, 15))
ax.set_xlim(0, 22); ax.set_ylim(0, 15); ax.axis('off')
fig.patch.set_facecolor('#F8F9FC')

CL_BG='#EEF2FF'; CL_BD='#6677AA'
CM_BG='#FFFFFF'; CM_BD='#334477'
CE_BG='#FFF8EE'; CE_BD='#BB6600'
CD_BG='#F0FFF4'; CD_BD='#3A7A55'
CA='#334477'; CA2='#BB6600'

def box(x,y,w,h,bg,bd,lw=1.5,z=2):
    ax.add_patch(FancyBboxPatch((x,y),w,h,
        boxstyle="round,pad=0.15",lw=lw,ec=bd,fc=bg,zorder=z))

def t(x,y,s,fs=8.5,fw='normal',c='#1A2044',ha='left',va='top',z=5):
    ax.text(x,y,s,fontsize=fs,fontweight=fw,color=c,
            ha=ha,va=va,fontproperties=FP,zorder=z)

def layer(x,y,w,h,title,bg,bd):
    box(x,y,w,h,bg,bd,lw=2.2,z=1)
    t(x+0.22,y+h-0.28,title,fs=10.5,fw='bold',c=bd)

def mod(x,y,w,h,title,lines,bg=CM_BG,bd=CM_BD,tfs=9.5):
    box(x,y,w,h,bg,bd,z=3)
    t(x+w/2,y+h-0.28,title,fs=tfs,fw='bold',c='#1A2A5E',ha='center',z=4)
    for i,l in enumerate(lines):
        t(x+0.2,y+h-0.60-i*0.30,l,fs=8,c='#333355',z=4)

def arr(x1,y1,x2,y2,col=CA,rad=0.0,lw=1.5):
    ax.annotate('',xy=(x2,y2),xytext=(x1,y1),zorder=6,
        arrowprops=dict(arrowstyle='->',color=col,lw=lw,
                        connectionstyle=f'arc3,rad={rad}'))

def lbl(x,y,s,col=CA,fs=7.8,ha='left'):
    t(x,y,s,fs=fs,c=col,va='center',ha=ha)

# ═══════════════════════════════════════════════════════════
# 1. 表示层  y=12.2~14.7
# ═══════════════════════════════════════════════════════════
layer(0.3,12.2,21.4,2.5,'表示层  Presentation Layer',CL_BG,CL_BD)

mod(0.6,12.4,4.5,2.1,'Electron 主进程',
    ['• 桌面窗口管理',
     '• 子进程生命周期控制',
     '• IPC 消息分发',
     '• GrindLock 模式'])

mod(5.5,12.4,10.5,2.1,'React 渲染进程',
    ['• 代码编辑区                  • 题目列表 / 进度排行',
     '• AI 对话面板（多轮）         • 历史统计 Dashboard',
     '• 知识图谱                   • 复盘 ReviewPage / 数据中心'])

mod(16.4,12.4,5.0,2.1,'阿里云 DashScope',
    ['• qwen-plus（LLM 推理）',
     '• text_embedding_v1（向量化）'],
    bg=CE_BG,bd=CE_BD)

# 表示层内 IPC 箭头
arr(5.1,13.45,5.5,13.45)
lbl(4.6,13.65,'IPC')
lbl(4.45,13.30,'nodeIntegration')

# DashScope 双向
arr(16.4,13.2,16.2,13.2,col=CA2)
arr(16.2,13.45,16.4,13.45,col=CA2)
lbl(14.5,13.55,'DashScope SDK',col=CA2)

# ═══════════════════════════════════════════════════════════
# 2. 应用服务层  y=4.8~11.9
# ═══════════════════════════════════════════════════════════
layer(0.3,4.8,21.4,7.1,'应用服务层  Service Layer',CL_BG,CL_BD)

# ── 左列：Node.js ──────────────────────────────────────────
mod(0.6,5.1,4.5,6.5,'Node.js Express  端口 4000',
    ['• REST API 路由',
     '• 题目元数据 CRUD',
     '• 提交记录持久化',
     '• 记忆索引读写',
     '• 游戏化进度',
     '• LeetCode 提交代理',
     '• AI 请求转发代理'],bd='#2E6655')

# ── 中列：FastAPI（上）+ LangGraph（下）────────────────────
mod(5.5,8.5,6.5,2.7,'Python FastAPI  端口 8000',
    ['• /api/agent/analyze    • /api/agent/chat',
     '• /api/review/generate（SSE 流式复盘）',
     '• /api/tools/run        • /health'],bd='#553366')

mod(5.5,5.1,6.5,3.1,'LangGraph 状态机',
    ['① tool_selector    ⑤ reviewer',
     '② tool_executor    ⑥ adversary',
     '③ compile_error    ⑦ refiner',
     '④ debugger'])

# ── 右列：记忆模块（上）+ 混合 RAG（下）──────────────────
mod(12.4,8.5,9.0,2.7,'记忆管理模块',
    ['短时记忆：SESSION_MEMORY（进程内，session 隔离）',
     '长时记忆：habit / mastery / error_pattern',
     '          （每次提交后异步蒸馏，写入 SQLite）'])

mod(12.4,5.1,9.0,3.1,'混合 RAG 检索模块',
    ['• BM25（稀疏检索，词频-逆文档频率统计）',
     '• 向量相似度检索（text_embedding_v1，语义匹配）',
     '• RRF 倒数排名融合（BM25 + 向量，取 Top-3）',
     '• 检索结果注入 LLM Prompt 上下文'])

# ── 服务层内箭头 ───────────────────────────────────────────

# Node.js → FastAPI（HTTP 转发）
arr(5.1,9.8,5.5,9.8)
lbl(4.45,10.0,'HTTP :8000')
lbl(4.45,9.65,'转发 AI 请求')

# FastAPI → LangGraph
arr(8.75,8.5,8.75,8.2)
lbl(8.85,8.38,'调用状态机')

# LangGraph → RAG（search_knowledge_base）
arr(12.0,6.5,12.4,6.5)
lbl(11.0,6.72,'search_')
lbl(11.0,6.35,'knowledge_base')

# Node.js → 记忆模块（HTTP 记忆读写）
arr(5.1,7.0,12.4,9.2,rad=-0.15)
lbl(7.8,7.65,'HTTP 记忆读写')

# RAG ↔ DashScope（Embedding API）
arr(21.4,6.5,21.2,6.5,col=CA2)
arr(21.2,6.8,21.4,6.8,col=CA2)
lbl(21.45,6.95,'Embedding API',col=CA2,fs=7.5)
lbl(21.45,6.35,'（向量化查询）',col=CA2,fs=7.5)

# 表示层 → 服务层
arr(2.85,12.2,2.85,11.6)
lbl(2.95,11.95,'spawn 子进程')
arr(10.0,12.2,8.5,11.6)
lbl(9.2,12.05,'HTTP :4000  REST API')

# ═══════════════════════════════════════════════════════════
# 3. 数据层  y=0.3~4.5
# ═══════════════════════════════════════════════════════════
layer(0.3,0.3,21.4,4.2,'数据层  Data Layer',CD_BG,CD_BD)

mod(0.6,0.55,6.5,3.55,'SQLite  leetcode.db',
    ['• 题目元数据（50 题）',
     '• 用户提交记录',
     '• 错误历史',
     '• 游戏化进度（连续打卡 / 成就）',
     '• 长时记忆画像',
     '  （habit / mastery / error_pattern）'],
    bg='#F2FFF5',bd=CD_BD)

mod(7.5,0.55,6.5,3.55,'知识库  kb_vectors.json',
    ['• 50 道题算法知识文档',
     '• 稠密向量嵌入',
     '  （text_embedding_v1 预构建，离线生成）',
     '• BM25 内存索引',
     '  （服务启动时一次构建，进程级复用）'],
    bg='#F2FFF5',bd=CD_BD)

mod(14.4,0.55,7.0,3.55,'Prompt 模板  prompts/',
    ['• compile_error.yaml',
     '• debugger.yaml',
     '• reviewer.yaml',
     '• adversary.yaml',
     '• refiner.yaml',
     '• review_stages.yaml',
     '  （YAML 优先加载，缺失时硬编码兜底）'],
    bg='#F2FFF5',bd=CD_BD)

# 服务层 → 数据层
arr(2.85,4.8,2.85,4.1)
lbl(2.95,4.5,'SQLite3 读/写')

arr(10.75,4.8,10.75,4.1)
lbl(10.85,4.5,'加载向量 / 构建 BM25 索引')

arr(17.9,4.8,17.9,4.1)
lbl(18.0,4.5,'加载 YAML 模板')

plt.tight_layout(pad=0.2)
out='/Users/liyingying31/Downloads/LeetCodeQuest/design/arch_diagram.png'
plt.savefig(out,dpi=150,bbox_inches='tight',facecolor='#F8F9FC')
print('saved →',out)
