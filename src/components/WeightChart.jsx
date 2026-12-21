import { Chips, Legend, Empty } from './ui.jsx';
import { Lines } from './charts.jsx';
import { useParam } from '../lib/params.js';
import { fmtDate, weekStart, addDays, fmtMonth } from '../lib/format.js';
import { SHADE } from '../lib/colors.js';

// Weekly average by default: daily weigh-ins swing with water and food, the weekly
// mean shows the real trend. A toggle switches to every individual weigh-in.
export function weeklyWeights(daily) {
  const weeks = new Map();
  for (const r of daily) {
    if (!r.weight) continue;
    const wk = weekStart(r.date);
    if (!weeks.has(wk)) weeks.set(wk, []);
    weeks.get(wk).push(r.weight);
  }
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([week, v]) => ({ week, weight: v.reduce((s, x) => s + x, 0) / v.length, n: v.length }));
}

export default function WeightChart({ d, height = 220, targets = [], compact = false }) {
  const [mode, setMode] = useParam('weight', 'weekly');
  const daily = d.daily.filter((r) => r.weight);
  const weekly = weeklyWeights(d.daily);
  if (daily.length < 2) return <Empty>Log weight in Coros, on a Garmin scale, or send a screenshot of your scale app and it shows here.</Empty>;

  const rows = mode === 'weekly'
    ? weekly.map((w) => ({ label: `Week of ${fmtDate(w.week, true)} · ${w.n} weigh-in${w.n > 1 ? 's' : ''}`, date: w.week, y: w.weight }))
    : daily.map((r) => ({ label: fmtDate(r.date, true), date: r.date, y: r.weight }));
  // Short axis labels: month and 2-digit year, e.g. "Dec 26"
  const ticks = rows.map((r) => `${fmtMonth(r.date)} ${r.date.slice(2, 4)}`);
  const data = rows.map((r, x) => ({ x, y: r.y }));
  const last = weekly[weekly.length - 1], prev = weekly[weekly.length - 2];
  // Only compare with the calendar week straight before, not an older week that had weigh-ins.
  const change = last && prev && prev.week === addDays(last.week, -7) ? last.weight - prev.weight : null;
  const thisWeek = last && last.week === weekStart(d.today);

  return (
    <div className="weight-chart">
      <div className="wc-top">
        <Chips label="Weight view" value={mode} onChange={setMode} options={[{ value: 'weekly', label: 'Weekly avg' }, { value: 'daily', label: 'Daily' }]} />
        {!compact && last && (
          <span className="muted small">
            {thisWeek ? 'This week' : `Week of ${fmtDate(last.week)}`} {last.weight.toFixed(1)} kg{change != null ? ` · ${change > 0 ? '+' : ''}${change.toFixed(1)} vs the week before` : ''}
          </span>
        )}
      </div>
      {!compact && <Legend items={[{ label: mode === 'weekly' ? 'Weekly average' : 'Weigh-ins', color: '#fff' }, ...(targets.length ? [{ label: 'Targets', color: SHADE.mid, dashed: true }] : [])]} />}
      <Lines labels={rows.map((r) => r.label)} ticks={ticks} dots
        series={[{ key: 'w', label: mode === 'weekly' ? 'Avg' : 'Weight', color: '#fff', data, area: !compact },
          ...targets.map((tw, i) => ({ key: 't' + i, label: `Target ${i + 1}`, color: SHADE.mid, dashed: true, width: 1.3, data: data.map((p) => ({ x: p.x, y: tw })) }))]}
        height={height} format={(v) => `${v.toFixed(1)} kg`}
        ariaLabel={`Weight ${mode === 'weekly' ? 'weekly average' : 'weigh-ins'}, latest ${rows[rows.length - 1].y.toFixed(1)} kg`} />
    </div>
  );
}
