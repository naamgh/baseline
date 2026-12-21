import { Fragment, useMemo } from 'react';
import { Card, CardHead, Num, PageHead, Stat, Legend } from '../components/ui.jsx';
import { Bars, Lines, Ring } from '../components/charts.jsx';
import { C } from '../lib/colors.js';
import { addDays, fmtDate, km, dur, pace, daysBetween } from '../lib/format.js';
import { sportWeek, avg } from '../lib/data.js';
import { goalStatus, recent, sleepMin } from '../lib/insights.js';
import CourseProfile from '../components/CourseProfile.jsx';

export default function Goals({ d, go }) {
  const g = useMemo(() => goalStatus(d), [d]);
  const t = d.config.targets || {};
  const last12 = d.weeks.slice(-12);
  const wkBars = (sport) => last12.map((w) => ({ label: `Week of ${fmtDate(w.week)}`, short: fmtDate(w.week), values: { v: sportWeek(w, sport) / 1000 } }));
  const hits = (sport, target) => last12.slice(0, -1).filter((w) => sportWeek(w, sport) / 1000 >= target).length;

  // Peaks readiness, last 8 weeks
  const since = addDays(d.today, -56);
  const rides8 = d.activities.filter((a) => a.sport === 'ride' && a.date >= since);
  const longest = rides8.reduce((m, a) => (a.dist > (m?.dist || 0) ? a : m), null);
  const biggestClimb = rides8.reduce((m, a) => ((a.elev || 0) > (m?.elev || 0) ? a : m), null);
  const outdoor = rides8.filter((a) => !a.indoor && a.dist > 30000);
  const avgSpd = outdoor.length ? outdoor.reduce((s, a) => s + a.dist, 0) / outdoor.reduce((s, a) => s + a.time, 0) : null;
  const wkg = d.ftp && d.weight ? d.ftp / d.weight : null;
  const peaks = g.races.find((r) => r.sport === 'ride');

  const nights = recent(d, sleepMin, 30);
  const weights = d.daily.filter((r) => r.weight);

  return (
    <div className="page">
      <PageHead title="Goals" sub="Targets live in public/data/config.json, edit them on GitHub any time" />
      <div className="bento">
        {g.races.map((r, i) => (
          <Card key={r.name} tone={r.sport === 'ride' ? 'ride' : 'run'} span={r.profile || r.gpx ? 's12' : 's6'} delay={i * 0.05} className="race-card">
            <CardHead title={r.name} right={r.dateConfirmed === false ? <span className="badge">Date TBC</span> : null} />
            <div className="cd-num"><Num value={r.days} className="xl grad-text" /><span>days</span></div>
            <div className="muted">{fmtDate(r.date, true)} · {r.weeks} weeks · goal {r.goal}</div>
            {r.course && <p className="course-text">{r.course}{r.climbM ? ` · about ${r.climbM} m of climbing` : ''}</p>}
            {(r.profile || r.gpx) ? (
              <>
                <CourseProfile race={r} height={170} />
                {r.profileNote && !r.gpx && <p className="muted small">{r.profileNote}</p>}
              </>
            ) : <p className="muted small">No course profile yet. Download the official course GPX, add it to public/data/courses/ and set "gpx" for this race in config.json.</p>}
            {r.sport === 'run' && (
              <div className="kv">
                <span>Goal pace</span><b>{pace((r.distanceKm * 1000) / r.goalSec)} /km</b>
                {g.halfPrediction && <><span>Predicted</span><b className={g.halfPrediction <= r.goalSec ? 'good' : 'warn'}>{dur(g.halfPrediction)}</b></>}
                {g.halfPrediction && <><span>Gap</span><b>{g.halfPrediction <= r.goalSec ? `${dur(r.goalSec - g.halfPrediction)} spare` : `${dur(g.halfPrediction - r.goalSec)} to find`}</b></>}
              </div>
            )}
            {r.sport === 'ride' && (
              <div className="kv">
                <span>Goal speed</span><b>{((r.distanceKm / r.goalSec) * 3600).toFixed(1)} km/h moving</b>
                <span>Now (outdoor avg)</span><b>{avgSpd ? `${(avgSpd * 3.6).toFixed(1)} km/h` : '-'}</b>
              </div>
            )}
          </Card>
        ))}

        <Card tone="run" span="s6">
          <CardHead title="Sub-2 half predictor" info="Coros predicts from your running fitness model. The second estimate uses the Riegel formula on your fastest run of 5 km or more in the last 90 days, which tends to be optimistic from short runs." />
          <div className="pred-grid">
            <Stat label="Coros EvoLab" value={d.profile.coros?.predictions?.half ? dur(d.profile.coros.predictions.half) : '-'} sub={d.profile.coros?.thresholdPace ? `threshold ${pace(1000 / d.profile.coros.thresholdPace)} /km` : null} />
            <Stat label="From your best recent run" value={g.riegel ? dur(g.riegel.t) : '-'} sub={g.riegel ? `${km(g.riegel.from.dist)} km on ${fmtDate(g.riegel.from.date)}` : 'needs a 5 km+ run in 90 days'} />
            <Stat label="Target" value="1:59:59" sub="5:41 /km" />
          </div>
          <p className="muted small">The second estimate uses the Riegel formula on your fastest run of 5 km or more in the last 90 days.</p>
        </Card>

        <Card tone="ride" span="s6">
          <CardHead title="Peaks Challenge readiness" right={<span className="muted">last 8 weeks</span>} />
          <div className="ring-row">
            <MiniRing label="Longest ride" value={(longest?.dist || 0) / 1000} max={235} unit="km" tone="ride" onClick={longest && (() => go('activity/' + longest.id))} />
            <MiniRing label="Most climbing" value={biggestClimb?.elev || 0} max={4000} unit="m" tone="load" onClick={biggestClimb && (() => go('activity/' + biggestClimb.id))} />
            <MiniRing label="FTP W/kg" value={wkg || 0} max={t.ftpWattsPerKg || 3.5} unit="W/kg" tone="goal" dp={2} />
          </div>
          {peaks && avgSpd && <p className="muted small">At your current outdoor average of {(avgSpd * 3.6).toFixed(1)} km/h, 235 km takes about {dur(235000 / avgSpd, { short: true })} moving. Climbing days run slower.</p>}
        </Card>

        <Card tone="run" span="s6">
          <CardHead title={`Run km vs ${t.runKmPerWeek} km target`} right={<span className="muted">hit {hits('run', t.runKmPerWeek)} of last 11</span>} />
          <Bars data={wkBars('run')} keys={[{ key: 'v', color: C.run.c, label: 'Run' }]} target={t.runKmPerWeek} height={190} format={(v) => `${v.toFixed(1)} km`} ariaLabel="Weekly run distance against target" />
        </Card>
        <Card tone="ride" span="s6">
          <CardHead title={`Ride km vs ${t.rideKmPerWeek} km target`} right={<span className="muted">hit {hits('ride', t.rideKmPerWeek)} of last 11</span>} />
          <Bars data={wkBars('ride')} keys={[{ key: 'v', color: C.ride.c, label: 'Ride' }]} target={t.rideKmPerWeek} height={190} format={(v) => `${v.toFixed(0)} km`} ariaLabel="Weekly ride distance against target" />
        </Card>

        <Card tone="goal" span="s4">
          <CardHead title="Weight" />
          <div className="kv big-kv">
            <span>Now</span><b>{d.weight?.toFixed(1) ?? '-'} kg</b>
            {(t.weightKg || []).map((w, i) => <Fragment key={i}><span>Target {i + 1}</span><b>{w} kg {d.weight ? <em>({(d.weight - w).toFixed(1)} to go)</em> : null}</b></Fragment>)}
          </div>
          {weights.length > 1 && <Lines labels={weights.map((r) => fmtDate(r.date))} series={[{ key: 'w', label: 'Weight', color: C.goal.c, data: weights.map((r, x) => ({ x, y: r.weight })) }]} dots height={110} format={(v) => `${v.toFixed(1)} kg`} ariaLabel="Weight trend" />}
        </Card>

        <Card tone="goal" span="s4">
          <CardHead title="FTP" />
          <div className="kv big-kv">
            <span>FTP</span><b>{d.ftp ?? '-'} W</b>
            <span>Now</span><b>{wkg ? wkg.toFixed(2) : '-'} W/kg</b>
            <span>Goal</span><b>{t.ftpWattsPerKg} W/kg</b>
            {d.weight && <><span>Needed now</span><b>{Math.round(t.ftpWattsPerKg * d.weight)} W</b></>}
            {t.weightKg && <><span>Needed at {t.weightKg[0]} kg</span><b>{Math.round(t.ftpWattsPerKg * t.weightKg[0])} W</b></>}
          </div>
        </Card>

        <Card tone="sleep" span="s4">
          <CardHead title={`Sleep ${t.sleepHours}h+`} right={<span className="muted">last 30 days</span>} />
          <div className="ring-wrap">
            <Ring value={nights.filter((m) => m >= t.sleepHours * 60).length} max={nights.length || 1} color={C.sleep.c} gradient={C.sleep.g} size={120} label="Nights meeting sleep target">
              <span className="num lg">{nights.filter((m) => m >= t.sleepHours * 60).length}/{nights.length}</span><small>nights</small>
            </Ring>
          </div>
          <div className="mini-foot">Average {nights.length ? `${Math.floor(avg(nights) / 60)}h ${Math.round(avg(nights) % 60)}m` : '-'}</div>
        </Card>
      </div>
    </div>
  );
}

export function MiniRing({ label, value, max, unit, tone, dp = 0, onClick }) {
  return (
    <button className="mini-ring" onClick={onClick} disabled={!onClick} aria-label={`${label}: ${value.toFixed(dp)} of ${max} ${unit}`}>
      <Ring value={value} max={max} color={C[tone].c} gradient={C[tone].g} size={96} stroke={9}>
        <span className="num md">{value.toFixed(dp)}</span><small>{unit}</small>
      </Ring>
      <span className="mr-l">{label}</span>
      <span className="mr-s">of {max.toLocaleString()} {unit}</span>
    </button>
  );
}
