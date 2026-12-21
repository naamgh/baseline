import { useEffect, useId, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'motion/react';
import { C } from '../lib/colors.js';

export function Card({ tone = 'other', className = '', span, onClick, children, delay = 0, style, label }) {
  const t = C[tone] || C.other;
  const Tag = onClick ? motion.button : motion.section;
  return (
    <Tag
      className={`card ${onClick ? 'card-click' : ''} ${className}`}
      style={{ '--tone': t.c, '--g0': t.g[0], '--g1': t.g[1], ...style }}
      data-span={span}
      onClick={onClick}
      aria-label={label}
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={onClick ? { y: -3 } : undefined}
      whileTap={onClick ? { scale: 0.985 } : undefined}
    >
      <div className="card-glow" aria-hidden="true" />
      {children}
    </Tag>
  );
}

export function CardHead({ icon, title, right, info }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div className="card-head">
        <h2 className="card-title">
          {icon && <span className="dot" aria-hidden="true" />}{title}
          {info && (
            <button className="info-b" aria-expanded={open} aria-controls={id} aria-label={`What is ${typeof title === 'string' ? title : 'this'}?`}
              onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>i</button>
          )}
        </h2>
        {right && <span className="card-right">{right}</span>}
      </div>
      {info && open && <p id={id} className="info">{info}</p>}
    </>
  );
}

/** Number that counts up when it scrolls into view */
export function Num({ value, dp = 0, format, className = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const fmt = format || ((v) => Number(v).toLocaleString('en-AU', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  useEffect(() => {
    if (!ref.current) return;
    if (value == null || Number.isNaN(value)) { ref.current.textContent = '-'; return; }
    if (reduce || !inView) { ref.current.textContent = fmt(reduce ? value : 0); if (reduce) return; }
    if (!inView) return;
    const c = animate(0, value, { duration: 1.2, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = fmt(v); } });
    return () => c.stop();
  }, [value, inView]);
  return <span ref={ref} className={`num ${className}`} />;
}

export function Stat({ label, value, unit, sub, tone }) {
  return (
    <div className="stat" style={tone ? { '--tone': C[tone].c } : undefined}>
      <div className="stat-l">{label}</div>
      <div className="stat-v">{value}{unit && <span className="unit">{unit}</span>}</div>
      {sub && <div className="stat-s">{sub}</div>}
    </div>
  );
}

export function Chips({ options, value, onChange, label }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} className={`chip ${value === o.value ? 'on' : ''}`} aria-pressed={value === o.value} onClick={() => onChange(o.value)} style={o.color ? { '--chip': o.color } : undefined}>
          {o.color && <i style={{ background: o.color }} />}{o.label}
        </button>
      ))}
    </div>
  );
}

export const RANGES = [
  { value: '4w', label: '4W' }, { value: '3m', label: '3M' }, { value: '12m', label: '12M' }, { value: 'all', label: 'All' },
];

export function PageHead({ title, sub, right }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map((i) => <span key={i.label}><i style={{ background: i.color, ...(i.dashed ? { background: 'none', borderTop: `2px dashed ${i.color}`, height: 0 } : {}) }} />{i.label}</span>)}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
