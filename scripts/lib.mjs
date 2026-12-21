// Shared helpers for the data fetchers. No dependencies: Node 22 has fetch built in.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const SRC = path.join(ROOT, 'data', 'sources');
export const PUB = path.join(ROOT, 'public', 'data');
fs.mkdirSync(SRC, { recursive: true });
fs.mkdirSync(PUB, { recursive: true });

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}
export const src = (name) => path.join(SRC, name);
export const pub = (name) => path.join(PUB, name);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function http(url, opts = {}, { retries = 2, label = '' } = {}) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, opts);
    if (res.status === 429 && i < retries) { await sleep(15000 * (i + 1)); continue; }
    if (res.status >= 500 && i < retries) { await sleep(3000 * (i + 1)); continue; }
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300);
      const err = new Error(`${label || url} -> HTTP ${res.status}: ${body}`);
      err.status = res.status;
      throw err;
    }
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
  }
}

// Dates are handled as plain YYYY-MM-DD strings in Sydney time.
export const TZ = 'Australia/Sydney';
export function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}
export function addDays(d, n) {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function ranges(start, end, size) {
  const out = [];
  for (let a = start; a <= end; a = addDays(a, size)) {
    const b = addDays(a, size - 1);
    out.push([a, b > end ? end : b]);
  }
  return out;
}

// Search an unknown JSON shape for the first value under any of the given keys.
export function pick(obj, keys, depth = 4) {
  if (obj == null || typeof obj !== 'object' || depth < 0) return undefined;
  for (const k of keys) if (obj[k] != null && typeof obj[k] !== 'object') return obj[k];
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object') {
      const r = pick(v, keys, depth - 1);
      if (r != null) return r;
    }
  }
  return undefined;
}
// Find the first array of objects inside an unknown response.
export function findArray(obj, depth = 3) {
  if (Array.isArray(obj)) return obj;
  if (!obj || typeof obj !== 'object' || depth < 0) return [];
  for (const v of Object.values(obj)) if (Array.isArray(v) && v.length && typeof v[0] === 'object') return v;
  for (const v of Object.values(obj)) {
    const r = findArray(v, depth - 1);
    if (r.length) return r;
  }
  return [];
}
export function clean(o) {
  for (const k of Object.keys(o)) if (o[k] == null || o[k] === '' || Number.isNaN(o[k])) delete o[k];
  return o;
}
export const num = (v) => (v == null || v === '' || Number.isNaN(+v) ? undefined : +v);

// Log the shape (keys only) of a response once, so a failing mapping can be fixed from the Action log.
const seen = new Set();
export function shape(label, obj) {
  if (seen.has(label)) return;
  seen.add(label);
  const s = (o, d = 0) => Array.isArray(o) ? `[${o.length ? s(o[0], d) : ''}]`
    : o && typeof o === 'object' && d < 2 ? `{${Object.keys(o).slice(0, 40).map((k) => k + (typeof o[k] === 'object' ? ':' + s(o[k], d + 1) : '')).join(',')}}`
    : typeof o;
  console.log(`  shape ${label}: ${s(obj).slice(0, 1500)}`);
}

// Upsert records by key, newest record wins.
export function upsert(list, incoming, key = 'id') {
  const map = new Map(list.map((r) => [r[key], r]));
  for (const r of incoming) map.set(r[key], { ...map.get(r[key]), ...r });
  return [...map.values()];
}
export function upsertDaily(list, incoming) {
  const map = new Map(list.map((r) => [r.date, r]));
  for (const r of incoming) {
    const prev = map.get(r.date) || {};
    const merged = { ...prev, ...r };
    if (prev.sleep || r.sleep) merged.sleep = { ...prev.sleep, ...r.sleep };
    map.set(r.date, merged);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function family(sport) {
  return sport === 'ride' ? 'ride' : sport === 'run' ? 'run' : sport;
}
