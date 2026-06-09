# LeetCodeQuest

A desktop LeetCode practice companion with AI-powered code review, knowledge base, and progress tracking.

Built with Electron + React + Node.js + Python.

## Features

- **LeetCode Integration** — Browse, search, and solve problems directly from the desktop app
- **AI Code Review** — Multi-agent review system (Anthropic Claude + DeepSeek) that analyzes your submissions
- **Knowledge Base** — RAG-powered Q&A over your past solutions and mistakes
- **Progress Tracking** — Statistics dashboard, streak tracking, spaced repetition for wrong problems
- **Email Reminders** — Scheduled daily reminders with review suggestions

## Tech Stack

| Layer | Tech |
|-------|------|
| Desktop | Electron |
| Frontend | React, Ant Design, React Flow |
| Backend | Node.js, Express, GraphQL |
| AI | Python, LangChain, Anthropic/DeepSeek API |
| Database | SQLite (local), better-sqlite3 |
| Build | Webpack, electron-builder |

## Architecture

```
┌─────────────────────────────────────────────────┐
│                  Electron App                    │
│  ┌──────────────┐         ┌───────────────────┐  │
│  │  React UI    │◄──IPC──►│  Main Process     │  │
│  │  (Renderer)  │         │  (Node.js)        │  │
│  └──────────────┘         └────────┬──────────┘  │
└────────────────────────────────────┼──────────────┘
                                     │
              ┌──────────────────────┼──────────────────┐
              ▼                      ▼                   ▼
     ┌─────────────────┐   ┌────────────────┐  ┌────────────────┐
     │  Express Server │   │   Python AI    │  │   SQLite DB    │
     │  (LeetCode API) │   │  Multi-Agent   │  │  (Local Data)  │
     └─────────────────┘   └────────────────┘  └────────────────┘
```

## Getting Started

```bash
# Install dependencies
npm install
cd server && npm install
cd ../server/ai && pip install -r requirements.txt

# Set up environment
cp .env.example .env
# Edit .env with your API keys

# Run (dev mode, starts everything)
npm run dev

# Build desktop app
npm run dist
```

## Project Status

Active development. This started as a graduation project and is evolving into a full-featured LeetCode practice tool.

## License

MIT
