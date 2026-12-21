import { useId, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { scaleBand, scaleLinear } from 'd3-scale';
import { area, line, curveMonotoneX } from 'd3-shape';

export function useSize() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const ease = [0.22, 1, 0.36, 1];

function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="tip" style={{ left: tip.x, top: tip.y }}>
      <div className="tip-l">{tip.label}</div>
      {tip.rows.map((r, i) => (
        <div key={i} className="tip-r"><i style={{ background: r.color }} />{r.text}</div>
      ))}
    </div>
  );
}

/** Stacked bars. data: [{label, values: {key: n}}], keys: [{key, color, label}] */
export function Bars({ data, keys, height = 180, format = (v) => v, target, highlightLast = true, ariaLabel }) {
  const [ref, w] = useSize();
  const [tip, setTip] = useState(null);
  const reduce = useReducedMotion();
  const pad = { l: 34, r: 4, t: 10, b: 22 };
  const totals = data.map((d) => keys.reduce((s, k) => s + (d.values[k.key] || 0), 0));
  const max = Math.max(1, ...totals, target || 0) * 1.08;
  const x = scaleBand().domain(data.map((_, i) => i)).range([pad.l, Math.max(pad.l + 1, w - pad.r)]).padding(data.length > 30 ? 0.18 : 0.28);
  const y = scaleLinear().domain([0, max]).range([height - pad.b, pad.t]);
  const every = Math.ceil(data.length / Math.max(1, Math.floor(w / 46)));
  return (
    <div ref={ref} className="chart" style={{ height }} onMouseLeave={() => setTip(null)}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={ariaLabel}>
          <Grid y={y} x0={pad.l} x1={w - pad.r} />
          {target != null && (
            <g>
              <line x1={pad.l} x2={w - pad.r} y1={y(target)} y2={y(target)} className="target-line" />
            </g>
          )}
          {data.map((d, i) => {
            let acc = 0;
            const bw = x.bandwidth();
            const last = highlightLast && i === data.length - 1;
            return (
              <g key={i} onMouseEnter={() => setTip({ x: Math.min(x(i) + bw / 2, w - 90), y: 0, label: d.label, rows: keys.filter((k) => d.values[k.key]).map((k) => ({ color: k.color, text: `${k.label}: ${format(d.values[k.key])}` })).concat(keys.length > 1 ? [{ color: 'transparent', text: `Total: ${format(totals[i])}` }] : []) })}
                 onClick={() => setTip((t) => (t?.label === d.label ? null : { x: Math.min(x(i) + bw / 2, w - 90), y: 0, label: d.label, rows: keys.filter((k) => d.values[k.key]).map((k) => ({ color: k.color, text: `${k.label}: ${format(d.values[k.key])}` })) }))}>
                <rect x={x(i) - 2} width={bw + 4} y={pad.t} height={height - pad.t - pad.b} fill="transparent" />
                {keys.map((k, ki) => {
                  const v = d.values[k.key] || 0;
                  if (!v) return null;
                  const y0 = y(acc), y1 = y(acc + v);
                  acc += v;
                  const top = ki === keys.length - 1 || keys.slice(ki + 1).every((kk) => !d.values[kk.key]);
                  return (
                    <motion.rect key={k.key} x={x(i)} width={bw} rx={top ? Math.min(6, bw / 2) : 0}
                      fill={k.color} opacity={last || !highlightLast ? 1 : 0.78}
                      stroke={keys.length > 1 ? '#121214' : undefined} strokeWidth={keys.length > 1 ? 1 : 0}
                      initial={reduce ? false : { y: y(0), height: 0 }}
                      animate={{ y: y1, height: Math.max(0, y0 - y1) }}
                      transition={{ duration: 0.8, delay: reduce ? 0 : i * 0.012, ease }} />
                  );
                })}
                {i % every === 0 && <text x={x(i) + bw / 2} y={height - 6} className="axis" textAnchor="middle">{d.short ?? d.label}</text>}
              </g>
            );
          })}
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}

/** Line or area. series: [{key, color, data: [{x: index, y}], area?, dashed?}] labels: x labels */
export function Lines({ series: raw, labels, ticks, height = 180, band: rawBand, target, yDomain, format = (v) => v, ariaLabel, dots = false }) {
  // Join across missing days so sparse series still read as a trend.
  const series = raw.map((s) => ({ ...s, data: s.data.filter((p) => p.y != null) }));
  const band = rawBand?.filter((b) => b.lo != null && b.hi != null);
  const sparse = series.some((s) => s.data.length < labels.length * 0.6);
  const [ref, w] = useSize();
  const [hover, setHover] = useState(null);
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const pad = { l: 34, r: 4, t: 12, b: 22 };
  const n = labels.length;
  const ys = series.flatMap((s) => s.data.map((p) => p.y)).concat(band ? band.flatMap((b) => [b.lo, b.hi]) : []).concat(target != null ? [target] : []).filter((v) => v != null);
  const lo = yDomain?.[0] ?? Math.min(...ys), hi = yDomain?.[1] ?? Math.max(...ys);
  const span = hi - lo || 1;
  const x = scaleLinear().domain([0, Math.max(1, n - 1)]).range([pad.l + 6, w - pad.r - 6]);
  const y = scaleLinear().domain([yDomain ? lo : lo - span * 0.12, yDomain ? hi : hi + span * 0.12]).range([height - pad.b, pad.t]);
  const ln = line().defined((p) => p.y != null).x((p) => x(p.x)).y((p) => y(p.y)).curve(curveMonotoneX);
  const ar = area().defined((p) => p.y != null).x((p) => x(p.x)).y0(height - pad.b).y1((p) => y(p.y)).curve(curveMonotoneX);
  const bandArea = band && area().defined((b) => b.lo != null).x((b) => x(b.x)).y0((b) => y(b.lo)).y1((b) => y(b.hi)).curve(curveMonotoneX);
  const every = Math.ceil(n / Math.max(1, Math.floor(w / 52)));
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(x.invert(e.clientX - r.left));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  return (
    <div ref={ref} className="chart" style={{ height }} onMouseLeave={() => setHover(null)}>
      {w > 0 && ys.length > 0 && (
        <svg width={w} height={height} role="img" aria-label={ariaLabel} onMouseMove={onMove} onTouchStart={(e) => onMove(e.touches[0] && { clientX: e.touches[0].clientX, currentTarget: e.currentTarget })}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.45" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          <Grid y={y} x0={pad.l} x1={w - pad.r} />
          {band?.length > 0 && <path d={bandArea(band)} fill={series[0].color} opacity="0.12" />}
          {target != null && <line x1={pad.l} x2={w - pad.r} y1={y(target)} y2={y(target)} className="target-line" />}
          {series.map((s) => s.area && (
            <motion.path key={s.key + 'a'} d={ar(s.data)} fill={`url(#${id}-${s.key})`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
          ))}
          {series.map((s) => s.dashed
            ? <path key={s.key} d={ln(s.data)} fill="none" stroke={s.color} strokeWidth={s.width || 1.5} strokeDasharray="4 5" />
            : <motion.path key={s.key} d={ln(s.data)} fill="none" stroke={s.color} strokeWidth={s.width || 2.2} strokeLinecap="round"
                initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease }} />
          )}
          {(dots || sparse) && series.filter((s) => !s.dashed).map((s) => s.data.map((p) => <circle key={s.key + p.x} cx={x(p.x)} cy={y(p.y)} r="2.5" fill={s.color} />))}
          {(ticks || labels).map((l, i) => i % every === 0 && <text key={i} x={x(i)} y={height - 6} className="axis" textAnchor="middle">{l}</text>)}
          {hover != null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - pad.b} className="hover-line" />
              {series.map((s) => { const p = s.data.find((p) => p.x === hover); return p?.y != null && <circle key={s.key} cx={x(hover)} cy={y(p.y)} r="4.5" fill={s.color} stroke="#0B0E1A" strokeWidth="2" />; })}
            </g>
          )}
        </svg>
      )}
      {hover != null && (
        <Tip tip={{ x: Math.min(Math.max(x(hover) - 40, 0), w - 120), y: 0, label: labels[hover], rows: series.map((s) => ({ color: s.color, text: `${s.label || ''}${s.label ? ': ' : ''}${s.data.find((p) => p.x === hover)?.y != null ? format(s.data.find((p) => p.x === hover).y, s) : '-'}` })) }} />
      )}
    </div>
  );
}

