import { API_BASE, AI_BASE } from '../config';

// ── 统一 fetch 封装：超时 + 错误处理 ──────────────────────────
const DEFAULT_TIMEOUT = 8000;

async function request(url, options = {}, timeout = DEFAULT_TIMEOUT) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

export async function get(path, { base = API_BASE, timeout } = {}) {
  return request(`${base}${path}`, {}, timeout);
}

export async function post(path, body, { base = API_BASE, timeout } = {}) {
  return request(
    `${base}${path}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    timeout,
  );
}

export async function del(path, { base = API_BASE, timeout } = {}) {
  return request(`${base}${path}`, { method: 'DELETE' }, timeout);
}

export { API_BASE, AI_BASE };
