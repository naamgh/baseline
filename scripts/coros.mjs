// Coros: Training Hub web API (unofficial, same calls the Training Hub website makes).
// Secrets: COROS_EMAIL, COROS_PASSWORD, optional COROS_REGION ("eu" for European accounts)
import crypto from 'node:crypto';
import { http, readJson, writeJson, src, clean, upsert, upsertDaily, today, addDays, pick, findArray, num, shape } from './lib.mjs';

const SPORT = { 100: ['run'], 101: ['run', 'indoor'], 102: ['run', 'trail'], 103: ['run', 'track'], 104: ['walk', 'hike'],
  200: ['ride'], 201: ['ride', 'indoor'], 202: ['ride', 'ebike'], 203: ['ride', 'gravel'], 204: ['ride', 'mtb'],
  300: ['swim'], 301: ['swim', 'open'], 402: ['strength'], 900: ['walk'] };

const ymd = (d) => d.replaceAll('-', '');
const iso = (n) => { const s = String(n); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`; };

export async function fetchCoros({ full = false } = {}) {
  const { COROS_EMAIL: email, COROS_PASSWORD: pw, COROS_REGION: region } = process.env;
  if (!email || !pw) return { ok: false, skipped: true, note: 'Coros secrets not set yet' };
  const BASE = region === 'eu' ? 'https://teameuapi.coros.com' : 'https://teamapi.coros.com';

  const login = await http(`${BASE}/account/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account: email, accountType: 2, pwd: crypto.createHash('md5').update(pw).digest('hex') }),
  }, { label: 'coros login' });
  const token = login?.data?.accessToken;
  if (!token) return { ok: false, note: `Coros login failed: ${login?.message || 'no token'}` };
  const H = { headers: { accessToken: token } };
  const get = (path, label) => http(BASE + path, H, { label: 'coros ' + label });
  const errors = [];

  // ---------- Activities ----------
  let acts = readJson(src('coros-activities.json'), []);
  const state = readJson(src('coros-state.json'), {});
  const stopAt = full || !state.backfilled ? '0000' : addDays(today(), -14);
  const fresh = [];
  try {
    for (let p = 1; p < 200; p++) {
      const res = await get(`/activity/query?size=100&pageNumber=${p}`, 'activities');
      const list = res?.data?.dataList || findArray(res);
      if (p === 1) shape('coros activity', list[0]);
      if (!list.length) break;
      let done = false;
      for (const a of list) {
        const [sport, sub] = SPORT[a.sportType] || ['other', String(a.sportType)];
        const tz = num(a.startTimezone) ?? 40; // quarter hours, 40 = UTC+10
        const startMs = (num(a.startTime) || 0) * 1000 + tz * 15 * 60000;
        const start = startMs ? new Date(startMs).toISOString().slice(0, 19) : iso(a.date) + 'T00:00:00';
        if (start.slice(0, 10) < stopAt) { done = true; break; }
        fresh.push(clean({
          id: 'c' + a.labelId, src: ['coros'], corosId: String(a.labelId), name: a.name, sport, sub, type: String(a.sportType),
          start, dist: num(a.distance), time: num(a.workoutTime ?? a.totalTime), elapsed: num(a.totalTime),
          elev: num(a.ascent ?? a.totalAscent), hr: num(a.avgHr), maxHr: num(a.maxHr), speed: num(a.avgSpeed) && num(a.avgSpeed) > 30 ? 1000 / num(a.avgSpeed) : num(a.avgSpeed),
          watts: num(a.avgPower), cad: num(a.avgCadence), kcal: num(a.calorie) ? Math.round(num(a.calorie) / 1000) : undefined,
          load: num(a.trainingLoad), indoor: sub === 'indoor' || undefined,
        }));
      }
      if (done || list.length < 100) break;
    }
    acts = upsert(acts, fresh);
  } catch (e) { errors.push(e.message); }

  // ---------- Daily: HRV, resting HR, load, VO2max ----------
  let daily = readJson(src('coros-daily.json'), []);
  const rows = [];
  const mapDay = (o) => {
    const d = pick(o, ['happenDay', 'date']);
    if (!d) return;
    rows.push(clean({
      date: iso(d), src: 'coros',
      hrv: num(pick(o, ['avgSleepHrv', 'sleepHrvAvg'])), hrvBase: num(pick(o, ['sleepHrvBase', 'baseline'])),
      // No HRV range here: the per-day lists aren't the official normal range and gave wrong bands.
      rhr: num(pick(o, ['testRhr', 'rhr'])), load7: num(pick(o, ['ati'])), load42: num(pick(o, ['cti'])),
      ratio: num(pick(o, ['trainingLoadRatio'])), vo2: num(pick(o, ['vo2max'])),
      recovery: num(pick(o, ['recoveryPct'])), dayLoad: num(pick(o, ['trainingLoad'])),
    }));
  };
  const end = today();
  const start = full || !state.backfilled ? addDays(end, -365) : addDays(end, -21);
  // Training Hub has used a few endpoints for daily history over time; try each.
  for (const [label, path] of [
    ['analyse', '/analyse/query'],
    ['day detail', `/analyse/dayDetail/query?startDay=${ymd(start)}&endDay=${ymd(end)}`],
    ['analyse range', `/analyse/query?startDay=${ymd(start)}&endDay=${ymd(end)}`],
  ]) {
    try {
      const res = await get(path, label);
      shape('coros ' + label, res?.data ?? res);
      const list = res?.data?.dayList || res?.data?.t7dayList || findArray(res?.data);
      list.forEach(mapDay);
    } catch (e) { console.log(`  coros ${label}: ${e.message}`); }
  }
  daily = upsertDaily(daily, rows.filter((r) => Object.keys(r).length > 2));

  // Current EvoLab predictions
  try {
    const dash = await get('/dashboard/query', 'dashboard');
    shape('coros dashboard', dash?.data);
    const profile = readJson(src('profile.json'), {});
    const preds = {};
    for (const r of findArray(dash?.data?.summaryInfo?.runScoreList || [])) {
      const t = num(r.duration);
      if (r.type === 1) preds['marathon'] = t; if (r.type === 2) preds['half'] = t;
      if (r.type === 4) preds['10k'] = t; if (r.type === 5) preds['5k'] = t;
    }
    if (Object.keys(preds).length) profile.coros = { ...profile.coros, predictions: { ...profile.coros?.predictions, ...preds } };
    const si = dash?.data?.summaryInfo || {};
    shape('coros sleepHrvData', si.sleepHrvData);
    const vo2 = num(pick(si, ['vo2max', 'vo2Max']));
    if (vo2) profile.coros = { ...profile.coros, vo2 };
    if (num(si.lthr)) profile.coros = { ...profile.coros, thresholdHr: num(si.lthr) };
    if (num(si.ltsp)) profile.coros = { ...profile.coros, thresholdPace: num(si.ltsp) };
    // Today's snapshot, so history builds up even if no history endpoint answers.
    const hrvD = si.sleepHrvData || {};
    const snap = clean({
      date: today(), src: 'coros', rhr: num(si.rhr), recovery: num(si.recoveryPct),
      hrv: num(pick(hrvD, ['avgSleepHrv', 'sleepHrvAvg'])), hrvBase: num(pick(hrvD, ['sleepHrvBase', 'baseline'])),
      ...hrvRange(hrvD.sleepHrvAllIntervalList),
    });
    console.log('  coros hrv sample:', JSON.stringify({ avg: hrvD.avgSleepHrv, base: hrvD.sleepHrvBase, all: hrvD.sleepHrvAllIntervalList, iv: hrvD.sleepHrvIntervalBase }));
    if (Object.keys(snap).length > 2) daily = upsertDaily(daily, [snap]);
    writeJson(src('profile.json'), profile);
  } catch (e) { errors.push(e.message); }

  writeJson(src('coros-activities.json'), acts);
  writeJson(src('coros-daily.json'), daily);
  writeJson(src('coros-state.json'), { ...state, backfilled: state.backfilled || errors.length === 0 });
  return { ok: errors.length === 0, count: acts.length, added: fresh.length, days: daily.length, errors };
}

// Coros gives the HRV zones as boundaries, e.g. [5, 23, 36, 62, 111]. The normal range is the
// second-to-last band: 36 to 62 here.
function hrvRange(list) {
  if (!Array.isArray(list) || list.length < 2) return {};
  const n = list.length;
  const [lo, hi] = n >= 4 ? [list[n - 3], list[n - 2]] : [list[0], list[n - 1]];
  return { hrvLow: num(lo), hrvHigh: num(hi) };
}
