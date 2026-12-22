import { useMemo } from 'react';
import { Card, CardHead, Num } from '../components/ui.jsx';
import { Segments } from '../components/charts.jsx';
import { SLEEP_STAGES } from '../lib/colors.js';
import { addDays, dayName, fmtDate, dur, hm, dow } from '../lib/format.js';
import { sportWeek } from '../lib/data.js';
import { trendFlags, goalStatus, readiness } from '../lib/insights.js';
import { buildInsights } from '../lib/deepInsights.js';
import { weeklyWeights } from '../components/WeightChart.jsx';

// The overview answers three questions, in order: how am I today, am I on track this week,
// am I on track for my goals. Everything else lives on its own tab.

const INFO = {
  today: 'A rule of thumb, not a prescription. Rest when two big warning signs line up (HRV under your normal range, under 6 hours sleep, a load spike, or Coros recovery under 50%). Keep it easy with one big sign or two small ones. Otherwise go hard.',
};

export default function Overview({ d, go }) {
  const t = d.config.targets || {};
  const ready = useMemo(() => readiness(d), [d]);
  const flags = useMemo(() => trendFlags(d), [d]);
  const goals = useMemo(() => goalStatus(d), [d]);
  const actions = useMemo(() => buildInsights(d).actions, [d]);

  return (
    <div className="ov">
      <TodayCard d={d} go={go} ready={ready} flags={flags} />
      <WeekCard d={d} go={go} t={t} />
      <h2 className="ov-label">Goals</h2>
      <GoalTiles d={d} go={go} t={t} goals={goals} />
      {actions.length > 0 && (
        <Card className="nudge" delay={0.2} onClick={() => go('insights')} label="Open Insights">
          <span className="eyebrow">One thing to work on</span>
          <p className="nudge-text">{actions[0]}</p>
          <span className="link">{actions.length > 1 ? `${actions.length - 1} more on Insights ›` : 'Insights ›'}</span>
        </Card>
      )}
    </div>
  );
}

/* ---------------- 1. Today ---------------- */
function TodayCard({ d, go, ready, flags }) {
  const s = ready.sleepRow?.sleep;
  const why = ready.call === 'unknown' ? 'Sync your watch and the next refresh will fill this in.'
    : ready.call === 'hard' ? capital(ready.good.join(', ')) + (ready.reasons.length ? `. Watch: ${ready.reasons.join(', ')}.` : '.')
    : capital(ready.reasons.join(', ')) + '.';
  const top = flags.find((f) => f.level === 'warn') || flags[0];
  return (
    <Card className={`today call-${ready.call}`}>
      <CardHead title={`Today · ${dayName(d.today)} ${fmtDate(d.today)}`} info={INFO.today} right={<button className="link" onClick={() => go('recovery')}>Recovery ›</button>} />
      <div className="today-layout">
        <div className="verdict">
          <span className="verdict-dot" aria-hidden="true" />
          <div>
            <div className="verdict-label">{ready.label}</div>
            <p className="verdict-why">{why}</p>
          </div>
        </div>
        <div className="today-grid">
          <div className="tm">
            <span className="tm-l">HRV{ready.hrvRow && ready.hrvRow.date !== d.today ? ` · ${fmtDate(ready.hrvRow.date)}` : ''}</span>
            <span className="tm-v"><Num value={ready.hrvRow?.hrv} /><small>ms</small></span>
            {ready.range && <span className="tm-s">normal {ready.range.lo}-{ready.range.hi}</span>}
          </div>
          <div className="tm">
            <span className="tm-l">Sleep{ready.sleepRow && ready.sleepRow.date !== d.today ? ` · ${fmtDate(ready.sleepRow.date)}` : ''}</span>
            <span className="tm-v">{s ? hm(s.total) : '-'}</span>
            {s?.deep != null && <Segments height={6} parts={SLEEP_STAGES.map((x) => ({ v: s[x.key], color: x.color, label: x.label }))} />}
          </div>
          <div className="tm">
            <span className="tm-l">Resting HR</span>
            <span className="tm-v"><Num value={ready.rhr.avg7} /><small>bpm</small></span>
            <span className="tm-s">7-day avg</span>
          </div>
          <div className="tm">
            <span className="tm-l">Load ratio</span>
            <span className="tm-v"><Num value={ready.loadRow?.ratio} dp={2} /></span>
            <span className="tm-s">{ratioLabel(ready.loadRow?.ratio)}</span>
          </div>
        </div>
      </div>
      {top && (
        <button className={`flag-line ${top.level}`} onClick={() => go('insights')}>
          <span className="flag-dot" aria-hidden="true" />
          <span className="fl-text"><b>{top.title}.</b> {top.body}</span>
          {flags.length > 1 && <span className="muted nowrap">+{flags.length - 1} more ›</span>}
        </button>
      )}
    </Card>
  );
}

