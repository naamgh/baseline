import { useMemo, useState } from 'react';
import { Card, CardHead, Chips, PageHead, RANGES, Stat, Legend, Empty } from '../components/ui.jsx';
import { Bars, Lines } from '../components/charts.jsx';
import { C, SPORTS, SPORT_LABEL, sportColor } from '../lib/colors.js';
import { addDays, fmtDate, km, dur, pace, kmh, daysBetween, dayName } from '../lib/format.js';
import { inRange, avg, dailyRange } from '../lib/data.js';

const METRICS = [
  { value: 'dist', label: 'Distance', f: (v) => `${(v / 1000).toFixed(1)} km`, scale: 1 / 1000 },
  { value: 'time', label: 'Time', f: (v) => `${(v / 3600).toFixed(1)} h`, scale: 1 / 3600 },
  { value: 'elev', label: 'Climbing', f: (v) => `${Math.round(v)} m`, scale: 1 },
];

export default function Training({ d, go }) {
  const [range, setRange] = useState('3m');
  const [metric, setMetric] = useState('dist');
  const M = METRICS.find((m) => m.value === metric);
  const acts = useMemo(() => d.activities.filter((a) => inRange(a.date, range, d.today)), [range, d]);
  const used = SPORTS.filter((s) => acts.some((a) => a.sport === s));
  const keys = used.map((s) => ({ key: s, color: sportColor(s), label: SPORT_LABEL[s] }));

  const daily = range === '4w';
  const bars = useMemo(() => {
    if (daily) {
      return Array.from({ length: 28 }, (_, i) => {
        const day = addDays(d.today, i - 27);
        const values = {};
        for (const a of acts) if (a.date === day) values[a.sport] = (values[a.sport] || 0) + (a[metric] || 0) * M.scale;
        return { label: `${dayName(day)} ${fmtDate(day)}`, short: fmtDate(day), values };
      });
    }
    const weeks = d.weeks.filter((w) => inRange(addDays(w.week, 6), range, d.today));
    const monthly = weeks.length > 60;
    if (monthly) {
      const months = new Map();
      for (const w of weeks) {
        const m = w.week.slice(0, 7);
        if (!months.has(m)) months.set(m, { label: m, short: fmtDate(m + '-01').split(' ')[1] + (m.endsWith('-01') ? ' ' + m.slice(2, 4) : ''), values: {} });
        for (const s of used) months.get(m).values[s] = (months.get(m).values[s] || 0) + (w.by[s]?.[metric] || 0) * M.scale;
      }
      return [...months.values()];
    }
    return weeks.map((w) => ({ label: `Week of ${fmtDate(w.week, true)}`, short: fmtDate(w.week), values: Object.fromEntries(used.map((s) => [s, (w.by[s]?.[metric] || 0) * M.scale])) }));
  }, [acts, range, metric]);

  const unitFmt = metric === 'dist' ? (v) => `${v.toFixed(1)} km` : metric === 'time' ? (v) => `${v.toFixed(1)} h` : (v) => `${Math.round(v)} m`;
  const from = range === 'all' ? d.first : addDays(d.today, -({ '4w': 27, '3m': 90, '12m': 364 }[range]));
  const loadDays = dailyRange(d, from, d.today).filter((x) => x.v?.load7 != null || x.v?.load42 != null);

  // Weekly pace trend for runs, weekly power for rides
  const weekly = d.weeks.filter((w) => inRange(addDays(w.week, 6), range, d.today));
  const runPace = weekly.map((w, x) => {
    const r = acts.filter((a) => a.sport === 'run' && a.speed && a.date >= w.week && a.date <= addDays(w.week, 6));
    const dist = r.reduce((s, a) => s + a.dist, 0), time = r.reduce((s, a) => s + a.time, 0);
    return { x, y: dist && time ? time / (dist / 1000) / 60 : null };
  });
  const rideStat = weekly.map((w, x) => {
    const r = acts.filter((a) => a.sport === 'ride' && a.date >= w.week && a.date <= addDays(w.week, 6));
    const p = r.filter((a) => a.watts);
    return { x, y: p.length ? avg(p.map((a) => a.np || a.watts)) : null, spd: r.length ? r.reduce((s, a) => s + a.dist, 0) / r.reduce((s, a) => s + a.time, 0) * 3.6 : null };
  });

  return (
    <div className="page">
      <PageHead title="Training" sub={`${acts.length} sessions · ${km(acts.reduce((s, a) => s + (a.dist || 0), 0), 0)} km · ${dur(acts.reduce((s, a) => s + (a.time || 0), 0), { short: true })}`}
        right={<Chips label="Range" value={range} onChange={setRange} options={RANGES} />} />

      <div className="bento">
        <Card tone="ride" span="s12">
          <CardHead title={`${M.label} by ${daily ? 'day' : bars.length && bars[0].label.length <= 7 ? 'month' : 'week'}`} right={<Chips label="Metric" value={metric} onChange={setMetric} options={METRICS} />} />
          <Legend items={keys.map((k) => ({ label: k.label, color: k.color }))} />
          {acts.length ? <Bars data={bars} keys={keys} height={240} format={unitFmt} ariaLabel={`${M.label} by sport`} highlightLast={!daily} /> : <Empty>No sessions in this range.</Empty>}
        </Card>

        {used.map((s, i) => <SportCard key={s} sport={s} span={{ 1: 's12', 2: 's6', 3: 's4' }[used.length] || 's3'} acts={acts.filter((a) => a.sport === s)} delay={0.04 * i} go={go} />)}

        <Card tone="load" span="s8">
          <CardHead title="Training load (Coros)" right={<Legend items={[{ label: '7-day', color: C.load.c }, { label: '6-week', color: C.ride.c }]} />} />
          {loadDays.length > 1 ? (
            <Lines labels={loadDays.map((x) => fmtDate(x.date))}
              series={[{ key: 'l7', label: '7-day', color: C.load.c, data: loadDays.map((x, i) => ({ x: i, y: x.v.load7 })), area: true },
                       { key: 'l42', label: '6-week', color: C.ride.c, data: loadDays.map((x, i) => ({ x: i, y: x.v.load42 })) }]}
              height={220} format={(v) => Math.round(v)} ariaLabel="7-day and 6-week training load" />
          ) : <Empty>Load history arrives with Coros data.</Empty>}
        </Card>

        <Card tone="load" span="s4">
          <CardHead title="Load ratio" />
          {loadDays.length > 1 ? (
            <Lines labels={loadDays.map((x) => fmtDate(x.date))} series={[{ key: 'r', label: 'Ratio', color: C.heart.c, data: loadDays.map((x, i) => ({ x: i, y: x.v.ratio })) }]}
              band={loadDays.map((_, i) => ({ x: i, lo: 0.8, hi: 1.3 }))} height={220} format={(v) => v.toFixed(2)} ariaLabel="Acute to chronic load ratio, with the 0.8 to 1.3 sweet spot shaded" />
          ) : <Empty>No ratio data yet.</Empty>}
          <p className="muted small">Shaded band is the 0.8 to 1.3 sweet spot.</p>
        </Card>

        {runPace.some((p) => p.y) && (
          <Card tone="run" span="s6">
            <CardHead title="Average run pace by week" right={<span className="muted">min/km, lower is faster</span>} />
            <Lines labels={weekly.map((w) => fmtDate(w.week))} series={[{ key: 'p', label: 'Pace', color: C.run.c, data: runPace }]} dots height={200}
              format={(v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')} /km`} ariaLabel="Average weekly run pace" />
          </Card>
        )}
        {rideStat.some((p) => p.y || p.spd) && (
          <Card tone="ride" span="s6">
            <CardHead title={rideStat.some((p) => p.y) ? 'Average ride power by week' : 'Average ride speed by week'} />
            <Lines labels={weekly.map((w) => fmtDate(w.week))}
              series={[rideStat.some((p) => p.y) ? { key: 'w', label: 'Power', color: C.ride.c, data: rideStat.map((p) => ({ x: p.x, y: p.y })) } : { key: 's', label: 'Speed', color: C.ride.c, data: rideStat.map((p) => ({ x: p.x, y: p.spd })) }]}
              dots height={200} format={(v) => (rideStat.some((p) => p.y) ? `${Math.round(v)} W` : `${v.toFixed(1)} km/h`)} ariaLabel="Weekly ride trend" />
          </Card>
        )}
      </div>
    </div>
  );
}

function SportCard({ sport, acts, delay, go, span }) {
  const dist = acts.reduce((s, a) => s + (a.dist || 0), 0);
  const time = acts.reduce((s, a) => s + (a.time || 0), 0);
  const elev = acts.reduce((s, a) => s + (a.elev || 0), 0);
  const longest = acts.reduce((m, a) => ((a.dist || 0) > (m?.dist || 0) ? a : m), null);
  const isRun = sport === 'run' || sport === 'walk';
  const p = acts.filter((a) => a.watts);
  const speed = dist && time ? dist / time : null;
  return (
    <Card tone={sport} span={span} delay={delay}>
      <CardHead icon title={SPORT_LABEL[sport]} right={<span className="muted">{acts.length}×</span>} />
      <div className="sport-big">{dist ? <>{km(dist, 0)}<span className="unit">km</span></> : <>{dur(time, { short: true })}</>}</div>
      <div className="kv">
        <span>Time</span><b>{dur(time, { short: true })}</b>
        {elev > 0 && <><span>Climbing</span><b>{Math.round(elev).toLocaleString()} m</b></>}
        {speed && sport !== 'strength' && <><span>{isRun ? 'Avg pace' : sport === 'swim' ? 'Avg /100m' : 'Avg speed'}</span><b>{isRun ? `${pace(speed)} /km` : sport === 'swim' ? dur(100 / speed) : `${kmh(speed)} km/h`}</b></>}
        {p.length > 0 && <><span>Avg power</span><b>{Math.round(avg(p.map((a) => a.watts)))} W</b></>}
        {longest?.dist > 0 && <><span>Longest</span><button className="link" onClick={() => go('activity/' + longest.id)}>{km(longest.dist)} km ›</button></>}
      </div>
    </Card>
  );
}
