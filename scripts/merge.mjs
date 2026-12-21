// Merge Strava, Garmin and Coros into the files the dashboard reads.
// Rides: Garmin > Coros > Strava. Everything else: Coros > Garmin > Strava.
import fs from 'node:fs';
import { readJson, writeJson, src, pub } from './lib.mjs';

const ORDER = { ride: ['garmin', 'coros', 'strava'], other: ['coros', 'garmin', 'strava'] };
const WINDOW_MIN = 15;

const minutes = (s) => new Date(s + 'Z').getTime() / 60000;
const fam = (a) => (a.sport === 'ride' ? 'ride' : a.sport);

export function merge() {
  const bySrc = {
    strava: readJson(src('strava-activities.json'), []),
    garmin: readJson(src('garmin-activities.json'), []),
    coros: readJson(src('coros-activities.json'), []),
  };
  const rank = (a, s) => (ORDER[a.sport === 'ride' ? 'ride' : 'other']).indexOf(s);

  // Every activity, tagged with source, best source first.
  const all = Object.entries(bySrc).flatMap(([s, list]) => list.filter((a) => a.start).map((a) => ({ ...a, _s: s, _m: minutes(a.start) })));
  all.sort((x, y) => rank(x, x._s) - rank(y, y._s));

  const groups = [];
  const buckets = new Map(); // day -> groups on that day, for fast matching
  for (const a of all) {
    const day = a.start.slice(0, 10);
    const near = [day, shiftDay(day, -1), shiftDay(day, 1)].flatMap((d) => buckets.get(d) || []);
    const g = near.find((g) => fam(g[0]) === fam(a) && Math.abs(g[0]._m - a._m) <= WINDOW_MIN && !g.some((x) => x._s === a._s));
    if (g) g.push(a);
    else {
      const ng = [a];
      groups.push(ng);
      if (!buckets.has(day)) buckets.set(day, []);
      buckets.get(day).push(ng);
    }
  }

  const routesIn = readJson(src('strava-routes.json'), {});
  const routes = {};
  fs.rmSync(pub('details'), { recursive: true, force: true });
  // Drop broken recordings: under 2 minutes and under 500 m (a watch started by mistake).
  const junk = (g) => g.every((a) => (a.time || 0) < 120 && (a.dist || 0) < 500);
  const activities = groups.filter((g) => !junk(g)).map((g) => {
    const [primary, ...rest] = g;
    const out = {};
    for (const a of [...rest].reverse()) Object.assign(out, a);
    Object.assign(out, primary);
    out.src = g.map((a) => a._s);
    // Strava names are usually the ones you edited, so they win.
    out.name = g.find((a) => a._s === 'strava')?.name || primary.name || rest.find((a) => a.name)?.name;
    for (const a of g) {
      if (a.stravaId) out.stravaId = a.stravaId;
      if (a.garminId) out.garminId = a.garminId;
      if (a.corosId) out.corosId = a.corosId;
      if (a._s === 'strava' && a.desc) out.desc = a.desc;
      if (a._s === 'strava' && a.gear) out.gear = a.gear;
    }
    const sid = g.find((a) => a._s === 'strava')?.id;
    if (sid && routesIn[sid]) routes[out.id] = routesIn[sid];
    if (sid && fs.existsSync(src(`details/${sid}.json`))) {
      fs.mkdirSync(pub('details'), { recursive: true });
      fs.copyFileSync(src(`details/${sid}.json`), pub(`details/${out.id}.json`));
      out.detail = 1;
    }
    delete out._s; delete out._m;
    return out;
  }).sort((a, b) => b.start.localeCompare(a.start));

  // ---------- Daily ----------
  const coros = readJson(src('coros-daily.json'), []);
  const garmin = readJson(src('garmin-daily.json'), []);
  const days = new Map();
  for (const r of garmin) days.set(r.date, { ...r, sleep: r.sleep && { ...r.sleep } });
  for (const r of coros) {
    const prev = days.get(r.date) || {};
    const merged = { ...prev, ...r };
    merged.sleep = r.sleep || prev.sleep;
    for (const k of ['bbHigh', 'bbLow', 'bbCharged', 'bbDrained', 'vo2Ride', 'floors']) if (prev[k] != null) merged[k] = prev[k];
    if (prev.weight != null && r.weight == null) merged.weight = prev.weight;
    merged.src = prev.date ? 'both' : 'coros';
    days.set(r.date, merged);
  }
  // Sleep, HRV and resting HR pulled each morning through the official Coros connector
  // (scripts/coros-mcp-import.py). These win over the Training Hub login, which has no sleep.
  for (const r of readJson(src('coros-sleep.json'), [])) {
    const prev = days.get(r.date) || { date: r.date, src: 'coros' };
    days.set(r.date, { ...prev, ...r, sleep: r.sleep || prev.sleep });
  }
  // Weigh-ins typed in from the scale app (data/sources/manual-weights.json).
  for (const r of readJson(src('manual-weights.json'), [])) {
    const prev = days.get(r.date) || { date: r.date };
    days.set(r.date, { ...prev, weight: r.weight });
  }
  const daily = [...days.values()].filter((r) => r.date).sort((a, b) => a.date.localeCompare(b.date));
  // Resting HR under 40 bpm is a bad reading for this athlete, not a real value.
  for (const r of daily) if (r.rhr != null && r.rhr < 40) delete r.rhr;

  const profile = readJson(src('profile.json'), {});
  writeJson(pub('activities.json'), activities);
  writeJson(pub('routes.json'), routes);
  writeJson(pub('daily.json'), daily);
  writeJson(pub('profile.json'), profile);
  console.log(`merged ${all.length} source activities into ${activities.length}, ${daily.length} days`);
  return { activities: activities.length, days: daily.length };
}

function shiftDay(d, n) {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

if (import.meta.url === `file://${process.argv[1]}`) merge();