/* ---------------- 2. This week ---------------- */
function WeekCard({ d, go, t }) {
  const w = d.weeks[d.weeks.length - 1];
  const prev = d.weeks[d.weeks.length - 2];
  const daysLeft = 6 - dow(d.today);
  const runKm = sportWeek(w, 'run') / 1000, rideKm = sportWeek(w, 'ride') / 1000;
  const hasLong = d.activities.some((a) => a.sport === 'run' && a.date >= w.week && a.dist >= 16000);

  // What's still to do, in plain words
  const todo = [];
  if (t.runKmPerWeek && runKm < t.runKmPerWeek) todo.push(`${(t.runKmPerWeek - runKm).toFixed(1)} km of running`);
  if (t.runKmPerWeek && !hasLong) todo.push('a long run');
  if (t.rideKmPerWeek && rideKm < t.rideKmPerWeek) todo.push(`${Math.round(t.rideKmPerWeek - rideKm)} km of riding`);
  const todoText = todo.length
    ? `Still to do: ${listJoin(todo)}${daysLeft ? `, with ${daysLeft} day${daysLeft > 1 ? 's' : ''} left.` : ', and today is the last day.'}`
    : 'Both weekly targets done. Anything else is a bonus.';
  const lastWeek = prev && `Last week: ${(sportWeek(prev, 'run') / 1000).toFixed(1)} km run, ${Math.round(sportWeek(prev, 'ride') / 1000)} km ride, ${prev.count} sessions.`;

  return (
    <Card delay={0.06}>
      <CardHead title={`This week · ${fmtDate(w.week)} to ${fmtDate(addDays(w.week, 6))}`} right={<button className="link" onClick={() => go('activities')}>Activities ›</button>} />
      <div className="wk">
        <Progress label="Run" value={runKm} target={t.runKmPerWeek} dp={1} onClick={() => go('run')} count={w.by.run?.count || 0} noun="run" />
        <Progress label="Ride" value={rideKm} target={t.rideKmPerWeek} dp={0} onClick={() => go('ride')} count={w.by.ride?.count || 0} noun="ride" muted />
      </div>
      <p className="wk-todo">{todoText}</p>
      <div className="wk-stats">
        <span><b>{w.count}</b> sessions</span>
        <span><b>{dur(w.time, { short: true })}</b> time</span>
        <span><b>{Math.round(w.elev).toLocaleString()}</b> m climbing</span>
      </div>
      {w.count < 2 && lastWeek && <p className="muted small wk-last">{lastWeek}</p>}
    </Card>
  );
}

function Progress({ label, value, target, dp, onClick, count, noun, muted }) {
  const pct = target ? Math.min(1, value / target) : 0;
  return (
    <button className="prog" onClick={onClick} aria-label={`${label}: ${value.toFixed(dp)} of ${target} km, open ${label} tab`}>
      <div className="prog-top">
        <span className="prog-l">{label} ›</span>
        <span className="prog-v"><b>{value.toFixed(dp)}</b> / {target} km</span>
      </div>
      <div className="prog-bar"><div className={muted ? 'muted-fill' : ''} style={{ width: `${pct * 100}%` }} /></div>
      <div className="prog-s">{Math.round(pct * 100)}% · {count} {noun}{count === 1 ? '' : 's'}</div>
    </button>
  );
}

/* ---------------- 3. Goals ---------------- */
function GoalTiles({ d, go, t, goals }) {
  const half = goals.races.find((r) => r.sport === 'run');
  const peaks = goals.races.find((r) => r.sport === 'ride');
  const wAvg = weeklyWeights(d.daily).slice(-1)[0]?.weight;
  const wkg = d.ftp && d.weight ? d.ftp / d.weight : null;
  const pred = goals.halfPrediction;
  const lastPeaks = d.activities.find((a) => a.sport === 'ride' && a.dist >= 225000 && (a.elev || 0) >= 3500);
  const tiles = [
    half && {
      key: 'half', to: 'goals', title: half.name.replace('HOKA Runaway ', ''), value: half.days, dp: 0, unit: 'days',
      sub: pred ? <>Predicted <b className={pred <= half.goalSec ? 'good' : 'warn'}>{dur(pred)}</b> · goal {half.goal}</> : `goal ${half.goal}`,
    },
    peaks && {
      key: 'peaks', to: 'ride', title: 'Peaks Challenge', value: peaks.days, dp: 0, unit: 'days',
      sub: lastPeaks ? <>Last time <b>{dur(lastPeaks.elapsed || lastPeaks.time, { short: true })}</b> · goal sub-10</> : 'goal sub-10',
    },
    wAvg && t.weightKg && {
      key: 'weight', to: 'health', title: 'Weight', value: wAvg, dp: 1, unit: 'kg',
      sub: <>weekly avg · <b>{(wAvg - t.weightKg[0]).toFixed(1)} kg</b> to {t.weightKg[0]}</>,
    },
    wkg && {
      key: 'ftp', to: 'goals', title: 'FTP', value: wkg, dp: 2, unit: 'W/kg',
      sub: <>{d.ftp} W · goal {t.ftpWattsPerKg}</>, pct: Math.min(1, wkg / (t.ftpWattsPerKg || 3.5)),
    },
  ].filter(Boolean);
  return (
    <div className="goal-tiles">
      {tiles.map((g, i) => (
        <Card key={g.key} delay={0.1 + i * 0.03} className="gt" onClick={() => go(g.to)} label={`${g.title}, open details`}>
          <span className="gt-t">{g.title} ›</span>
          <span className="gt-v"><Num value={g.value} dp={g.dp} /><small>{g.unit}</small></span>
          <span className="gt-s">{g.sub}</span>
          {g.pct != null && <div className="prog-bar thin"><div style={{ width: `${g.pct * 100}%` }} /></div>}
        </Card>
      ))}
    </div>
  );
}

const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
function ratioLabel(r) {
  if (r == null) return 'no data';
  if (r < 0.8) return 'detraining';
  if (r <= 1.3) return 'optimal';
  if (r <= 1.5) return 'high';
  return 'spike';
}
