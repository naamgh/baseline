import { useParam } from '../lib/params.js';
import { Card, CardHead, Chips, PageHead, RANGES, Legend, Empty, Stat } from '../components/ui.jsx';
import { Bars, Lines } from '../components/charts.jsx';
import { C, SHADE } from '../lib/colors.js';
import { fmtDate } from '../lib/format.js';
import { avg } from '../lib/data.js';
import { useDaily } from './Recovery.jsx';

export default function Health({ d }) {
  const [range, setRange] = useParam('r', '3m');
  const days = useDaily(d, range);
  const labels = days.map((x) => fmtDate(x.date));
  const pts = (f) => days.map((x, i) => ({ x: i, y: x.v ? f(x.v) ?? null : null }));
  const has = (f) => days.some((x) => x.v && f(x.v) != null);
  const t = d.config.targets || {};
  const steps = days.map((x) => x.v?.steps).filter(Boolean);
  const stress = days.map((x) => x.v?.stress).filter(Boolean);
  const weights = d.daily.filter((r) => r.weight);

  return (
    <div className="page">
      <PageHead title="Daily health" right={<Chips label="Range" value={range} onChange={setRange} options={RANGES} />} />
      <div className="bento">
        <Card tone="health" span="s3"><Stat label="Avg steps" value={steps.length ? Math.round(avg(steps)).toLocaleString() : '-'} sub="per day" /></Card>
        <Card tone="heart" span="s3" delay={0.04}><Stat label="Avg stress" value={stress.length ? Math.round(avg(stress)) : '-'} sub="0 to 100" /></Card>
        <Card tone="goal" span="s3" delay={0.08}><Stat label="Weight" value={d.weight?.toFixed(1) ?? '-'} unit="kg" sub={t.weightKg ? `targets ${t.weightKg.join(' then ')} kg` : null} /></Card>
        <Card tone="recovery" span="s3" delay={0.12}><Stat label="VO2max" value={[...d.daily].reverse().find((r) => r.vo2)?.vo2 ?? d.profile.coros?.vo2 ?? '-'} sub="Coros EvoLab" /></Card>

        <Card tone="health" span="s8">
          <CardHead title="Steps" />
          {steps.length ? <Bars data={days.map((x) => ({ label: fmtDate(x.date), short: fmtDate(x.date), values: { s: x.v?.steps || 0 } }))} keys={[{ key: 's', color: C.health.c, label: 'Steps' }]} target={10000} height={220} format={(v) => Math.round(v).toLocaleString()} highlightLast={false} ariaLabel="Daily steps" /> : <Empty>No step data in this range.</Empty>}
        </Card>

        <Card tone="heart" span="s4">
          <CardHead title="Stress" />
          {stress.length ? <Lines labels={labels} series={[{ key: 's', label: 'Stress', color: C.heart.c, data: pts((v) => v.stress), area: true }]} height={220} yDomain={[0, 100]} format={(v) => Math.round(v)} ariaLabel="Average daily stress" /> : <Empty>No stress data in this range.</Empty>}
        </Card>

        <Card tone="goal" span="s6">
          <CardHead title="Weight" right={<Legend items={[{ label: 'Weight', color: C.goal.c }, { label: 'Targets', color: '#fff', dashed: true }]} />} />
          {weights.length > 1 ? (
            <Lines labels={weights.map((r) => fmtDate(r.date, true))} series={[{ key: 'w', label: 'Weight', color: C.goal.c, data: weights.map((r, x) => ({ x, y: r.weight })) },
              ...(t.weightKg || []).map((tw, i) => ({ key: 't' + i, label: `Target ${i + 1}`, color: '#ffffff80', dashed: true, width: 1.3, data: weights.map((_, x) => ({ x, y: tw })) }))]}
              dots height={220} format={(v, s) => `${v.toFixed(1)} kg`} ariaLabel="Weight over time against targets" />
          ) : <Empty>Log weight in Coros or on a Garmin scale and it shows here.</Empty>}
        </Card>

        <Card tone="recovery" span="s6">
          <CardHead title="Body Battery (Garmin)" />
          {has((v) => v.bbCharged) ? (
            <>
              <Legend items={[{ label: 'Charged', color: C.recovery.c }, { label: 'Drained', color: SHADE.soft }]} />
              <Bars data={days.map((x) => ({ label: fmtDate(x.date), short: fmtDate(x.date), values: { c: x.v?.bbCharged || 0, d: x.v?.bbDrained || 0 } }))}
                keys={[{ key: 'c', color: C.recovery.c, label: 'Charged' }, { key: 'd', color: SHADE.soft, label: 'Drained' }]} height={220} format={(v) => Math.round(v)} highlightLast={false} ariaLabel="Body Battery charged and drained each day" />
            </>
          ) : <Empty>Body Battery appears once Garmin sends daily summaries.</Empty>}
        </Card>

        <Card tone="recovery" span="s6">
          <CardHead title="VO2max" />
          {has((v) => v.vo2) ? <Lines labels={labels} series={[{ key: 'v', label: 'Run', color: C.run.c, data: pts((v) => v.vo2) }, ...(has((v) => v.vo2Ride) ? [{ key: 'r', label: 'Ride', color: C.ride.c, data: pts((v) => v.vo2Ride) }] : [])]} dots height={200} format={(v) => v.toFixed(1)} ariaLabel="VO2max trend" /> : <Empty>No VO2max readings in this range.</Empty>}
        </Card>

        <Card tone="health" span="s6">
          <CardHead title="Active calories" />
          {has((v) => v.kcal) ? <Bars data={days.map((x) => ({ label: fmtDate(x.date), short: fmtDate(x.date), values: { k: x.v?.kcal || 0 } }))} keys={[{ key: 'k', color: C.load.c, label: 'kcal' }]} height={200} format={(v) => `${Math.round(v)} kcal`} highlightLast={false} ariaLabel="Active calories per day" /> : <Empty>No calorie data in this range.</Empty>}
        </Card>
      </div>
    </div>
  );
}