const compact = (v) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}k` : `${+v.toFixed(2)}`);
function Grid({ y, x0, x1 }) {
  const ticks = y.ticks(3).filter((t) => t > 0 || y.domain()[0] < 0);
  return (
    <g className="grid" aria-hidden="true">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} />
          <text x={x0 - 8} y={y(t) + 3.5} textAnchor="end">{compact(t)}</text>
        </g>
      ))}
    </g>
  );
}

export function Ring({ value, max, color, gradient, size = 120, stroke = 11, children, label }) {
  const reduce = useReducedMotion();
  const id = useId().replace(/:/g, '');
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={gradient?.[0] || color} />
            <stop offset="100%" stopColor={gradient?.[1] || color} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke + 6} strokeLinecap="round" opacity="0.18"
          strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={reduce ? false : { strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }} transition={{ duration: 1.4, ease }} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={reduce ? false : { strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }} transition={{ duration: 1.4, ease }}
          />
      </svg>
      <div className="ring-in">{children}</div>
    </div>
  );
}

export function Spark({ values, color, height = 36, width = 110 }) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return <div style={{ height }} />;
  const x = scaleLinear().domain([0, values.length - 1]).range([2, width - 2]);
  const lo = Math.min(...v), hi = Math.max(...v);
  const y = scaleLinear().domain([lo - (hi - lo || 1) * 0.15, hi + (hi - lo || 1) * 0.15]).range([height - 2, 2]);
  const pts = values.map((y0, i) => ({ x: i, y: y0 }));
  const ln = line().defined((p) => p.y != null).x((p) => x(p.x)).y((p) => y(p.y)).curve(curveMonotoneX);
  const lastI = values.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0).pop();
  return (
    <svg width={width} height={height} className="spark" aria-hidden="true">
      <motion.path d={ln(pts)} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease }} />
      <circle cx={x(lastI)} cy={y(values[lastI])} r="3" fill={color} />
    </svg>
  );
}

/** Horizontal segmented bar, e.g. sleep stages */
export function Segments({ parts, height = 10 }) {
  const total = parts.reduce((s, p) => s + (p.v || 0), 0) || 1;
  return (
    <div className="segments" style={{ height }}>
      {parts.map((p, i) => (
        <motion.div key={i} style={{ background: p.color }} initial={{ width: 0 }} animate={{ width: `${(p.v / total) * 100}%` }} transition={{ duration: 1, delay: 0.1 + i * 0.08, ease }} title={p.label} />
      ))}
    </div>
  );
}

/** Semicircle gauge for ratios */
export function Gauge({ value, min = 0, max = 2, zones, size = 150 }) {
  const reduce = useReducedMotion();
  const r = size / 2 - 10, cx = size / 2, cy = size / 2;
  const ang = (v) => Math.PI * (1 - (Math.max(min, Math.min(max, v)) - min) / (max - min));
  const pt = (a, rr = r) => [cx + rr * Math.cos(a), cy - rr * Math.sin(a)];
  const arc = (a0, a1) => { const [x0, y0] = pt(a0), [x1, y1] = pt(a1); return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`; };
  const a = ang(value ?? min);
  return (
    <svg width={size} height={size / 2 + 14} aria-hidden="true">
      {zones.map((z, i) => <path key={i} d={arc(ang(z.from), ang(z.to))} stroke={z.color} strokeWidth="9" fill="none" strokeLinecap="round" opacity="0.9" />)}
      {value != null && (
        <motion.g initial={reduce ? false : { rotate: -90 }} animate={{ rotate: 90 - (a * 180) / Math.PI }} transition={{ duration: 1.3, ease }} style={{ originX: `${cx}px`, originY: `${cy}px` }}>
          <line x1={cx} y1={cy} x2={cx} y2={cy - r + 4} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </motion.g>
      )}
      <circle cx={cx} cy={cy} r="6" fill="#fff" />
    </svg>
  );
}
