import { useEffect, useState } from 'react';
import { todayStr, addDays, weekStart, daysBetween } from './format.js';

const base = (import.meta.env?.BASE_URL ?? '/') + 'data/';
const get = (f) => fetch(base + f, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
// Used when config.json is missing or has a typo, so the site still works.
const DEFAULT_CONFIG = {
  ftpWatts: 230, thresholdHr: 170,
  targets: { runKmPerWeek: 30, rideKmPerWeek: 200, sleepHours: 7, weightKg: [65, 60], ftpWattsPerKg: 3.5 },
  races: [],
};

export function useData() {
  const [data, setData] = useState(null);
  useEffect(() => {
    Promise.all(['activities.json', 'daily.json', 'profile.json', 'config.json', 'meta.json'].map(get)).then(
      ([activities, daily, profile, config, meta]) => setData(derive({
        activities: activities || [], daily: daily || [], profile: profile || {}, meta: meta || {},
        config: config ? { ...DEFAULT_CONFIG, ...config, targets: { ...DEFAULT_CONFIG.targets, ...config.targets } } : DEFAULT_CONFIG,
        configError: !config,
      }))
    );
  }, []);
  return data;
}

let routesPromise;
export function loadRoutes() {
  routesPromise ||= get('routes.json').then((r) => r || {});
  return routesPromise;
}
export const loadDetail = (id) => get(`details/${id}.json`);

function derive(d) {
  const today = todayStr();
  d.today = today;
  d.activities.forEach((a) => { a.date = a.start.slice(0, 10); });
  d.byDay = new Map(d.daily.map((r) => [r.date, r]));
  d.week0 = weekStart(today);
  d.weeks = weeklyTotals(d.activities, d.week0);
  d.first = d.activities.length ? d.activities[d.activities.length - 1].date : today;
  // Latest known weight: daily records, then profile
  const w = [...d.daily].reverse().find((r) => r.weight);
  d.weight = w?.weight || d.profile.weightKg || d.profile.stravaWeight;
  d.ftp = d.config.ftpWatts || d.profile.stravaFtp;
  return d;
}

export function weeklyTotals(acts, week0) {
  const map = new Map();
  for (const a of acts) {
    const wk = weekStart(a.date);
    if (!map.has(wk)) map.set(wk, blankWeek(wk));
    const w = map.get(wk);
    const s = a.sport;
    w.dist += a.dist || 0; w.time += a.time || 0; w.elev += a.elev || 0; w.load += a.load || a.re || 0; w.count++;
    w.by[s] ||= { dist: 0, time: 0, elev: 0, count: 0 };
    w.by[s].dist += a.dist || 0; w.by[s].time += a.time || 0; w.by[s].elev += a.elev || 0; w.by[s].count++;
  }
  // fill gaps back to the first week
  const keys = [...map.keys()].sort();
  if (keys.length) for (let k = keys[0]; k <= week0; k = addDays(k, 7)) if (!map.has(k)) map.set(k, blankWeek(k));
  if (!map.has(week0)) map.set(week0, blankWeek(week0));
  return [...map.values()].sort((a, b) => a.week.localeCompare(b.week));
}
const blankWeek = (week) => ({ week, dist: 0, time: 0, elev: 0, load: 0, count: 0, by: {} });

export function sportWeek(w, s, key = 'dist') {
  return w?.by[s]?.[key] || 0;
}

export function inRange(dateStr, range, today) {
  if (range === 'all') return true;
  const days = { '4w': 28, '3m': 91, '12m': 365 }[range];
  return daysBetween(dateStr, today) < days;
}

export const avg = (arr) => {
  const v = arr.filter((x) => x != null && !Number.isNaN(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export function dailyRange(d, from, to, key) {
  const out = [];
  for (let x = from; x <= to; x = addDays(x, 1)) {
    const r = d.byDay.get(x);
    out.push({ date: x, v: key ? (typeof key === 'function' ? key(r) : r?.[key]) : r });
  }
  return out;
}

// Best effort predictor: Riegel from the fastest qualifying run of the last 90 days.
export function riegelHalf(acts, today) {
  let best = null;
  for (const a of acts) {
    if (a.sport !== 'run' || !a.dist || !a.time || a.dist < 5000 || daysBetween(a.date, today) > 90) continue;
    const t = a.time * Math.pow(21097.5 / a.dist, 1.06);
    if (!best || t < best.t) best = { t, from: a };
  }
  return best;
}

// HRV normal range for a day: Coros only publishes it on some days, so carry the last one forward.
export function hrvRangeOn(d, date) {
  let best = null;
  for (const r of d.daily) {
    if (r.date > date) break;
    if (r.hrvLow != null) best = r;
  }
  return best ? { lo: best.hrvLow, hi: best.hrvHigh } : null;
}

// One resting HR definition used everywhere: 7-day average, with today's reading alongside.
export function restingHr(d) {
  const vals = [];
  for (let i = 0; i < 7; i++) { const r = d.byDay.get(addDays(d.today, -i)); if (r?.rhr) vals.push(r.rhr); }
  const today = d.byDay.get(d.today)?.rhr ?? d.byDay.get(addDays(d.today, -1))?.rhr ?? null;
  return { avg7: vals.length ? Math.round(avg(vals)) : null, today };
}
