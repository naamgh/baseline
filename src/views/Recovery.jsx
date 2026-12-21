import { useState } from 'react';
import { Card, CardHead, Chips, PageHead, RANGES, Legend, Empty, Stat } from '../components/ui.jsx';
import { Bars, Lines } from '../components/charts.jsx';
import { C } from '../lib/colors.js';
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

  return (
    <div className="page">
      <PageHead title="Sleep and recovery" sub="Coros first, Garmin fills the gaps" right={<Chips label="Range" value={range} onChange={setRange} options={RANGES} />} />
      <div className="bento">
        <Card tone="recovery" span="s3"><Stat label="Avg HRV" value={hrvs.length ? Math.round(avg(hrvs)) : '-'} unit="ms" sub={`${hrvs.length} nights`} /></Card>
        <Card tone="heart" span="s3" delay={0.04}><Stat label="Avg resting HR" value={rhrs.length ? Math.round(avg(rhrs)) : '-'} unit="bpm" sub={rhrs.length ? `low ${Math.min(...rhrs)}` : null} /></Card>
        <Card tone="sleep" span="s3" delay={0.08}><Stat label="Avg sleep" value={slept.length ? hm(avg(slept)) : '-'} sub={`${slept.length} nights tracked`} /></Card>
        <Card tone="sleep" span="s3" delay={0.12}><Stat label={`Nights over ${sleepT}h`} value={slept.length ? `${nightsOk}/${slept.length}` : '-'} sub={slept.length ? `${Math.round((nightsOk / slept.length) * 100)}%` : null} /></Card>

        <Card tone="recovery" span="s8">
          <CardHead title="Overnight HRV" right={<Legend items={[{ label: 'HRV', color: C.recovery.c }, { label: 'Baseline', color: '#ffffff99', dashed: true }, { label: 'Normal range', color: C.recovery.c + '44' }]} />} />
          {has((v) => v.hrv) ? (
            <Lines labels={labels} band={days.map((x, i) => ({ x: i, lo: x.v?.hrvLow ?? null, hi: x.v?.hrvHigh ?? null }))}
              series={[{ key: 'h', label: 'HRV', color: C.recovery.c, data: pts((v) => v.hrv), area: true }, { key: 'b', label: 'Baseline', color: '#ffffff99', data: pts((v) => v.hrvBase), dashed: true, width: 1.5 }]}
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
          <CardHead title="Sleep" right={<Legend items={[{ label: 'Deep', color: '#6A4CFF' }, { label: 'Light', color: '#A07CFF' }, { label: 'REM', color: '#E0A8FF' }, { label: 'Awake', color: 'rgba(255,255,255,0.35)' }, { label: `${sleepT}h target`, color: '#fff', dashed: true }]} />} />
          {slept.length ? (
            <Bars data={sleepBars} keys={[{ key: 'deep', color: '#6A4CFF', label: 'Deep' }, { key: 'light', color: '#A07CFF', label: 'Light' }, { key: 'rem', color: '#E0A8FF', label: 'REM' }, { key: 'awake', color: 'rgba(255,255,255,0.35)', label: 'Awake' }]}
              target={sleepT} height={240} format={(v) => hm(v * 60)} highlightLast={false} ariaLabel="Nightly sleep by stage" />
          ) : <Empty>No sleep tracked in this range.</Empty>}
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
