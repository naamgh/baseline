// Rule-based insights. Plain language, direct tone, no em dashes.
import { avg, sportWeek, riegelHalf, hrvRangeOn, restingHr } from './data.js';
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

// Plain-language recap of one week. Past weeks read in the past tense; an empty current week
// (a Monday morning) recaps last week and restates the targets instead of listing zeros.
export function weekSummary(d, w = d.weeks[d.weeks.length - 1]) {
  const t = d.config.targets || {};
  const current = w.week === d.week0;
  if (current && !w.count) {
    const prev = d.weeks[d.weeks.length - 2];
    const bits = [];
    if (prev?.count) bits.push(`Last week: ${km(prev.dist, 0)} km over ${prev.count} session${prev.count > 1 ? 's' : ''}.`);
    if (t.runKmPerWeek && prev) bits.push(hitText('Run', sportWeek(prev, 'run') / 1000, t.runKmPerWeek, true));
    if (t.rideKmPerWeek && prev) bits.push(hitText('Ride', sportWeek(prev, 'ride') / 1000, t.rideKmPerWeek, true));
    bits.push(`New week, nothing logged yet. Targets: ${t.runKmPerWeek} km running and ${t.rideKmPerWeek} km riding.`);
    return bits.join(' ');
  }
  const runs = w.by.run?.count || 0, rides = w.by.ride?.count || 0;
  const other = w.count - runs - rides;
  const parts = [];
  const list = [runs && `${runs} run${runs > 1 ? 's' : ''}`, rides && `${rides} ride${rides > 1 ? 's' : ''}`, other && `${other} other session${other > 1 ? 's' : ''}`].filter(Boolean);
  if (!w.count) parts.push(current ? 'Nothing logged yet this week.' : 'No sessions that week.');
  else parts.push(`${list.join(', ')}${current ? ' so far' : ''}: ${km(w.dist, 0)} km in ${dur(w.time, { short: true })}.`);
  const daysLeft = current ? 6 - dow(d.today) : 0;
  if (t.runKmPerWeek) parts.push(current ? goingText('Running', sportWeek(w, 'run') / 1000, t.runKmPerWeek, daysLeft, 1) : hitText('Run', sportWeek(w, 'run') / 1000, t.runKmPerWeek));
  if (t.rideKmPerWeek) parts.push(current ? goingText('Riding', sportWeek(w, 'ride') / 1000, t.rideKmPerWeek, daysLeft, 0) : hitText('Ride', sportWeek(w, 'ride') / 1000, t.rideKmPerWeek));
  const end = current ? d.today : addDays(w.week, 6);
  const sl = avg(recent(d, sleepMin, current ? dow(d.today) + 1 : 7, end));
  if (sl) {
    const tgt = (t.sleepHours || 7) * 60;
    parts.push(sl >= tgt ? `Sleep ${current ? 'is averaging' : 'averaged'} ${hm(sl)}, on target.` : `Sleep ${current ? 'is averaging' : 'averaged'} ${hm(sl)}, ${Math.round(tgt - sl)} min a night under your ${t.sleepHours || 7}h target.`);
  }
  return parts.join(' ');
}
function hitText(label, got, target, prevWeek) {
  const dp = target < 100 ? 1 : 0;
  return got >= target ? `${label} target hit${prevWeek ? ' last week' : ''} (${got.toFixed(dp)} km).` : `${label} target missed${prevWeek ? ' last week' : ''} by ${(target - got).toFixed(dp)} km.`;
}
function goingText(label, got, target, daysLeft, dp) {
  if (got >= target) return `${label} target done (${got.toFixed(dp)} of ${target} km).`;
  return `${label} ${got.toFixed(dp)} of ${target} km, ${(target - got).toFixed(dp)} to go${daysLeft ? ` with ${daysLeft} day${daysLeft > 1 ? 's' : ''} left` : ' and today is the last day'}.`;
}

// Morning call: go hard, keep it easy, or rest. Every reason is shown so the call can be checked.
export function readiness(d) {
  const t = d.config.targets || {};
  const yesterday = addDays(d.today, -1);
  const fresh = (r) => r && (r.date === d.today || r.date === yesterday);
  const latest = (f) => [...d.daily].reverse().find(f);
  const hrvRow = latest((r) => r.hrv);
  const sleepRow = latest((r) => r.sleep?.total);
  const loadRow = latest((r) => r.ratio != null);
  const recRow = latest((r) => r.recovery != null);
  const range = hrvRow ? hrvRangeOn(d, hrvRow.date) : null;
  const rhr = restingHr(d);
  const rhr28 = avg(recent(d, 'rhr', 28));
  const big = [], small = [], good = [];
  if (fresh(hrvRow) && range) {
    if (hrvRow.hrv < range.lo) big.push(`HRV ${hrvRow.hrv} ms is under your normal ${range.lo}-${range.hi}`);
    else if (hrvRow.hrv > range.hi) good.push(`HRV ${hrvRow.hrv} ms is above your normal range`);
    else good.push(`HRV ${hrvRow.hrv} ms is in your normal range`);
  }
  if (fresh(sleepRow)) {
    const m = sleepRow.sleep.total, tgt = (t.sleepHours || 7) * 60;
    if (m < 360) big.push(`only ${hm(m)} sleep`);
    else if (m < tgt) small.push(`${hm(m)} sleep, under ${t.sleepHours || 7}h`);
    else good.push(`${hm(m)} sleep`);
  }
  if (loadRow && daysBetween(loadRow.date, d.today) < 3) {
    if (loadRow.ratio > 1.5) big.push(`load ratio ${loadRow.ratio.toFixed(2)} is a spike`);
    else if (loadRow.ratio > 1.3) small.push(`load ratio ${loadRow.ratio.toFixed(2)} is high`);
  }
  if (fresh(recRow)) {
    if (recRow.recovery < 50) big.push(`Coros recovery at ${recRow.recovery}%`);
    else if (recRow.recovery < 75) small.push(`Coros recovery at ${recRow.recovery}%`);
  }
  if (rhr.avg7 && rhr28 && rhr.avg7 - rhr28 >= 4) small.push(`resting HR up ${Math.round(rhr.avg7 - rhr28)} bpm`);
  let call = 'hard', label = 'Good to go hard';
  if (big.length >= 2 || (recRow && fresh(recRow) && recRow.recovery < 50)) { call = 'rest'; label = 'Rest or very easy'; }
  else if (big.length || small.length >= 2) { call = 'easy'; label = 'Keep it easy'; }
  const known = [hrvRow, sleepRow, recRow].filter(fresh).length;
  if (!known) { call = 'unknown'; label = 'No fresh recovery data'; }
  return { call, label, reasons: [...big, ...small], good, hrvRow, range, sleepRow, loadRow, recRow, rhr };
}

// Each flag: { level: 'warn' | 'good' | 'info', area, title, body }
export function trendFlags(d) {
  const flags = [];
  const t = d.config.targets || {};

  const hrv3 = avg(recent(d, 'hrv', 3)), hrv28 = avg(recent(d, 'hrv', 28));
  const rng = hrvRangeOn(d, d.today);
  if (hrv3 && rng && hrv3 < rng.lo)
    flags.push({ level: 'warn', area: 'recovery', title: 'HRV dropping', body: `3-day HRV ${Math.round(hrv3)} ms is under your normal range of ${rng.lo}-${rng.hi} ms.` });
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
