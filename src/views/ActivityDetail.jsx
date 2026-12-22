import { useEffect, useMemo, useState } from 'react';
import { Card, CardHead, Stat, Legend } from '../components/ui.jsx';
import { Lines } from '../components/charts.jsx';
import RouteMini from '../components/LazyRoute.jsx';
import { loadDetail, loadRoutes } from '../lib/data.js';
import { C, sportColor, SPORT_LABEL, grad, ZONE_SHADES, SHADE } from '../lib/colors.js';
import { fmtDate, fmtTime, km, dur, pace, kmh, dayName } from '../lib/format.js';

const ZONES = [
  { n: 'Z1', lo: 0, hi: 0.81 }, { n: 'Z2', lo: 0.81, hi: 0.9 }, { n: 'Z3', lo: 0.9, hi: 0.94 }, { n: 'Z4', lo: 0.94, hi: 1 }, { n: 'Z5', lo: 1, hi: 9 },
].map((z, i) => ({ ...z, color: ZONE_SHADES[i] }));

export default function ActivityDetail({ d, id, go }) {
  const a = d.activities.find((x) => x.id === id);
  const [detail, setDetail] = useState(null);
  const [hasRoute, setHasRoute] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (a?.detail) loadDetail(a.id).then(setDetail);
    loadRoutes().then((r) => setHasRoute(!!r[id]));
  }, [id]);
  const lthr = d.config.thresholdHr || 170;
  const zones = useMemo(() => {
    const hr = detail?.hrAll, t = detail?.tAll;
    if (!hr?.length) return null;
    const secs = ZONES.map(() => 0);
    for (let i = 1; i < hr.length; i++) {
      const dt = Math.min(120, t[i] - t[i - 1]);
      const z = ZONES.findIndex((z) => hr[i] / lthr >= z.lo && hr[i] / lthr < z.hi);
      if (z >= 0) secs[z] += dt;
    }
    const tot = secs.reduce((s, v) => s + v, 0) || 1;
    return ZONES.map((z, i) => ({ ...z, s: secs[i], p: secs[i] / tot }));
  }, [detail]);
  if (!a) return <div className="page"><p>Activity not found.</p><button className="link" onClick={() => go('activities')}>Back to activities</button></div>;

  const isRun = a.sport === 'run' || a.sport === 'walk';

  const headline = [
    a.dist && ['Distance', km(a.dist, 2), 'km'],
    ['Moving time', dur(a.time)],
    isRun && a.speed && ['Pace', pace(a.speed), '/km'],
    a.sport === 'ride' && a.speed && ['Speed', kmh(a.speed), 'km/h'],
    a.sport === 'swim' && a.speed && ['Pace', dur(100 / a.speed), '/100m'],
  ].filter(Boolean);
  const groups = [
    ['Heart rate', [a.hr && ['Average', Math.round(a.hr), 'bpm'], a.maxHr && ['Max', Math.round(a.maxHr), 'bpm']]],
    ['Power', [a.watts && ['Average', Math.round(a.watts), 'W'], a.np && ['Normalised', Math.round(a.np), 'W']]],
    ['Effort', [a.load && ['Training load', a.load], a.tss && ['TSS', Math.round(a.tss)], a.re && ['Relative effort', a.re], a.kcal && ['Calories', Math.round(a.kcal), 'kcal']]],
    ['Form and conditions', [a.cad && ['Cadence', Math.round(a.cad), isRun ? 'spm' : 'rpm'], a.elev != null && ['Climbing', Math.round(a.elev), 'm'], a.temp != null && ['Temp', Math.round(a.temp), '°C']]],
  ].map(([t, rows]) => [t, rows.filter(Boolean)]).filter(([, rows]) => rows.length);

  const ser = detail && buildSeries(detail, a);
  return (
    <div className="page detail">
      <button className="back" onClick={() => history.length > 1 ? history.back() : go('activities')}>‹ Back</button>
      <div className="detail-hero" style={{ '--g': grad(a.sport) }}>
        <span className="tag" style={{ background: sportColor(a.sport) }}>{SPORT_LABEL[a.sport]}{a.sub ? ` · ${a.sub}` : ''}</span>
        <h1>{a.name}</h1>
        <p>{dayName(a.date)} {fmtDate(a.date, true)} at {fmtTime(a.start)}{a.place ? ` · ${a.place}` : ''}</p>
        <div className="srcs">{a.src.map((s) => <span key={s} className={`src src-${s}`}>{s}</span>)}{a.device && <span className="src">{a.device}</span>}</div>
      </div>

      <div className="bento">
        <Card tone={a.sport} span="s12">
          <div className="hl-stats">{headline.map(([l, v, u]) => <Stat key={l} label={l} value={v} unit={u} />)}</div>
          {groups.length > 0 && (
            <div className="stat-groups">
              {groups.map(([t, rows]) => (
                <div className="sg" key={t}>
                  <div className="sg-t">{t}</div>
                  {rows.map(([l, v, u]) => (
                    <div className="sg-r" key={l}><span>{l}</span><b>{v}{u && <em>{u}</em>}</b></div>
                  ))}
                </div>
              ))}
            </div>
          )}
          {cleanDesc(a.desc) && <p className="desc">{cleanDesc(a.desc)}</p>}
          {a.stravaId && <a className="link" href={`https://www.strava.com/activities/${a.stravaId}`} target="_blank" rel="noreferrer">Open on Strava ›</a>}
        </Card>

        {hasRoute && (
          <Card tone={a.sport} span="s12" className="map-card"><RouteMini id={a.id} color={sportColor(a.sport)} height={320} /></Card>
        )}

        {ser?.main && (
          <Card tone={a.sport} span="s8">
            <CardHead title={ser.main.title} right={<Legend items={[{ label: ser.main.label, color: ser.main.color }, ...(ser.hr ? [{ label: 'Heart rate', color: SHADE.mid }] : [])]} />} />
            <Lines labels={ser.labels} series={[{ key: 'm', label: ser.main.label, color: ser.main.color, data: ser.main.data, area: true }]} height={200} format={ser.main.fmt} ariaLabel={ser.main.title} />
            {ser.hr && <Lines labels={ser.labels} series={[{ key: 'h', label: 'HR', color: SHADE.mid, data: ser.hr, area: true }]} height={150} format={(v) => `${Math.round(v)} bpm`} ariaLabel="Heart rate over the activity" />}
          </Card>
        )}

        {zones && (
          <Card tone="heart" span="s4">
            <CardHead title="Heart rate zones" info="Time in each zone, based on your threshold heart rate (LTHR, the hardest effort you can hold for about an hour). Z2 is easy aerobic work, Z4 is around threshold, Z5 is above it." right={<span className="muted">LTHR {lthr}</span>} />
            <div className="zones">
              {zones.map((z) => (
                <div key={z.n} className="zone">
                  <span>{z.n}</span>
                  <div className="zone-bar"><div style={{ width: `${z.p * 100}%`, background: z.color }} /></div>
                  <b>{dur(z.s, { short: true })}</b>
                </div>
              ))}
            </div>
          </Card>
        )}

        {ser?.alt && (
          <Card tone="walk" span="s12">
            <CardHead title="Elevation" />
            <Lines labels={ser.labels} series={[{ key: 'a', label: 'Elevation', color: SHADE.mid, data: ser.alt, area: true }]} height={130} format={(v) => `${Math.round(v)} m`} ariaLabel="Elevation profile" />
          </Card>
        )}

        {detail?.laps?.length > 1 && (
          <Card tone={a.sport} span="s12">
            <CardHead title={`Laps (${detail.laps.length})`} />
            <div className="table-wrap">
              <table className="laps">
                <thead><tr><th>#</th><th>Dist</th><th>Time</th><th>{isRun ? 'Pace' : 'Speed'}</th><th>HR</th>{detail.laps.some((l) => l.w) && <th>Power</th>}</tr></thead>
                <tbody>
                  {detail.laps.map((l, i) => (
                    <tr key={i}><td>{i + 1}</td><td>{km(l.d, 2)}</td><td>{dur(l.t)}</td><td>{isRun ? pace(l.v) : kmh(l.v)}</td><td>{l.hr ? Math.round(l.hr) : '-'}</td>{detail.laps.some((x) => x.w) && <td>{l.w ? Math.round(l.w) : '-'}</td>}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {!a.detail && (
          <Card tone="other" span="s12">
            <p className="muted">Detailed charts, laps and heart rate zones appear here once the daily refresh has pulled this activity's streams from Strava. It grabs up to 40 activities a day, newest first.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function buildSeries(det, a) {
  const n = det.t?.length || 0;
  if (!n) return null;
  const useDist = det.d?.length === n && det.d[n - 1] > 500;
  const labels = det.t.map((t, i) => (useDist ? `${(det.d[i] / 1000).toFixed(1)} km` : dur(t)));
  const isRun = a.sport === 'run' || a.sport === 'walk';
  let main = null;
  if (a.sport === 'ride' && det.w?.some((x) => x)) main = { title: 'Power', label: 'Power', color: C.ride.c, data: smooth(det.w).map((y, x) => ({ x, y })), fmt: (v) => `${Math.round(v)} W` };
  else if (det.v?.some((x) => x)) {
    if (isRun) main = { title: 'Pace', label: 'Pace', color: C.run.c, data: smooth(det.v).map((v, x) => ({ x, y: v > 0.8 ? 1000 / v / 60 : null })), fmt: (v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')} /km` };
    else main = { title: 'Speed', label: 'Speed', color: sportColor(a.sport), data: smooth(det.v).map((v, x) => ({ x, y: v * 3.6 })), fmt: (v) => `${v.toFixed(1)} km/h` };
  }
  return {
    labels, main,
    hr: det.hr?.length === n ? det.hr.map((y, x) => ({ x, y })) : null,
    alt: det.alt?.length === n && !a.indoor ? det.alt.map((y, x) => ({ x, y })) : null,
  };
}
function smooth(arr, k = 3) {
  return arr.map((_, i) => {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - k); j <= Math.min(arr.length - 1, i + k); j++) if (arr[j] != null) { s += arr[j]; c++; }
    return c ? s / c : null;
  });
}

// Coros adds "123 Training Load -- from COROS" to Strava notes. Load is already shown, so drop it.
function cleanDesc(s) {
  return (s || '').replace(/\d+\s*Training Load\s*\n?--\s*from COROS/gi, '').trim();
}
