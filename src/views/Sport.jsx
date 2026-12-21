import { useMemo } from 'react';
import { useParam } from '../lib/params.js';
import { Card, CardHead, Chips, PageHead, RANGES, Stat, Num, Empty, Legend } from '../components/ui.jsx';
import { Bars, Lines, Ring } from '../components/charts.jsx';
import { SHADE } from '../lib/colors.js';
import { addDays, fmtDate, km, dur, pace, kmh, daysBetween, dow } from '../lib/format.js';
import { inRange, avg, sportWeek } from '../lib/data.js';
import { goalStatus } from '../lib/insights.js';
import { ActivityRow } from './Activities.jsx';
import { MiniRing } from './Goals.jsx';

const NAME = { run: 'Running', ride: 'Cycling', swim: 'Swimming' };
const gid = (g) => String(g || '').replace(/^[a-z]/i, '');

export default function Sport({ d, go, sport }) {
  const [range, setRange] = useParam('r', '3m');
  const t = d.config.targets || {};
  const isRun = sport === 'run', isRide = sport === 'ride', isSwim = sport === 'swim';
  const all = useMemo(() => d.activities.filter((a) => a.sport === sport), [d, sport]);
  const acts = useMemo(() => all.filter((a) => inRange(a.date, range, d.today)), [all, range]);
  const weeks = d.weeks.filter((w) => inRange(addDays(w.week, 6), range, d.today));
  const inWeek = (w) => acts.filter((a) => a.date >= w.week && a.date <= addDays(w.week, 6));

  const dist = acts.reduce((s, a) => s + (a.dist || 0), 0);
  const time = acts.reduce((s, a) => s + (a.time || 0), 0);
  const elev = acts.reduce((s, a) => s + (a.elev || 0), 0);
  const hrs = acts.filter((a) => a.hr).map((a) => a.hr);
  const speed = dist && time ? dist / time : null;
  const powered = acts.filter((a) => a.watts);
  const target = isRun ? t.runKmPerWeek : isRide ? t.rideKmPerWeek : null;
  const cur = d.weeks[d.weeks.length - 1];
  const curKm = sportWeek(cur, sport) / 1000;

  const labels = weeks.map((w) => fmtDate(w.week));
  const weekly = (f) => weeks.map((w, x) => ({ x, y: f(inWeek(w)) }));
  const paceOf = (list) => {
    const ds = list.reduce((s, a) => s + (a.speed ? a.dist : 0), 0), ts = list.reduce((s, a) => s + (a.speed ? a.time : 0), 0);
    return ds && ts ? ds / ts : null;
  };
  const speedSeries = weekly((l) => {
    const v = paceOf(l);
    if (!v) return null;
    return isRun ? 1000 / v / 60 : isSwim ? 100 / v / 60 : v * 3.6;
  });
  const hrSeries = weekly((l) => avg(l.map((a) => a.hr)));
  const powerSeries = weekly((l) => avg(l.filter((a) => a.watts).map((a) => a.np || a.watts)));
  const mmss = (v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')}`;

  const distBars = weeks.map((w) => ({ label: `Week of ${fmtDate(w.week, true)}`, short: fmtDate(w.week), values: { v: inWeek(w).reduce((s, a) => s + (a.dist || 0), 0) / (isSwim ? 1 : 1000) } }));
  const longBars = weeks.map((w) => ({ label: `Week of ${fmtDate(w.week, true)}`, short: fmtDate(w.week), values: { v: Math.max(0, ...inWeek(w).map((a) => a.dist || 0)) / 1000 } }));
  const elevBars = weeks.map((w) => ({ label: `Week of ${fmtDate(w.week, true)}`, short: fmtDate(w.week), values: { v: inWeek(w).reduce((s, a) => s + (a.elev || 0), 0) } }));

  // Indoor / outdoor split for rides
  const indoor = acts.filter((a) => a.indoor);
  // Fastest runs over set distances
  const bests = isRun ? [5, 10, 21.1].map((k) => {
    const pool = acts.filter((a) => a.dist >= k * 1000 && a.speed);
    const b = pool.reduce((m, a) => (a.speed > (m?.speed || 0) ? a : m), null);
    return { k, a: b };
  }) : [];
  const goals = isRun ? goalStatus(d) : null;
  const gear = (d.profile.gear || []).filter((g) => (isRun ? g.type === 'shoe' : isRide ? g.type === 'bike' : false))
    .map((g) => ({ ...g, used: acts.filter((a) => gid(a.gear) === gid(g.id)).reduce((s, a) => s + (a.dist || 0), 0) }))
    .sort((a, b) => b.dist - a.dist);

  // Peaks readiness
  const since = addDays(d.today, -56);
  const rides8 = all.filter((a) => a.date >= since);
  const longest8 = rides8.reduce((m, a) => (a.dist > (m?.dist || 0) ? a : m), null);
  const climb8 = rides8.reduce((m, a) => ((a.elev || 0) > (m?.elev || 0) ? a : m), null);
  const wkg = d.ftp && d.weight ? d.ftp / d.weight : null;

  if (!all.length) return <div className="page"><PageHead title={NAME[sport]} /><Card><Empty>No {NAME[sport].toLowerCase()} logged yet.</Empty></Card></div>;

  const fmtDist = (v) => (isSwim ? `${Math.round(v)} m` : `${v.toFixed(1)} km`);
  return (
    <div className="page">
      <PageHead title={NAME[sport]} sub={`${acts.length} sessions in this range`} right={<Chips label="Range" value={range} onChange={setRange} options={RANGES} />} />
      <div className="bento">
        <Card span="s3"><Stat label="Distance" value={isSwim ? Math.round(dist).toLocaleString() : km(dist, 0)} unit={isSwim ? 'm' : 'km'} sub={`${acts.length} sessions`} /></Card>
        <Card span="s3" delay={0.03}><Stat label="Time" value={dur(time, { short: true })} sub={acts.length ? `${dur(time / acts.length, { short: true })} per session` : null} /></Card>
        <Card span="s3" delay={0.06}><Stat label={isRun ? 'Avg pace' : isSwim ? 'Avg pace' : 'Avg speed'} value={speed ? (isRun ? pace(speed) : isSwim ? dur(100 / speed) : kmh(speed)) : '-'} unit={isRun ? '/km' : isSwim ? '/100m' : 'km/h'} sub={isRide && powered.length ? `${Math.round(avg(powered.map((a) => a.watts)))} W avg power` : null} /></Card>
        <Card span="s3" delay={0.09}>{isSwim
          ? <Stat label="Avg HR" value={hrs.length ? Math.round(avg(hrs)) : '-'} unit="bpm" />
          : <Stat label="Climbing" value={Math.round(elev).toLocaleString()} unit="m" sub={hrs.length ? `avg HR ${Math.round(avg(hrs))} bpm` : null} />}</Card>

        {target && (
          <Card span="s4" delay={0.1}>
            <CardHead title="This week" right={<span className="muted">{target} km goal</span>} />
            <div className="ring-wrap">
              <Ring value={curKm} max={target} color="#fff" size={132} label={`${curKm.toFixed(1)} of ${target} km this week`}>
                <Num value={curKm} dp={isRun ? 1 : 0} className="lg" /><small>of {target} km</small>
              </Ring>
            </div>
            <div className="mini-foot">{curKm >= target ? 'Target done' : `${(target - curKm).toFixed(isRun ? 1 : 0)} km to go · ${6 - dow(d.today)} days left`}</div>
          </Card>
        )}
        <Card span={target ? 's8' : 's12'} delay={0.12}>
          <CardHead title={`Weekly distance`} right={target ? <Legend items={[{ label: `${target} km target`, color: '#fff', dashed: true }]} /> : null} />
          {acts.length ? <Bars data={distBars} keys={[{ key: 'v', color: SHADE.strong, label: NAME[sport] }]} target={target} height={210} format={fmtDist} ariaLabel={`Weekly ${sport} distance`} /> : <Empty>Nothing in this range.</Empty>}
        </Card>

        {speedSeries.some((p) => p.y) && (
          <Card span="s6">
            <CardHead title={isRun ? 'Average pace' : isSwim ? 'Pace per 100 m' : 'Average speed'} right={<span className="muted">{isRun || isSwim ? 'lower is faster' : 'km/h'}</span>} />
            <Lines labels={labels} series={[{ key: 's', label: 'Pace', color: '#fff', data: speedSeries, area: true }]} height={200} format={(v) => (isRide ? `${v.toFixed(1)} km/h` : `${mmss(v)}${isRun ? ' /km' : ' /100m'}`)} ariaLabel="Weekly pace or speed" />
          </Card>
        )}
        {hrSeries.some((p) => p.y) && (
          <Card span="s6">
            <CardHead title="Average heart rate" right={<span className="muted">bpm</span>} />
            <Lines labels={labels} series={[{ key: 'h', label: 'HR', color: SHADE.mid, data: hrSeries, area: true }]} height={200} format={(v) => `${Math.round(v)} bpm`} ariaLabel="Weekly average heart rate" />
          </Card>
        )}

        {isRun && (
          <>
            <Card span="s6">
              <CardHead title="Longest run each week" />
              <Bars data={longBars} keys={[{ key: 'v', color: SHADE.mid, label: 'Longest' }]} target={21.1} height={200} format={(v) => `${v.toFixed(1)} km`} ariaLabel="Longest run each week, half marathon distance marked" />
            </Card>
            <Card span="s6">
              <CardHead title="Sub-2 half" info="Two independent estimates. Coros predicts from your running fitness model. The second uses the Riegel formula on your fastest run of 5 km or more in the last 90 days, which tends to be optimistic from short runs." right={goals.races[0]?.sport === 'run' ? <span className="muted">{goals.races[0].days} days to {goals.races[0].name.replace('HOKA Runaway ', '')}</span> : null} />
              <div className="pred-grid">
                <Stat label="Coros predicts" value={d.profile.coros?.predictions?.half ? dur(d.profile.coros.predictions.half) : '-'} />
                <Stat label="Recent best run" value={goals.riegel ? dur(goals.riegel.t) : '-'} sub={goals.riegel ? `from ${km(goals.riegel.from.dist)} km` : null} />
                <Stat label="Goal" value="1:59:59" sub="5:41 /km" />
              </div>
              <div className="best-list">
                {bests.map((b) => (
                  <button key={b.k} className="best" disabled={!b.a} onClick={() => b.a && go('activity/' + b.a.id)}>
                    <span>Fastest {b.k} km+</span>
                    <b>{b.a ? `${pace(b.a.speed)} /km` : '-'}</b>
                    <em>{b.a ? `${km(b.a.dist)} km · ${fmtDate(b.a.date)}` : 'none in range'}</em>
                  </button>
                ))}
              </div>
            </Card>
          </>
        )}

        {isRide && (
          <>
            <Card span="s6">
              <CardHead title="Climbing each week" right={<span className="muted">Peaks is 4,000 m in a day</span>} />
              <Bars data={elevBars} keys={[{ key: 'v', color: SHADE.mid, label: 'Climbing' }]} height={200} format={(v) => `${Math.round(v).toLocaleString()} m`} ariaLabel="Weekly climbing" />
            </Card>
            <Card span="s6">
              <CardHead title="Longest ride each week" />
              <Bars data={longBars} keys={[{ key: 'v', color: SHADE.strong, label: 'Longest' }]} height={200} format={(v) => `${v.toFixed(0)} km`} ariaLabel="Longest ride each week" />
            </Card>
            {powerSeries.some((p) => p.y) && (
              <Card span="s6">
                <CardHead title="Power by week" right={<span className="muted">normalised where available</span>} />
                <Lines labels={labels} series={[{ key: 'p', label: 'Power', color: '#fff', data: powerSeries, area: true }]} height={200} format={(v) => `${Math.round(v)} W`} ariaLabel="Weekly average power" />
              </Card>
            )}
            <Card span="s6">
              <CardHead title="Peaks Challenge readiness" info="How your last 8 weeks compare with the day itself: 235 km and about 4,000 m of climbing, finished on the back of Falls with 200 km in your legs. FTP is the power you can hold for about an hour, divided by your weight." right={<span className="muted">last 8 weeks</span>} />
              <div className="ring-row">
                <MiniRing label="Longest ride" value={(longest8?.dist || 0) / 1000} max={235} unit="km" tone="ride" onClick={longest8 && (() => go('activity/' + longest8.id))} />
                <MiniRing label="Most climbing" value={climb8?.elev || 0} max={4000} unit="m" tone="ride" onClick={climb8 && (() => go('activity/' + climb8.id))} />
                <MiniRing label="FTP" value={wkg || 0} max={t.ftpWattsPerKg || 3.5} unit="W/kg" tone="ride" dp={2} />
              </div>
              <div className="kv">
                <span>Indoor sessions</span><b>{indoor.length} of {acts.length} · {dur(indoor.reduce((s, a) => s + (a.time || 0), 0), { short: true })}</b>
                <span>FTP</span><b>{d.ftp ?? '-'} W at {d.weight?.toFixed(1) ?? '-'} kg</b>
              </div>
            </Card>
          </>
        )}

        {gear.length > 0 && (
          <Card span="s6">
            <CardHead title={isRun ? 'Shoes' : 'Bikes'} right={<span className="muted">lifetime km</span>} />
            <div className="gear">
              {gear.map((g) => (
                <div key={g.id} className="gear-row">
                  <span>{g.name}{g.retired && <em> retired</em>}</span>
                  <div className="zone-bar"><div style={{ width: `${(g.dist / gear[0].dist) * 100}%`, background: g.retired ? SHADE.soft : '#fff' }} /></div>
                  <b>{km(g.dist, 0)}</b>
                </div>
              ))}
            </div>
            {isRun && <p className="muted small">Most running shoes are worn out somewhere between 600 and 800 km.</p>}
          </Card>
        )}

        <Card span={gear.length ? 's6' : 's12'}>
          <CardHead title="Recent sessions" right={<button className="link" onClick={() => go('activities')}>All activities ›</button>} />
          <div className="act-list">{all.slice(0, 8).map((a) => <ActivityRow key={a.id} a={a} onClick={() => go('activity/' + a.id)} />)}</div>
        </Card>
      </div>
    </div>
  );
}
