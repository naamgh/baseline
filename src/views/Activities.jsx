import { useMemo, useState } from 'react';
import { useParam } from '../lib/params.js';
import { Card, Chips, PageHead, Empty } from '../components/ui.jsx';
import SportIcon from '../components/SportIcon.jsx';
import { sportColor, SPORT_LABEL, SPORTS } from '../lib/colors.js';
import { fmtDate, fmtTime, km, dur, pace, kmh, dayName } from '../lib/format.js';

const SRC_LABEL = { strava: 'S', garmin: 'G', coros: 'C' };

export function primaryStat(a) {
  if (a.sport === 'run' || a.sport === 'walk') return a.speed ? `${pace(a.speed)} /km` : null;
  if (a.sport === 'swim') return a.speed ? `${dur(100 / a.speed)} /100m` : null;
  if (a.sport === 'ride') return a.watts ? `${Math.round(a.watts)} W` : a.speed ? `${kmh(a.speed)} km/h` : null;
  return a.hr ? `${Math.round(a.hr)} bpm` : null;
}

export function ActivityRow({ a, onClick }) {
  return (
    <button className="act-row" onClick={onClick}>
      <span className="act-ic" style={{ '--c': sportColor(a.sport) }} title={SPORT_LABEL[a.sport]}><SportIcon sport={a.sport} /></span>
      <span className="act-main">
        <span className="act-name">{a.name}</span>
        <span className="act-meta">{dayName(a.date)} {fmtDate(a.date)} · {fmtTime(a.start)}{a.indoor ? ' · indoor' : ''}{a.place ? ` · ${a.place.replace(/ (City )?Council/, '')}` : ''}</span>
      </span>
      <span className="act-nums">
        <b>{a.dist ? `${km(a.dist)} km` : dur(a.time, { short: true })}</b>
        <span>{[a.dist ? dur(a.time, { short: true }) : null, primaryStat(a)].filter(Boolean).join(' · ')}</span>
      </span>
    </button>
  );
}

export default function Activities({ d, go }) {
  const [q, setQ] = useParam('q', '');
  const [sport, setSport] = useParam('sport', 'all');
  const [limit, setLimit] = useState(60);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return d.activities.filter((a) => (sport === 'all' || a.sport === sport) && (!s || `${a.name} ${a.place || ''} ${a.desc || ''} ${a.date}`.toLowerCase().includes(s)));
  }, [q, sport, d]);
  const used = SPORTS.filter((s) => d.activities.some((a) => a.sport === s));
  // Group by month
  const groups = [];
  for (const a of list.slice(0, limit)) {
    const m = a.date.slice(0, 7);
    if (groups[groups.length - 1]?.m !== m) groups.push({ m, items: [] });
    groups[groups.length - 1].items.push(a);
  }
  const tot = list.reduce((s, a) => s + (a.dist || 0), 0);
  return (
    <div className="page">
      <PageHead title="Activity log" sub={`${list.length} activities · ${km(tot, 0)} km`} />
      <div className="filters">
        <label className="search">
          <span className="sr-only">Search activities</span>
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(60); }} placeholder="Search name, place, notes or date" />
        </label>
        <Chips label="Sport" value={sport} onChange={(v) => { setSport(v); setLimit(60); }} options={[{ value: 'all', label: 'All' }, ...used.map((s) => ({ value: s, label: SPORT_LABEL[s], color: sportColor(s) }))]} />
      </div>
      {groups.length === 0 && <Empty>No activities match that search.</Empty>}
      {groups.map((g) => (
        <Card key={g.m} tone="other" className="month">
          <div className="month-head">
            <span>{monthName(g.m)}</span>
            <span className="muted">{g.items.length} · {km(g.items.reduce((s, a) => s + (a.dist || 0), 0), 0)} km</span>
          </div>
          <div className="act-list">{g.items.map((a) => <ActivityRow key={a.id} a={a} onClick={() => go('activity/' + a.id)} />)}</div>
        </Card>
      ))}
      {list.length > limit && <button className="more" onClick={() => setLimit(limit + 80)}>Show more</button>}
    </div>
  );
}

export { SRC_LABEL };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Built from the date text itself so it never shifts with the viewer's timezone.
const monthName = (ym) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
