// Garmin: official Garmin Connect Personal API.
// Secret: GARMIN_API_KEY (created on the Garmin Connect website)
import { http, readJson, writeJson, src, clean, upsert, upsertDaily, today, addDays, ranges, pick, findArray, num, shape, sleep } from './lib.mjs';

const BASE = 'https://personal.connectapi.garmin.com';
const HISTORY_START = '2024-01-01';

const TYPE = {
  road_biking: ['ride'], cycling: ['ride'], gravel_cycling: ['ride', 'gravel'], mountain_biking: ['ride', 'mtb'],
  indoor_cycling: ['ride', 'indoor'], virtual_ride: ['ride', 'virtual'], e_bike_fitness: ['ride', 'ebike'],
  running: ['run'], trail_running: ['run', 'trail'], treadmill_running: ['run', 'indoor'], track_running: ['run', 'track'],
  lap_swimming: ['swim'], open_water_swimming: ['swim', 'open'], strength_training: ['strength'],
  walking: ['walk'], hiking: ['walk', 'hike'],
};

export async function fetchGarmin({ full = false } = {}) {
  const key = process.env.GARMIN_API_KEY;
  if (!key) return { ok: false, skipped: true, note: 'GARMIN_API_KEY not set' };

  let token;
  try {
    token = await http(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
      method: 'POST', headers: { Authorization: `ApiKey ${key}` },
    }, { label: 'garmin token' });
  } catch (e) {
    return { ok: false, keyProblem: e.status === 401 || e.status === 403, note: e.status === 401 || e.status === 403 ? 'Garmin key rejected - it may have expired' : e.message };
  }
  token = typeof token === 'string' ? token.trim() : token?.access_token || token?.token;
  const H = { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
  const get = (path, label) => http(BASE + path, H, { label: 'garmin ' + label });

  const state = readJson(src('garmin-state.json'), {});
  const end = today();
  const start = full || !state.backfilled ? HISTORY_START : addDays(end, -14);
  const errors = [];

  // ---------- Activities ----------
  let acts = readJson(src('garmin-activities.json'), []);
  const fresh = [];
  try {
    for (let i = 0; i < 5000; i += 100) {
      const page = await get(`/activitylist-service/activities/search/activities?start=${i}&limit=100&startDate=${start}&endDate=${end}`, 'activities');
      const list = findArray(page);
      if (i === 0) shape('garmin activity', list[0]);
      if (!list.length) break;
      for (const a of list) {
        const typeKey = a.activityType?.typeKey || pick(a, ['typeKey']) || 'other';
        const [sport, sub] = TYPE[typeKey] || [typeKey.includes('cycl') || typeKey.includes('bik') ? 'ride' : typeKey.includes('run') ? 'run' : 'other', typeKey];
        fresh.push(clean({
          id: 'g' + a.activityId, src: ['garmin'], garminId: String(a.activityId), name: a.activityName, sport, sub, type: typeKey,
          start: String(a.startTimeLocal || '').replace(' ', 'T'), dist: num(a.distance), time: num(a.movingDuration ?? a.duration),
          elapsed: num(a.elapsedDuration ?? a.duration), elev: num(a.elevationGain), speed: num(a.averageSpeed), maxSpeed: num(a.maxSpeed),
          hr: num(a.averageHR), maxHr: num(a.maxHR), watts: num(a.avgPower ?? a.averagePower), np: num(a.normPower ?? a.normalizedPower),
          maxWatts: num(a.maxPower), tss: num(a.trainingStressScore), if: num(a.intensityFactor),
          cad: num(a.averageBikingCadenceInRevPerMinute ?? a.averageRunningCadenceInStepsPerMinute),
          kcal: num(a.calories), load: num(a.activityTrainingLoad), te: num(a.aerobicTrainingEffect), ate: num(a.anaerobicTrainingEffect),
          indoor: sub === 'indoor' || sub === 'virtual' || undefined,
          lat: num(a.startLatitude), lng: num(a.startLongitude), device: a.deviceName || undefined,
        }));
      }
      if (list.length < 100) break;
      await sleep(300);
    }
    acts = upsert(acts, fresh);
  } catch (e) { errors.push(e.message); }

  // ---------- Daily health ----------
  let daily = readJson(src('garmin-daily.json'), []);
  const rows = new Map();
  const row = (d) => { if (!rows.has(d)) rows.set(d, { date: d }); return rows.get(d); };
  const date = (o) => String(pick(o, ['calendarDate', 'summaryDate', 'date', 'startDate']) || '').slice(0, 10);

  for (const [a, b] of ranges(start, end, 28)) {
    const tasks = [
      ['daily summaries', `/usersummary-service/v2/dailysummaries?startDate=${a}&endDate=${b}`, (o) => clean(Object.assign(row(date(o)), {
        steps: num(pick(o, ['totalSteps'])), rhr: num(pick(o, ['restingHeartRate'])), stress: num(pick(o, ['averageStressLevel'])),
        bbHigh: num(pick(o, ['bodyBatteryHighestValue'])), bbLow: num(pick(o, ['bodyBatteryLowestValue'])),
        kcal: num(pick(o, ['activeKilocalories'])), floors: num(pick(o, ['floorsAscended'])),
      }))],
      ['sleep', `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`, (o) => {
        const s = (k) => { const v = num(pick(o, [k])); return v == null ? undefined : Math.round(v / 60); };
        const total = s('sleepTimeSeconds');
        if (!total) return;
        row(date(o)).sleep = clean({ total, deep: s('deepSleepSeconds'), light: s('lightSleepSeconds'), rem: s('remSleepSeconds'), awake: s('awakeSleepSeconds'), score: num(pick(o, ['value', 'overallScore'])) });
      }],
      ['hrv', `/hrv-service/hrv/daily/${a}/${b}`, (o) => clean(Object.assign(row(date(o)), {
        hrv: num(pick(o, ['lastNightAvg'])), hrvBase: num(pick(o, ['weeklyAvg'])), hrvLow: num(pick(o, ['balancedLow'])), hrvHigh: num(pick(o, ['balancedUpper'])),
      }))],
      ['body battery', `/wellness-service/wellness/bodyBattery/reports/daily?startDate=${a}&endDate=${b}`, (o) => clean(Object.assign(row(date(o)), {
        bbCharged: num(pick(o, ['charged'])), bbDrained: num(pick(o, ['drained'])),
      }))],
      ['weight', `/weight-service/weight/range/${a}/${b}`, (o) => {
        const w = num(pick(o, ['weight']));
        if (w) row(date(o)).weight = Math.round((w > 1000 ? w / 1000 : w) * 10) / 10;
      }],
      ['vo2', `/metrics-service/metrics/maxmet/daily/${a}/${b}`, (o) => clean(Object.assign(row(date(o)), {
        vo2: num(o.generic?.vo2MaxPreciseValue ?? o.generic?.vo2MaxValue), vo2Ride: num(o.cycling?.vo2MaxPreciseValue ?? o.cycling?.vo2MaxValue),
      }))],
    ];
    for (const [label, path, apply] of tasks) {
      try {
        const res = await get(path, label);
        const list = findArray(res);
        shape('garmin ' + label, list[0] ?? res);
        for (const o of list) if (date(o)) apply(o);
      } catch (e) { if (!errors.some((x) => x.startsWith(label))) errors.push(`${label}: ${e.message}`); }
      await sleep(250);
    }
  }
  daily = upsertDaily(daily, [...rows.values()].filter((r) => Object.keys(r).length > 1).map((r) => ({ ...r, src: 'garmin' })));

  writeJson(src('garmin-activities.json'), acts);
  writeJson(src('garmin-daily.json'), daily);
  writeJson(src('garmin-state.json'), { ...state, backfilled: state.backfilled || errors.length === 0, lastOk: new Date().toISOString() });
  return { ok: true, count: acts.length, added: fresh.length, days: daily.length, errors };
}
