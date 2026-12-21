import { useMemo, useState } from 'react';
import { Card, CardHead, Num, Stat, Legend, Chips } from '../components/ui.jsx';
import { Bars, Ring, Segments } from '../components/charts.jsx';
import CourseProfile from '../components/CourseProfile.jsx';
import { SPORTS, SPORT_LABEL, sportColor, SLEEP_STAGES } from '../lib/colors.js';
import { addDays, dayName, fmtDate, km, dur, hm, dow } from '../lib/format.js';
import { sportWeek } from '../lib/data.js';
import { weekSummary, trendFlags, goalStatus, readiness } from '../lib/insights.js';
import RouteMini from '../components/LazyRoute.jsx';
import { weeklyWeights } from '../components/WeightChart.jsx';
import { ActivityRow } from './Activities.jsx';

const INFO = {
  today: 'A rule of thumb, not a prescription. Rest when two big warning signs line up (HRV under your normal range, under 6 hours sleep, a load spike, or Coros recovery under 50%). Keep it easy with one big sign or two small ones. Otherwise go hard.',
  week: 'Distance, time and climbing across every sport for the selected week. The change compares the same days of the week before, so a Wednesday is compared with last Wednesday.',
  load: 'Load ratio is your last 7 days of training load divided by your last 6 weeks. 0.8 to 1.3 is the safe building zone. Over 1.5 is a spike, which is when injuries tend to happen.',
};

