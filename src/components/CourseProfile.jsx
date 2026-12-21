import { useEffect, useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { area, line, curveMonotoneX } from 'd3-shape';
import { motion, useReducedMotion } from 'motion/react';
import { useSize } from './charts.jsx';

// Course profile for a race. Uses race.gpx (a file in public/data/courses/) when present,
// otherwise race.profile: [[km, metres], ...] with optional race.marks: [{ km, name }].
export default function CourseProfile({ race, height = 120, showMarks = true, you }) {
  const [gpx, setGpx] = useState(null);
  useEffect(() => {
    if (!race.gpx) return;
    fetch(import.meta.env.BASE_URL + 'data/courses/' + race.gpx).then((r) => (r.ok ? r.text() : null)).then((t) => t && setGpx(parseGpx(t))).catch(() => {});
  }, [race.gpx]);
  const pts = gpx || (race.profile || []).map(([k, e]) => ({ k, e }));
  const [ref, w] = useSize();
  const reduce = useReducedMotion();
  const geo = useMemo(() => {
    if (pts.length < 2 || !w) return null;
    const pad = { l: 34, r: 8, t: showMarks ? 22 : 8, b: 20 };
    const maxK = pts[pts.length - 1].k;
    const lo = Math.min(...pts.map((p) => p.e)), hi = Math.max(...pts.map((p) => p.e));
    const x = scaleLinear().domain([0, maxK]).range([pad.l, w - pad.r]);
    const y = scaleLinear().domain([Math.max(0, lo - (hi - lo) * 0.15), hi + (hi - lo) * 0.08]).nice(3).range([height - pad.b, pad.t]);
    return { x, y, pad, maxK, lo, hi,
      ln: line().x((p) => x(p.k)).y((p) => y(p.e)).curve(curveMonotoneX)(pts),
      ar: area().x((p) => x(p.k)).y0(height - pad.b).y1((p) => y(p.e)).curve(curveMonotoneX)(pts) };
  }, [pts, w, height]);
  const gain = useMemo(() => pts.reduce((s, p, i) => s + (i && p.e > pts[i - 1].e ? p.e - pts[i - 1].e : 0), 0), [pts]);

  if (pts.length < 2) return null;
  const elevAt = (k) => { const i = pts.findIndex((p) => p.k >= k); if (i <= 0) return pts[0].e; const a = pts[i - 1], b = pts[i]; return a.e + ((b.e - a.e) * (k - a.k)) / (b.k - a.k || 1); };
  return (
    <div ref={ref} className="chart course" style={{ height }}>
      {geo && (
        <svg width={w} height={height} role="img" aria-label={`Course profile: ${Math.round(geo.maxK)} km, from ${Math.round(geo.lo)} m to ${Math.round(geo.hi)} m elevation`}>
          <defs>
            <linearGradient id={`cp-${race.name.length}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.32" /><stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          {geo.y.ticks(3).map((t) => (
            <g key={t} className="grid"><line x1={geo.pad.l} x2={w - geo.pad.r} y1={geo.y(t)} y2={geo.y(t)} /><text x={geo.pad.l - 8} y={geo.y(t) + 3.5} textAnchor="end">{t}</text></g>
          ))}
          <motion.path d={geo.ar} fill={`url(#cp-${race.name.length})`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
          <motion.path d={geo.ln} fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }} />
          {showMarks && (race.marks || []).map((m, i) => {
            const mx = geo.x(m.k), my = geo.y(elevAt(m.k));
            const anchor = mx < 60 ? 'start' : mx > w - 60 ? 'end' : 'middle';
            return (
              <g key={m.name}>
                <line x1={mx} x2={mx} y1={my - 4} y2={geo.pad.t - 4} stroke="rgba(255,255,255,0.25)" />
                <circle cx={mx} cy={my} r="3" fill="#fff" />
                {(m.label !== false) && <text x={mx} y={geo.pad.t - 8 - (i % 2) * 0} className="mark" textAnchor={anchor}>{m.name}</text>}
              </g>
            );
          })}
          {[0, geo.maxK / 2, geo.maxK].map((k, i) => <text key={i} x={geo.x(k)} y={height - 5} className="axis" textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{Math.round(k)} km</text>)}
        </svg>
      )}
      {race.profileNote && <span className="sr-only">{race.profileNote}</span>}
      <span className="course-gain" aria-hidden="true">{gpx ? `${Math.round(gain)} m climbing` : ''}</span>
    </div>
  );
}

function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const nodes = [...doc.getElementsByTagName('trkpt'), ...doc.getElementsByTagName('rtept')];
  let k = 0, prev = null;
  const out = [];
  for (const n of nodes) {
    const lat = +n.getAttribute('lat'), lon = +n.getAttribute('lon');
    const e = +(n.getElementsByTagName('ele')[0]?.textContent || NaN);
    if (prev) k += hav(prev.lat, prev.lon, lat, lon);
    prev = { lat, lon };
    if (!Number.isNaN(e)) out.push({ k, e });
  }
  const step = Math.max(1, Math.floor(out.length / 300));
  return out.filter((_, i) => i % step === 0 || i === out.length - 1);
}
function hav(a, b, c, d) {
  const R = 6371, r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
