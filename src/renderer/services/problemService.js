import { get, post } from './api';

// ── 题目 ──────────────────────────────────────────────────────
export const getProblem = (slug) => get(`/api/problems/${slug}`);
export const getProblemsMap = () => get('/api/problems/map');

// ── 提交 ──────────────────────────────────────────────────────
export const submitCode = (payload) => post('/api/submit', payload);
export const checkSubmission = (id, slug) =>
  get(`/api/check/${id}?slug=${encodeURIComponent(slug)}`);

// ── 提示 ──────────────────────────────────────────────────────
export const unlockHint = (problemId) =>
  post(`/api/problems/${problemId}/hint/unlock`, {});

// ── 最佳用时 ──────────────────────────────────────────────────
export const getBestTime = (problemId) =>
  get(`/api/problems/${problemId}/best-time`);
export const saveBestTime = (problemId, seconds) =>
  post(`/api/problems/${problemId}/best-time`, { seconds });

// ── 完成标记 ─────────────────────────────────────────────────
export const markComplete = (problemId) =>
  post(`/api/problems/${problemId}/complete`, {});

// ── 笔记 ──────────────────────────────────────────────────────
export const getNote = (problemId) => get(`/api/notes/${problemId}`);
export const saveNote = (problemId, content) =>
  post(`/api/notes/${problemId}`, { content });
export const getAllNotes = () => get('/api/notes');

// ── 错题 ──────────────────────────────────────────────────────
export const getUnsolvedWrongProblems = () =>
  get('/api/wrong-problems/unsolved');