export default function Overview({ d, go }) {
  const t = d.config.targets || {};
  const cur = d.weeks[d.weeks.length - 1];
  const [sel, setSel] = useState(cur.count ? 'this' : 'last');
  const w = sel === 'this' ? cur : d.weeks[d.weeks.length - 2] || cur;
  const prev = sel === 'this' ? d.weeks[d.weeks.length - 2] : d.weeks[d.weeks.length - 3];
  const wStart = w.week;
  const weekWord = sel === 'this' ? 'This week' : 'Last week';

  const summary = useMemo(() => weekSummary(d, w), [d, w]);
  const flags = useMemo(() => trendFlags(d), [d]);
  const goals = useMemo(() => goalStatus(d), [d]);
  const ready = useMemo(() => readiness(d), [d]);

  const usedSports = SPORTS.filter((s) => d.weeks.slice(-12).some((wk) => wk.by[s]?.count));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(wStart, i));
  const dayBars = weekDays.map((day) => {
    const values = {};
    for (const a of d.activities) if (a.date === day) values[a.sport] = (values[a.sport] || 0) + (a.time || 0) / 60;
    return { label: `${dayName(day)} ${fmtDate(day)}`, short: dayName(day).slice(0, 1), values };
  });
  const upto = sel === 'this' ? dow(d.today) : 6;
  const prevSame = prev ? d.activities.filter((a) => a.date >= prev.week && a.date <= addDays(prev.week, upto)).reduce((s, a) => s + (a.dist || 0), 0) : 0;
  const delta = prevSame && w.dist ? (w.dist - prevSame) / prevSame : null;

  const vol = d.weeks.slice(-12).map((wk) => ({
    label: `Week of ${fmtDate(wk.week)}`, short: fmtDate(wk.week),
    values: Object.fromEntries(usedSports.map((s) => [s, sportWeek(wk, s) / 1000])),
  }));

  const runKm = sportWeek(w, 'run') / 1000, rideKm = sportWeek(w, 'ride') / 1000;
  const wkg = d.ftp && d.weight ? d.ftp / d.weight : null;
  const latestRoute = d.activities.find((a) => !a.indoor && a.dist > 1000);
  const nextRace = goals.races[0];
  const hits = (sport, target) => d.weeks.slice(-9, -1).filter((wk) => sportWeek(wk, sport) >= target * 1000).length;
  const s = ready.sleepRow?.sleep;
  const wAvg = weeklyWeights(d.daily).slice(-1)[0]?.weight;

  return (
    <div className="bento">
      {/* ---------- Today ---------- */}
      <Card span="s8" className={`today call-${ready.call}`}>
        <CardHead title={`Today · ${dayName(d.today)} ${fmtDate(d.today)}`} info={INFO.today} right={<button className="link" onClick={() => go('recovery')}>Recovery ›</button>} />
        <div className="verdict">
          <span className="verdict-dot" aria-hidden="true" />
          <div>
            <div className="verdict-label">{ready.label}</div>
            <p className="verdict-why">
              {ready.call === 'unknown' ? 'Sync your watch and the next refresh will fill this in.'
                : ready.call === 'hard'
                  ? capital(ready.good.join(', ')) + (ready.reasons.length ? `. Watch: ${ready.reasons.join(', ')}.` : '.')
                  : capital(ready.reasons.join(', ')) + '.'}
            </p>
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
            <span className="tm-s">7-day avg{ready.rhr.today ? ` · today ${ready.rhr.today}` : ''}</span>
          </div>
          <div className="tm">
            <span className="tm-l">Load ratio <InfoDot text={INFO.load} /></span>
            <span className="tm-v"><Num value={ready.loadRow?.ratio} dp={2} /></span>
            <span className="tm-s">{ratioLabel(ready.loadRow?.ratio)}{ready.recRow ? ` · recovery ${ready.recRow.recovery}%` : ''}</span>
          </div>
        </div>
        {flags.length > 0 && (
          <div className="flags">
            {flags.map((f, i) => (
              <div key={i} className={`flag ${f.level}`}>
                <span className="flag-dot" aria-hidden="true" />
                <div><b>{f.title}</b><p>{f.body}</p></div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ---------- Next race ---------- */}
      <Card span="s4" delay={0.05} onClick={() => go('goals')} label="Goals and races">
        <CardHead title="Next race" right={<span className="muted">Goals ›</span>} />
        {nextRace ? (
          <>
            <div className="cd-num"><Num value={nextRace.days} className="xl" /><span>days</span></div>
            <div className="cd-name">{nextRace.name}</div>
            <div className="muted small">{fmtDate(nextRace.date, true)} · goal {nextRace.goal}</div>
            {nextRace.sport === 'run' && goals.halfPrediction && (
              <div className={`pred ${goals.halfPrediction <= nextRace.goalSec ? 'good' : 'warn'}`}>
                Predicted <b>{dur(goals.halfPrediction)}</b> · {goals.halfPrediction <= nextRace.goalSec ? `${dur(nextRace.goalSec - goals.halfPrediction)} under` : `${dur(goals.halfPrediction - nextRace.goalSec)} over`}
              </div>
            )}
            {nextRace.profile || nextRace.gpx ? <CourseProfile race={nextRace} height={90} showMarks={false} /> : null}
            <div className="race-list">
              {goals.races.slice(1).map((r) => (
                <div key={r.name} className="race-row"><span>{r.name}{r.dateConfirmed === false && <em> · TBC</em>}</span><b>{r.days} d</b></div>
              ))}
            </div>
          </>
        ) : <p className="muted">Add races in config.json.</p>}
      </Card>

      {/* ---------- Week ---------- */}
      <Card span="hero" className="hero" delay={0.08}>
        <div className="card-head">
          <h2 className="card-title">{fmtDate(wStart)} to {fmtDate(addDays(wStart, 6))} <InfoDot text={INFO.week} /></h2>
          <Chips label="Week shown on this page" value={sel} onChange={setSel} options={[{ value: 'this', label: 'This week' }, { value: 'last', label: 'Last week' }]} />
        </div>
        <div className="hero-main">
          <div className="hero-num"><Num key={sel} value={w.dist / 1000} dp={1} className="xl" /><span className="unit-lg">km</span></div>
          <div className="hero-stats">
            <Stat label="Time" value={dur(w.time, { short: true })} />
            <Stat label="Climbing" value={<Num key={sel} value={w.elev} />} unit="m" />
            <Stat label="Sessions" value={<Num key={sel} value={w.count} />} />
          </div>
          {delta != null && <span className={`delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '+' : ''}{Math.round(delta * 100)}% vs {sel === 'this' ? 'same point last week' : 'the week before'}</span>}
        </div>
        <div className="sport-pills">
          {SPORTS.filter((sp) => w.by[sp]).map((sp) => (
            <span key={sp} className="pill" style={{ '--c': sportColor(sp) }}><i />{SPORT_LABEL[sp]} <b>{km(w.by[sp].dist)}</b> km · {dur(w.by[sp].time, { short: true })}</span>
          ))}
          {!w.count && <span className="muted">No sessions yet {sel === 'this' ? 'this week' : 'that week'}</span>}
        </div>
        <div className="hero-foot"><span className="muted small">Minutes per day</span><button className="link" onClick={() => go('activities')}>Activities ›</button></div>
        <Bars data={dayBars} keys={usedSports.map((sp) => ({ key: sp, color: sportColor(sp), label: SPORT_LABEL[sp] }))} height={120} format={(v) => `${Math.round(v)} min`} highlightLast={false} ariaLabel="Minutes trained each day of the selected week" />
      </Card>

      <Card span="s4" className="summary" delay={0.1}>
        <CardHead title={`${weekWord} in words`} />
        <p className="summary-text">{summary}</p>
        <div className="summary-foot">
          {t.runKmPerWeek ? <span>Run target hit {hits('run', t.runKmPerWeek)} of the last 8 weeks</span> : null}
          {t.rideKmPerWeek ? <span>Ride target hit {hits('ride', t.rideKmPerWeek)} of the last 8 weeks</span> : null}
        </div>
      </Card>

      {/* ---------- Targets ---------- */}
      <Card span="s3" delay={0.12} onClick={() => go('run')} label={`Running, ${weekWord.toLowerCase()}`}>
        <CardHead title={`Run · ${weekWord.toLowerCase()}`} />
        <div className="ring-wrap">
          <Ring value={runKm} max={t.runKmPerWeek} color="#fff" size={118} label={`${runKm.toFixed(1)} of ${t.runKmPerWeek} km`}>
            <Num key={sel} value={runKm} dp={1} className="lg" /><small>of {t.runKmPerWeek} km</small>
          </Ring>
        </div>
        <div className="mini-foot">{w.by.run?.count || 0} runs · Running ›</div>
      </Card>
      <Card span="s3" delay={0.14} onClick={() => go('ride')} label={`Cycling, ${weekWord.toLowerCase()}`}>
        <CardHead title={`Ride · ${weekWord.toLowerCase()}`} />
        <div className="ring-wrap">
          <Ring value={rideKm} max={t.rideKmPerWeek} color="#A9AEB8" size={118} label={`${rideKm.toFixed(0)} of ${t.rideKmPerWeek} km`}>
            <Num key={sel} value={rideKm} className="lg" /><small>of {t.rideKmPerWeek} km</small>
          </Ring>
        </div>
        <div className="mini-foot">{w.by.ride?.count || 0} rides · Cycling ›</div>
      </Card>
      <Card span="s6" delay={0.16} onClick={() => go('health')} label="Body">
        <CardHead title="Body" right={<span className="muted">Health ›</span>} />
        <div className="body-grid four">
          <Stat label="Weight · weekly avg" value={wAvg ? wAvg.toFixed(1) : '-'} unit="kg" sub={wAvg ? `latest ${d.weight?.toFixed(1)} · ${t.weightKg ? `${(wAvg - t.weightKg[0]).toFixed(1)} to ${t.weightKg[0]}` : ''}` : null} />
          <Stat label="FTP" value={wkg ? wkg.toFixed(2) : '-'} unit="W/kg" sub={d.ftp ? `${d.ftp} W · goal ${t.ftpWattsPerKg}` : null} />
          <Stat label="VO2max" value={[...d.daily].reverse().find((r) => r.vo2)?.vo2 ?? d.profile.coros?.vo2 ?? '-'} sub="Coros" />
          <Stat label="Resting HR" value={ready.rhr.avg7 ?? '-'} unit="bpm" sub="7-day avg" />
        </div>
      </Card>

      {/* ---------- History ---------- */}
      <Card span="s6" delay={0.18}>
        <CardHead title="12-week distance" right={<Legend items={usedSports.map((sp) => ({ label: SPORT_LABEL[sp], color: sportColor(sp) }))} />} />
        <Bars data={vol} keys={usedSports.map((sp) => ({ key: sp, color: sportColor(sp), label: SPORT_LABEL[sp] }))} height={200} format={(v) => `${v.toFixed(1)} km`} ariaLabel="Weekly distance by sport for the last 12 weeks" />
      </Card>
      <Card span="s6" delay={0.2} className="recent">
        <CardHead title="Recent activities" right={<button className="link" onClick={() => go('activities')}>All {d.activities.length} ›</button>} />
        <div className="act-list">{d.activities.slice(0, 4).map((a) => <ActivityRow key={a.id} a={a} onClick={() => go('activity/' + a.id)} />)}</div>
      </Card>
      {latestRoute && (
        <Card span="s12" delay={0.22} className="map-card">
          <CardHead title={`Latest route · ${latestRoute.name}`} right={<button className="link" onClick={() => go('map')}>All routes ›</button>} />
          <RouteMini id={latestRoute.id} color={sportColor(latestRoute.sport)} height={240} />
        </Card>
      )}
    </div>
  );
}

function InfoDot({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="info-wrap">
      <button className="info-b" aria-expanded={open} aria-label="What does this mean?" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>i</button>
      {open && <span className="info-pop" role="note">{text}</span>}
    </span>
  );
}
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
function ratioLabel(r) {
  if (r == null) return 'no load data';
  if (r < 0.8) return 'detraining';
  if (r <= 1.3) return 'optimal';
  if (r <= 1.5) return 'high';
  return 'spike';
}
