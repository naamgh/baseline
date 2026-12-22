import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useData } from './lib/data.js';
import { ago, sydneyTime } from './lib/format.js';
import Overview from './views/Overview.jsx';
import Sport from './views/Sport.jsx';
import Recovery from './views/Recovery.jsx';
import Health from './views/Health.jsx';
import Goals from './views/Goals.jsx';
import Insights from './views/Insights.jsx';
import Activities from './views/Activities.jsx';
import ActivityDetail from './views/ActivityDetail.jsx';
const MapView = lazy(() => import('./views/MapView.jsx'));

const NAV = [
  { id: '', label: 'Overview' }, { id: 'run', label: 'Run' }, { id: 'ride', label: 'Ride' }, { id: 'swim', label: 'Swim' }, { id: 'recovery', label: 'Recovery' },
  { id: 'insights', label: 'Insights' }, { id: 'health', label: 'Health' }, { id: 'goals', label: 'Goals' }, { id: 'activities', label: 'Activities' }, { id: 'map', label: 'Map' },
];

function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('?')[0];
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const f = () => setRoute(read());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const go = (r) => {
    location.hash = '/' + r;
    if (!r.startsWith('activity/')) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return [route, go];
}

export default function App() {
  const d = useData();
  const [route, go] = useRoute();
  const section = route.split('/')[0];

  return (
    <>
      <div className="bg" aria-hidden="true"><i className="b1" /><i className="b2" /><i className="b3" /><i className="b4" /><div className="grain" /></div>
      <header className="top">
        <button className="brand" onClick={() => go('')} aria-label="Baseline home">
          <span className="logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M2 14h4l2.5-6 4 11 3-8 1.8 3H22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          Baseline
        </button>
        <TodayDate />
        {d && <Status meta={d.meta} />}
      </header>
      <nav className="nav" aria-label="Sections">
        <div className="nav-in">
          {NAV.map((n) => (
            <button key={n.id} className={`nav-b ${section === n.id || (n.id === 'activities' && section === 'activity') ? 'on' : ''}`} onClick={() => go(n.id)}>
              {(section === n.id || (n.id === 'activities' && section === 'activity')) && <motion.span layoutId="navpill" className="nav-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span className="nav-lab">{n.label}</span>
            </button>
          ))}
        </div>
      </nav>
      <main className="main">
        {!d ? <Loading /> : (
          <AnimatePresence mode="wait">
            <motion.div key={section + (section === 'activity' ? route : '')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.28 }}>
              <Alerts d={d} />
              {section === '' && <Overview d={d} go={go} />}
              {['run', 'ride', 'swim'].includes(section) && <Sport key={section} d={d} go={go} sport={section} />}
              {section === 'training' && <Sport key="run" d={d} go={go} sport="run" />}
              {section === 'recovery' && <Recovery d={d} go={go} />}
              {section === 'health' && <Health d={d} go={go} />}
              {section === 'goals' && <Goals d={d} go={go} />}
              {section === 'insights' && <Insights d={d} go={go} />}
              {section === 'activities' && <Activities d={d} go={go} />}
              {section === 'activity' && <ActivityDetail d={d} id={route.split('/')[1]} go={go} />}
              {section === 'map' && <Suspense fallback={<Loading />}><MapView d={d} go={go} /></Suspense>}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
      <footer className="foot">
        {d && <span>Updated {sydneyTime(d.meta.updated)} Sydney time ({ago(d.meta.updated)}) · refreshes daily from 6am · {d.activities.length} activities since {d.first} · all times Sydney</span>}
      </footer>
    </>
  );
}

function Status({ meta }) {
  const s = meta.sources || {};
  return (
    <div className="status" title={`Updated ${sydneyTime(meta.updated)} Sydney time`}>
      {['coros', 'garmin', 'strava'].map((k) => (
        <span key={k} className={`st ${s[k]?.ok ? 'ok' : s[k]?.at ? 'stale' : 'off'}`} title={s[k]?.note || (s[k]?.ok ? `Updated ${ago(s[k].at)}` : 'Not connected yet')}>
          <i />{k[0].toUpperCase() + k.slice(1)}
        </span>
      ))}
    </div>
  );
}

function Alerts({ d }) {
  const s = d.meta.sources || {};
  const items = [];
  if (d.configError) items.push("config.json couldn't be read, probably a typo. Showing default targets until it's fixed. The daily build also checks it and won't publish a broken one.");
  if (s.garmin?.keyProblem) items.push('Garmin rejected the API key. It has probably expired. Make a new one on the Garmin Connect website and update the GARMIN_API_KEY secret on GitHub.');
  const exp = d.config.garminKeyExpires;
  if (exp) {
    const days = Math.round((new Date(exp) - new Date()) / 86400000);
    if (days <= 21) items.push(`Your Garmin API key expires in ${days} days (${exp}). Make a new one and update the GARMIN_API_KEY secret.`);
  }
  const nm = (k) => k[0].toUpperCase() + k.slice(1);
  for (const k of ['coros', 'strava', 'garmin']) {
    if (!s[k] || s[k].ok || s[k].keyProblem) continue;
    if (s[k].skipped) items.push(`${nm(k)} isn't set up for the daily refresh yet. Add its secrets on GitHub (see the README).`);
    else if (s[k].at) items.push(`${nm(k)} refresh failed on the last run: ${s[k].note || 'unknown error'}. Showing data from ${ago(s[k].at)}.`);
  }
  if (!items.length) return null;
  return <div className="alerts">{items.map((t, i) => <div key={i} className="alert">{t}</div>)}</div>;
}

function Loading() {
  return (
    <div className="loading">
      <div className="pulse" />
      <span>Loading your data</span>
    </div>
  );
}

function TodayDate() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  const opt = { timeZone: 'Australia/Sydney' };
  const wd = now.toLocaleDateString('en-AU', { ...opt, weekday: 'long' });
  const dm = now.toLocaleDateString('en-AU', { ...opt, day: 'numeric', month: 'long' });
  const iso = now.toLocaleDateString('en-CA', opt);
  return <time className="top-date" dateTime={iso}><span>{wd}</span> {dm}</time>;
}
