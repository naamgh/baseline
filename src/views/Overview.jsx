import { useMemo, useState } from 'react';
import { Card, CardHead, Num, Stat, Legend, Chips } from '../components/ui.jsx';
import { Bars, Ring, Spark, Segments, Gauge } from '../components/charts.jsx';
import { C, SPORTS, SPORT_LABEL, sportColor } from '../lib/colors.js';
import { addDays, dayName, fmtDate, km, dur, hm, dow } from '../lib/format.js';
import { sportWeek, avg } from '../lib/data.js';
import { weekSummary, trendFlags, goalStatus, recent, sleepMin } from '../lib/insights.js';
import { RouteMini } from './MapView.jsx';
import { ActivityRow } from './Activities.jsx';

export default function Overview({ d, go }) {
  const t = d.config.targets || {};
  const cur = d.weeks[d.weeks.length - 1];
  const [sel, setSel] = useState(cur.count ? 'this' : 'last');
  const w = sel === 'this' ? cur : d.weeks[d.weeks.length - 2] || cur;
  const prev = sel === 'this' ? d.weeks[d.weeks.length - 2] : d.weeks[d.weeks.length - 3];
  const wStart = w.week;
  const summary = useMemo(() => weekSummary(d), [d]);
  const flags = useMemo(() => trendFlags(d), [d]);
  const goals = useMemo(() => goalStatus(d), [d]);

  const usedSports = SPORTS.filter((s) => d.weeks.slice(-12).some((wk) => wk.by[s]?.count));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(wStart, i));
  const dayBars = weekDays.map((day) => {
    const values = {};
    for (const a of d.activities) if (a.date === day) values[a.sport] = (values[a.sport] || 0) + (a.time || 0) / 60;
    return { label: `${dayName(day)} ${fmtDate(day)}`, short: dayName(day).slice(0, 1), values };
  });
  // Compare like for like: this week so far against the same days of last week.
  const upto = sel === 'this' ? dow(d.today) : 6;
  const prevSame = prev ? d.activities.filter((a) => a.date >= prev.week && a.date <= addDays(prev.week, upto)).reduce((s, a) => s + (a.dist || 0), 0) : 0;
  const delta = prevSame && w.dist ? (w.dist - prevSame) / prevSame : null;

  const vol = d.weeks.slice(-12).map((wk) => ({
    label: `Week of ${fmtDate(wk.week)}`, short: fmtDate(wk.week).split(' ')[0] + ' ' + fmtDate(wk.week).split(' ')[1],
    values: Object.fromEntries(usedSports.map((s) => [s, sportWeek(wk, s) / 1000])),
  }));

  const lastSleep = [...d.daily].reverse().find((r) => r.sleep?.total);
  const lastHrv = [...d.daily].reverse().find((r) => r.hrv);
  const lastRec = [...d.daily].reverse().find((r) => r.recovery != null);
  const lastLoad = [...d.daily].reverse().find((r) => r.ratio != null);
  const rhrs = recent(d, 'rhr', 14).reverse();
  const hrvs = Array.from({ length: 14 }, (_, i) => d.byDay.get(addDays(d.today, i - 13))?.hrv ?? null);
  const sleep7 = avg(recent(d, sleepMin, 7));

  const runKm = sportWeek(w, 'run') / 1000, rideKm = sportWeek(w, 'ride') / 1000;
  const wkg = d.ftp && d.weight ? d.ftp / d.weight : null;
  const latestRoute = d.activities.find((a) => !a.indoor && a.dist > 1000);
  const nextRace = goals.races[0];
  const runStreak = streak(d.weeks.slice(0, -1), 'run', (t.runKmPerWeek || 0) * 1000);
  const rideStreak = streak(d.weeks.slice(0, -1), 'ride', (t.rideKmPerWeek || 0) * 1000);

  return (
    <div className="bento">
      <Card tone="ride" span="hero" className="hero">
        <div className="card-head">
          <span className="card-title">{fmtDate(wStart)} to {fmtDate(addDays(wStart, 6))}</span>
          <Chips label="Week" value={sel} onChange={setSel} options={[{ value: 'this', label: 'This week' }, { value: 'last', label: 'Last week' }]} />
        </div>
        <div className="hero-main">
          <div className="hero-num">
            <Num key={sel} value={w.dist / 1000} dp={1} className="xl grad-text" /><span className="unit-lg">km</span>
          </div>
          <div className="hero-stats">
            <Stat label="Time" value={dur(w.time, { short: true })} />
            <Stat label="Climbing" value={<Num value={w.elev} />} unit="m" />
            <Stat label="Sessions" value={<Num value={w.count} />} />
          </div>
          {delta != null && <span className={`delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '+' : ''}{Math.round(delta * 100)}% vs {sel === 'this' ? 'same point last week' : 'the week before'}</span>}
        </div>
        <div className="sport-pills">
          {SPORTS.filter((s) => w.by[s]).map((s) => (
            <span key={s} className="pill" style={{ '--c': sportColor(s) }}><i />{SPORT_LABEL[s]} <b>{km(w.by[s].dist)}</b> km · {dur(w.by[s].time, { short: true })}</span>
          ))}
          {!w.count && <span className="muted">No sessions yet this week</span>}
        </div>
        <div className="hero-foot"><span className="muted small">Minutes per day</span><button className="link" onClick={() => go('training')}>Training ›</button></div>
        <Bars data={dayBars} keys={usedSports.map((s) => ({ key: s, color: sportColor(s), label: SPORT_LABEL[s] }))} height={120} format={(v) => `${Math.round(v)} min`} highlightLast={false} ariaLabel="Minutes trained each day this week" />
      </Card>

      <Card tone="goal" span="s4" className="summary" delay={0.05}>
        <CardHead title="Weekly summary" />
        <p className="summary-text">{summary}</p>
        <div className="summary-foot">
          {t.runKmPerWeek ? <span>Run target hit {runStreak.hit} of last 8 weeks</span> : null}
          {t.rideKmPerWeek ? <span>Ride target hit {rideStreak.hit} of last 8 weeks</span> : null}
        </div>
      </Card>

      <Card tone="run" span="s3" delay={0.08} onClick={() => go('training')} label="Run target">
        <CardHead title="Run" right={<span className="muted">{t.runKmPerWeek} km goal</span>} />
        <div className="ring-wrap">
          <Ring value={runKm} max={t.runKmPerWeek} color={C.run.c} gradient={C.run.g} size={118} label={`${runKm.toFixed(1)} of ${t.runKmPerWeek} km run this week`}>
            <Num value={runKm} dp={1} className="lg" /><small>km</small>
          </Ring>
        </div>
        <div className="mini-foot">{Math.round((runKm / (t.runKmPerWeek || 1)) * 100)}% · {w.by.run?.count || 0} runs</div>
      </Card>

      <Card tone="ride" span="s3" delay={0.1} onClick={() => go('training')} label="Ride target">
        <CardHead title="Ride" right={<span className="muted">{t.rideKmPerWeek} km goal</span>} />
        <div className="ring-wrap">
          <Ring value={rideKm} max={t.rideKmPerWeek} color={C.ride.c} gradient={C.ride.g} size={118} label={`${rideKm.toFixed(0)} of ${t.rideKmPerWeek} km ridden this week`}>
            <Num value={rideKm} dp={0} className="lg" /><small>km</small>
          </Ring>
        </div>
        <div className="mini-foot">{Math.round((rideKm / (t.rideKmPerWeek || 1)) * 100)}% · {w.by.ride?.count || 0} rides</div>
      </Card>

      <Card tone="recovery" span="s3" delay={0.12} onClick={() => go('recovery')} label="Recovery">
        <CardHead title="Recovery" right={lastHrv && <span className="muted">{fmtDate(lastHrv.date)}</span>} />
        <div className="big-line"><Num value={lastHrv?.hrv} className="lg" /><span className="unit">ms HRV</span></div>
        {lastHrv?.hrvLow && <div className="range-bar"><RangeDot v={lastHrv.hrv} lo={lastHrv.hrvLow} hi={lastHrv.hrvHigh} /></div>}
        <Spark values={hrvs} color={C.recovery.c} width={150} />
        <div className="mini-row">
          <span><b>{lastRec?.recovery ?? '-'}%</b> recovered</span>
          <span><b>{rhrs[rhrs.length - 1] ?? '-'}</b> bpm RHR</span>
        </div>
      </Card>

      <Card tone="sleep" span="s3" delay={0.14} onClick={() => go('recovery')} label="Sleep">
        <CardHead title="Sleep" right={lastSleep && <span className="muted">{fmtDate(lastSleep.date)}</span>} />
        <div className="big-line"><span className="num lg">{lastSleep ? hm(lastSleep.sleep.total).replace(' ', '\u2009') : '-'}</span></div>
        {lastSleep?.sleep && (
          <>
            <Segments parts={[
              { v: lastSleep.sleep.deep, color: '#6A4CFF', label: 'Deep' }, { v: lastSleep.sleep.light, color: '#A07CFF', label: 'Light' },
              { v: lastSleep.sleep.rem, color: '#E0A8FF', label: 'REM' }, { v: lastSleep.sleep.awake, color: 'rgba(255,255,255,0.35)', label: 'Awake' }]} />
            <div className="mini-row small"><span>Deep {hm(lastSleep.sleep.deep)}</span><span>REM {hm(lastSleep.sleep.rem)}</span></div>
          </>
        )}
        <div className="mini-row">
          <span><b>{sleep7 ? hm(sleep7) : '-'}</b> 7-day avg</span>
          {lastSleep?.sleep?.score && <span><b>{lastSleep.sleep.score}</b> score</span>}
        </div>
      </Card>

      <Card tone="heart" span="s6" delay={0.16} className="flags-card">
        <CardHead title="Trend flags" right={<span className="muted">{flags.length ? `${flags.length} active` : 'All clear'}</span>} />
        <div className="flags">
          {flags.length === 0 && <p className="muted">Nothing unusual. HRV, resting HR, sleep and load are all in normal territory.</p>}
          {flags.map((f, i) => (
            <div key={i} className={`flag ${f.level}`} style={{ '--c': C[f.area]?.c }}>
              <span className="flag-dot" />
              <div><b>{f.title}</b><p>{f.body}</p></div>
            </div>
          ))}
        </div>
      </Card>

      <Card tone="goal" span="s6" delay={0.18} onClick={() => go('goals')} label="Goals">
        <CardHead title="Race countdown" right={<span className="muted">Goal tracker</span>} />
        {nextRace && (
          <div className="countdown">
            <div className="cd-num"><Num value={nextRace.days} className="xl grad-text" /><span>days</span></div>
            <div>
              <div className="cd-name">{nextRace.name}</div>
              <div className="muted">{fmtDate(nextRace.date, true)} · goal {nextRace.goal}</div>
              {nextRace.sport === 'run' && goals.halfPrediction && (
                <div className={`pred ${goals.halfPrediction <= nextRace.goalSec ? 'good' : 'warn'}`}>
                  Predicted <b>{dur(goals.halfPrediction)}</b> · {goals.halfPrediction <= nextRace.goalSec ? `${dur(nextRace.goalSec - goals.halfPrediction)} under goal` : `${dur(goals.halfPrediction - nextRace.goalSec)} to find`}
                </div>
              )}
            </div>
          </div>
        )}
        <div className="race-list">
          {goals.races.slice(1).map((r) => (
            <div key={r.name} className="race-row"><span>{r.name}{r.dateConfirmed === false && <em> (date TBC)</em>}</span><b>{r.days} days</b></div>
          ))}
        </div>
      </Card>

      <Card tone="ride" span="s8" delay={0.2} onClick={() => go('training')} label="12 week volume">
        <CardHead title="12-week distance" right={<Legend items={usedSports.map((s) => ({ label: SPORT_LABEL[s], color: sportColor(s) }))} />} />
        <Bars data={vol} keys={usedSports.map((s) => ({ key: s, color: sportColor(s), label: SPORT_LABEL[s] }))} height={190} format={(v) => `${v.toFixed(1)} km`} ariaLabel="Weekly distance by sport for the last 12 weeks" />
      </Card>

      <Card tone="load" span="s4" delay={0.22} onClick={() => go('training')} label="Training load">
        <CardHead title="Training load" right={lastLoad && <span className="muted">{fmtDate(lastLoad.date)}</span>} />
        <div className="gauge-wrap">
          <Gauge value={lastLoad?.ratio} min={0.5} max={2} zones={[
            { from: 0.5, to: 0.8, color: '#5AD8FF' }, { from: 0.8, to: 1.3, color: '#36E39A' }, { from: 1.3, to: 1.5, color: '#FFC247' }, { from: 1.5, to: 2, color: '#FF5C7A' }]} />
          <div className="gauge-val"><Num value={lastLoad?.ratio} dp={2} className="lg" /><small>{ratioLabel(lastLoad?.ratio)}</small></div>
        </div>
        <div className="mini-row"><span><b>{lastLoad?.load7 ?? '-'}</b> 7-day</span><span><b>{lastLoad?.load42 ?? '-'}</b> 6-week</span></div>
      </Card>

      <Card tone="other" span="s6" delay={0.24} className="recent">
        <CardHead title="Recent activities" right={<button className="link" onClick={() => go('activities')}>All {d.activities.length} ›</button>} />
        <div className="act-list">
          {d.activities.slice(0, 5).map((a) => <ActivityRow key={a.id} a={a} onClick={() => go('activity/' + a.id)} />)}
        </div>
      </Card>

      <Card tone="ride" span="s6" delay={0.26} className="map-card">
        <CardHead title={latestRoute ? `Latest route · ${latestRoute.name}` : 'Routes'} right={<button className="link" onClick={() => go('map')}>All routes ›</button>} />
        {latestRoute && <RouteMini id={latestRoute.id} color={sportColor(latestRoute.sport)} />}
      </Card>

      <Card tone="health" span="s4" delay={0.28} onClick={() => go('health')} label="Body">
        <CardHead title="Body" />
        <div className="body-grid">
          <Stat label="Weight" value={d.weight ? d.weight.toFixed(1) : '-'} unit="kg" sub={t.weightKg && d.weight ? `${(d.weight - t.weightKg[0]).toFixed(1)} kg to ${t.weightKg[0]}` : null} />
          <Stat label="FTP" value={wkg ? wkg.toFixed(2) : '-'} unit="W/kg" sub={d.ftp ? `${d.ftp} W · goal ${t.ftpWattsPerKg}` : null} />
          <Stat label="VO2max" value={[...d.daily].reverse().find((r) => r.vo2)?.vo2 ?? d.profile.coros?.vo2 ?? '-'} />
          <Stat label="Resting HR" value={rhrs.length ? Math.round(avg(rhrs)) : '-'} unit="bpm" sub="14-day avg" />
        </div>
      </Card>
    </div>
  );
}

function RangeDot({ v, lo, hi }) {
  const min = lo - (hi - lo) * 0.6, max = hi + (hi - lo) * 0.6;
  const p = (x) => `${Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100))}%`;
  return (
    <div className="rb">
      <div className="rb-band" style={{ left: p(lo), width: `calc(${p(hi)} - ${p(lo)})` }} />
      <div className="rb-dot" style={{ left: p(v) }} />
      <span className="rb-l" style={{ left: p(lo) }}>{lo}</span><span className="rb-l" style={{ left: p(hi) }}>{hi}</span>
    </div>
  );
}

function ratioLabel(r) {
  if (r == null) return '';
  if (r < 0.8) return 'Detraining';
  if (r <= 1.3) return 'Optimal';
  if (r <= 1.5) return 'High';
  return 'Spike';
}

export function streak(weeks, sport, target) {
  const last8 = weeks.slice(-8);
  return { hit: target ? last8.filter((w) => sportWeek(w, sport) >= target).length : 0 };
}
