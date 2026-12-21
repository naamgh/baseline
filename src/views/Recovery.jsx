import { useState } from 'react';
import { Card, CardHead, Chips, PageHead, RANGES, Legend, Empty, Stat } from '../components/ui.jsx';
import { Bars, Lines } from '../components/charts.jsx';
import { C, SLEEP_STAGES, SHADE } from '../lib/colors.js';
import { addDays, fmtDate, hm } from '../lib/format.js';
import { dailyRange, avg } from '../lib/data.js';

export function useDaily(d, range) {
  const firstDaily = d.daily[0]?.date || d.today;
  const from = range === 'all' ? firstDaily : addDays(d.today, -({ '4w': 27, '3m': 90, '12m': 364 }[range]));
  return dailyRange(d, from < firstDaily ? firstDaily : from, d.today);
}

export default function Recovery({ d }) {
  const [range, setRange] = useState('3m');
  const days = useDaily(d, range);
  const labels = days.map((x) => fmtDate(x.date));
  const pts = (f) => days.map((x, i) => ({ x: i, y: x.v ? f(x.v) ?? null : null }));
  const has = (f) => days.some((x) => x.v && f(x.v) != null);
  const sleepT = (d.config.targets?.sleepHours || 7);

  const sleepBars = days.map((x) => ({
    label: `${fmtDate(x.date)}${x.v?.sleep?.score ? ` · score ${x.v.sleep.score}` : ''}`, short: fmtDate(x.date),
    values: x.v?.sleep ? (x.v.sleep.deep != null
      ? { deep: x.v.sleep.deep / 60, light: x.v.sleep.light / 60, rem: x.v.sleep.rem / 60, awake: (x.v.sleep.awake || 0) / 60 }
      : { light: x.v.sleep.total / 60 }) : {},
  }));
  const slept = days.map((x) => x.v?.sleep?.total).filter(Boolean);
  const hrvs = days.map((x) => x.v?.hrv).filter(Boolean);
  const rhrs = days.map((x) => x.v?.rhr).filter(Boolean);
  const nightsOk = slept.filter((m) => m >= sleepT * 60).length;
  const loadDays = days.filter((x) => x.v?.load7 != null || x.v?.load42 != null);

  return (
    <div className="page">
      <PageHead title="Recovery" sub="Sleep, HRV and training load. Coros first, Garmin fills the gaps" right={<Chips label="Range" value={range} onChange={setRange} options={RANGES} />} />
      <div className="bento">
        <Card tone="recovery" span="s3"><Stat label="Avg HRV" value={hrvs.length ? Math.round(avg(hrvs)) : '-'} unit="ms" sub={`${hrvs.length} nights`} /></Card>
        <Card tone="heart" span="s3" delay={0.04}><Stat label="Avg resting HR" value={rhrs.length ? Math.round(avg(rhrs)) : '-'} unit="bpm" sub={rhrs.length ? `low ${Math.min(...rhrs)}` : null} /></Card>
        <Card tone="sleep" span="s3" delay={0.08}><Stat label="Avg sleep" value={slept.length ? hm(avg(slept)) : '-'} sub={`${slept.length} nights tracked`} /></Card>
        <Card tone="sleep" span="s3" delay={0.12}><Stat label={`Nights over ${sleepT}h`} value={slept.length ? `${nightsOk}/${slept.length}` : '-'} sub={slept.length ? `${Math.round((nightsOk / slept.length) * 100)}%` : null} /></Card>

        <Card tone="recovery" span="s8">
          <CardHead title="Overnight HRV" right={<Legend items={[{ label: 'HRV', color: '#fff' }, { label: 'Baseline', color: SHADE.mid, dashed: true }, { label: 'Normal range', color: 'rgba(255,255,255,0.2)' }]} />} />
          {has((v) => v.hrv) ? (
            <Lines labels={labels} band={days.map((x, i) => ({ x: i, lo: x.v?.hrvLow ?? null, hi: x.v?.hrvHigh ?? null }))}
              series={[{ key: 'h', label: 'HRV', color: C.recovery.c, data: pts((v) => v.hrv), area: true }, { key: 'b', label: 'Baseline', color: SHADE.mid, data: pts((v) => v.hrvBase), dashed: true, width: 1.5 }]}
              height={230} format={(v) => `${Math.round(v)} ms`} ariaLabel="Overnight HRV with baseline and normal range" />
          ) : <Empty>No HRV in this range.</Empty>}
        </Card>

        <Card tone="recovery" span="s4">
          <CardHead title="Recovery %" />
          {has((v) => v.recovery) ? (
            <Bars data={days.map((x) => ({ label: fmtDate(x.date), short: fmtDate(x.date), values: { r: x.v?.recovery || 0 } }))} keys={[{ key: 'r', color: C.recovery.c, label: 'Recovery' }]} height={230} format={(v) => `${v}%`} highlightLast={false} ariaLabel="Daily recovery percentage" />
          ) : <Empty>No recovery data in this range.</Empty>}
        </Card>

        <Card tone="sleep" span="s12">
          <CardHead title="Sleep" right={<Legend items={[...SLEEP_STAGES.map((x) => ({ label: x.label, color: x.color })), { label: `${sleepT}h target`, color: '#fff', dashed: true }]} />} />
          {slept.length ? (
            <Bars data={sleepBars} keys={SLEEP_STAGES.map((x) => ({ key: x.key, color: x.color, label: x.label }))}
              target={sleepT} height={240} format={(v) => hm(v * 60)} highlightLast={false} ariaLabel="Nightly sleep by stage" />
          ) : <Empty>No sleep tracked in this range.</Empty>}
        </Card>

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

        <Card tone="heart" span="s6">
          <CardHead title="Resting heart rate" />
          {has((v) => v.rhr) ? <Lines labels={labels} series={[{ key: 'r', label: 'RHR', color: C.heart.c, data: pts((v) => v.rhr), area: true }]} dots height={200} format={(v) => `${Math.round(v)} bpm`} ariaLabel="Resting heart rate" /> : <Empty>No resting HR in this range.</Empty>}
        </Card>

        <Card tone="sleep" span="s6">
          <CardHead title="Sleep score" />
          {has((v) => v.sleep?.score) ? <Lines labels={labels} series={[{ key: 's', label: 'Score', color: C.sleep.c, data: pts((v) => v.sleep?.score), area: true }]} dots height={200} format={(v) => Math.round(v)} ariaLabel="Sleep score" /> : <Empty>No sleep scores in this range.</Empty>}
        </Card>
      </div>
    </div>
  );
}
