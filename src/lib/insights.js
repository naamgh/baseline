// Rule-based insights. Plain language, direct tone, no em dashes.
import { avg, sportWeek, riegelHalf } from './data.js';
import { addDays, dow, hm, dur, daysBetween, parseHms, km } from './format.js';

export function recent(d, key, n, end = d.today) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = d.byDay.get(addDays(end, -i));
    const v = typeof key === 'function' ? key(r) : r?.[key];
    if (v != null) out.push(v);
  }
  return out;
}
export const sleepMin = (r) => r?.sleep?.total;

export function weekSummary(d) {
  const w = d.weeks[d.weeks.length - 1];
  const t = d.config.targets || {};
  const runs = w.by.run?.count || 0, rides = w.by.ride?.count || 0;
  const other = w.count - runs - rides;
  const runKm = sportWeek(w, 'run') / 1000, rideKm = sportWeek(w, 'ride') / 1000;
  const parts = [];
  if (!w.count) parts.push('Nothing logged yet this week.');
  else {
    const bits = [runs && `${runs} run${runs > 1 ? 's' : ''}`, rides && `${rides} ride${rides > 1 ? 's' : ''}`, other && `${other} other session${other > 1 ? 's' : ''}`].filter(Boolean);
    parts.push(`${bits.join(', ')} so far: ${km(w.dist, 0)} km in ${dur(w.time, { short: true })}.`);
  }
  const daysLeft = 6 - dow(d.today);
  if (t.runKmPerWeek) {
    const gap = t.runKmPerWeek - runKm;
    parts.push(gap <= 0 ? `Run target done (${runKm.toFixed(1)} of ${t.runKmPerWeek} km).` : `Running ${runKm.toFixed(1)} of ${t.runKmPerWeek} km, ${gap.toFixed(1)} km to go${daysLeft ? ` with ${daysLeft} day${daysLeft > 1 ? 's' : ''} left` : ' and today is the last day'}.`);
  }
  if (t.rideKmPerWeek) {
    const gap = t.rideKmPerWeek - rideKm;
    parts.push(gap <= 0 ? `Ride target done (${rideKm.toFixed(0)} of ${t.rideKmPerWeek} km).` : `Riding ${rideKm.toFixed(0)} of ${t.rideKmPerWeek} km, ${gap.toFixed(0)} km short.`);
  }
  const sl = avg(recent(d, sleepMin, 7));
  if (sl) {
    const tgt = (t.sleepHours || 7) * 60;
    parts.push(sl >= tgt ? `Sleep is averaging ${hm(sl)}, on target.` : `Sleep is averaging ${hm(sl)}, ${Math.round(tgt - sl)} min a night under your ${t.sleepHours || 7}h target.`);
  }
  const hrv = recent(d, 'hrv', 3);
  const last = [...d.daily].reverse().find((r) => r.hrv);
  if (hrv.length && last) {
    const a = avg(hrv);
    if (last.hrvLow && a < last.hrvLow) parts.push(`HRV is ${Math.round(a)} ms, below your normal range. Keep the next session easy.`);
    else if (last.hrvHigh && a > last.hrvHigh) parts.push(`HRV is ${Math.round(a)} ms, above your normal range.`);
    else parts.push(`HRV is ${Math.round(a)} ms, inside your normal range.`);
  }
  return parts.join(' ');
}

// Each flag: { level: 'warn' | 'good' | 'info', area, title, body }
export function trendFlags(d) {
  const flags = [];
  const t = d.config.targets || {};

  const hrv3 = avg(recent(d, 'hrv', 3)), hrv28 = avg(recent(d, 'hrv', 28));
  const lastHrv = [...d.daily].reverse().find((r) => r.hrvLow);
  if (hrv3 && lastHrv?.hrvLow && hrv3 < lastHrv.hrvLow)
    flags.push({ level: 'warn', area: 'recovery', title: 'HRV dropping', body: `3-day HRV ${Math.round(hrv3)} ms is under your normal range of ${lastHrv.hrvLow}-${lastHrv.hrvHigh} ms.` });
  else if (hrv3 && hrv28 && hrv3 < hrv28 * 0.9)
    flags.push({ level: 'warn', area: 'recovery', title: 'HRV trending down', body: `3-day HRV is ${Math.round((1 - hrv3 / hrv28) * 100)}% under your 4-week average.` });
  else if (hrv3 && hrv28 && hrv3 > hrv28 * 1.08)
    flags.push({ level: 'good', area: 'recovery', title: 'HRV is up', body: `3-day HRV is ${Math.round((hrv3 / hrv28 - 1) * 100)}% over your 4-week average. Good day to push.` });

  const rhr3 = avg(recent(d, 'rhr', 3)), rhr28 = avg(recent(d, 'rhr', 28));
  if (rhr3 && rhr28 && rhr3 - rhr28 >= 4)
    flags.push({ level: 'warn', area: 'heart', title: 'Resting HR up', body: `Resting HR is ${Math.round(rhr3 - rhr28)} bpm over your 4-week average. Could be fatigue, heat or something coming on.` });

  const lastLoad = [...d.daily].reverse().find((r) => r.ratio != null);
  if (lastLoad && daysBetween(lastLoad.date, d.today) < 4) {
    if (lastLoad.ratio >= 1.5) flags.push({ level: 'warn', area: 'load', title: 'Load spike', body: `7-day load is ${lastLoad.ratio.toFixed(2)}x your 6-week load. Above 1.5 is where injuries happen.` });
    else if (lastLoad.ratio < 0.8) flags.push({ level: 'info', area: 'load', title: 'Load dropping', body: `Load ratio is ${lastLoad.ratio.toFixed(2)}. Fine for a taper or recovery week, not for a build.` });
  }

  const sl = recent(d, sleepMin, 7);
  if (sl.length >= 3) {
    const tgt = (t.sleepHours || 7) * 60;
    const debt = sl.reduce((a, v) => a + Math.max(0, tgt - v), 0);
    if (debt >= 120) flags.push({ level: 'warn', area: 'sleep', title: 'Sleep debt building', body: `${hm(debt)} short of ${t.sleepHours || 7}h over the last ${sl.length} tracked nights.` });
  }

  const lastAct = d.activities[0];
  if (lastAct) {
    const gap = daysBetween(lastAct.date, d.today);
    if (gap >= 4) flags.push({ level: 'info', area: 'load', title: `${gap} days off`, body: 'No sessions logged in a while. Planned rest, or time to get moving?' });
  }

  // Weekly target pacing for the current week
  const w = d.weeks[d.weeks.length - 1];
  const frac = (dow(d.today) + 1) / 7;
  if (t.runKmPerWeek && dow(d.today) >= 3) {
    const run = sportWeek(w, 'run') / 1000;
    if (run < t.runKmPerWeek * frac * 0.6) flags.push({ level: 'warn', area: 'run', title: 'Run volume behind', body: `${run.toFixed(1)} of ${t.runKmPerWeek} km by ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][dow(d.today)]}.` });
  }

  // Run volume jump week on week
  const prev = d.weeks[d.weeks.length - 2];
  if (prev) {
    const a = sportWeek(prev, 'run'), b = sportWeek(d.weeks[d.weeks.length - 3] || {}, 'run');
    if (b > 5000 && a > b * 1.3) flags.push({ level: 'info', area: 'run', title: 'Big run jump last week', body: `Running went up ${Math.round((a / b - 1) * 100)}% on the week before. Hold it steady this week.` });
  }

  const prs = d.activities.filter((a) => daysBetween(a.date, d.today) < 7).reduce((s, a) => s + (a.prs || 0), 0);
  if (prs) flags.push({ level: 'good', area: 'goal', title: `${prs} Strava PR${prs > 1 ? 's' : ''} in 7 days`, body: 'Segment and best effort PRs from your last week of sessions.' });

  return flags;
}

export function goalStatus(d) {
  const races = (d.config.races || []).map((r) => {
    const days = daysBetween(d.today, r.date);
    return { ...r, days, weeks: Math.floor(days / 7), goalSec: parseHms(r.goal) };
  }).filter((r) => r.days >= 0).sort((a, b) => a.days - b.days);
  const coros = d.profile.coros?.predictions?.half;
  const riegel = riegelHalf(d.activities, d.today);
  return { races, halfPrediction: coros || riegel?.t, halfSource: coros ? 'Coros EvoLab' : riegel ? 'estimated from recent runs' : null, riegel };
}
