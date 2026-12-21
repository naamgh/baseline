// Strava: official API with a refresh token.
// Secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN
import { http, readJson, writeJson, src, clean, upsert, sleep } from './lib.mjs';

const SPORT = {
  Run: ['run'], TrailRun: ['run', 'trail'], VirtualRun: ['run', 'virtual'],
  Ride: ['ride'], VirtualRide: ['ride', 'virtual'], GravelRide: ['ride', 'gravel'],
  MountainBikeRide: ['ride', 'mtb'], EBikeRide: ['ride', 'ebike'],
  Swim: ['swim'], WeightTraining: ['strength'], Workout: ['strength'], Crossfit: ['strength'],
  Walk: ['walk'], Hike: ['walk', 'hike'], Yoga: ['other', 'yoga'],
};
const API = 'https://www.strava.com/api/v3';

export async function fetchStrava({ full = false, detailLimit = 40 } = {}) {
  const { STRAVA_CLIENT_ID: id, STRAVA_CLIENT_SECRET: secret, STRAVA_REFRESH_TOKEN: refresh } = process.env;
  if (!id || !secret || !refresh) return { ok: false, skipped: true, note: 'Strava secrets not set yet' };

  const tok = await http('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: id, client_secret: secret, grant_type: 'refresh_token', refresh_token: refresh }),
  }, { label: 'strava token' });
  const H = { headers: { Authorization: `Bearer ${tok.access_token}` } };

  let acts = readJson(src('strava-activities.json'), []);
  const routes = readJson(src('strava-routes.json'), {});
  const latest = acts.reduce((m, a) => (a.start > m ? a.start : m), '');
  // Re-read the last 10 days each run so edits and late uploads are picked up.
  const after = full || !latest ? 0 : Math.floor(new Date(latest + 'Z').getTime() / 1000) - 10 * 86400;

  const fresh = [];
  for (let page = 1; page < 100; page++) {
    const list = await http(`${API}/athlete/activities?per_page=200&page=${page}&after=${after}`, H, { label: 'strava list' });
    if (!list?.length) break;
    for (const a of list) {
      const [sport, sub0] = SPORT[a.sport_type] || ['other', String(a.sport_type || '').toLowerCase()];
      const sub = sub0 || (sport === 'ride' && a.trainer ? 'indoor' : undefined);
      const m = /(\d+)\s*Training Load/.exec(a.description || '');
      const rec = clean({
        id: 's' + a.id, src: ['strava'], stravaId: String(a.id), name: a.name, sport, sub, type: a.sport_type,
        start: String(a.start_date_local).replace('Z', ''), dist: a.distance, time: a.moving_time,
        elapsed: a.elapsed_time, elev: a.total_elevation_gain, speed: a.average_speed, maxSpeed: a.max_speed,
        hr: a.average_heartrate, maxHr: a.max_heartrate, watts: a.average_watts, np: a.weighted_average_watts,
        kj: a.kilojoules, cad: a.sport_type?.includes('Run') ? a.average_cadence * 2 : a.average_cadence,
        kcal: a.calories, re: a.suffer_score, load: m ? +m[1] : undefined, kudos: a.kudos_count, prs: a.pr_count,
        gear: a.gear_id, indoor: a.trainer || undefined, place: a.location_city || undefined,
        temp: a.average_temp,
      });
      fresh.push(rec);
      if (a.map?.summary_polyline) routes[rec.id] = a.map.summary_polyline;
    }
    if (list.length < 200) break;
  }
  acts = upsert(acts, fresh);

  // Athlete profile: FTP, weight, gear.
  const ath = await http(`${API}/athlete`, H, { label: 'strava athlete' });
  const gear = [...(ath.bikes || []).map((g) => ({ ...g, type: 'bike' })), ...(ath.shoes || []).map((g) => ({ ...g, type: 'shoe' }))]
    .map((g) => ({ id: g.id, type: g.type, name: g.name || g.nickname, dist: g.distance, retired: !!g.retired }));
  const profile = readJson(src('profile.json'), {});
  writeJson(src('profile.json'), clean({ ...profile, gear: gear.length ? gear : profile.gear, stravaFtp: ath.ftp, stravaWeight: ath.weight }));

  // Streams + laps for recent activities that don't have a detail file yet.
  const details = readJson(src('strava-details-index.json'), []);
  const have = new Set(details);
  const todo = acts.filter((a) => !have.has(a.id)).sort((a, b) => b.start.localeCompare(a.start)).slice(0, detailLimit);
  for (const a of todo) {
    try {
      const st = await http(`${API}/activities/${a.stravaId}/streams?keys=time,distance,heartrate,watts,velocity_smooth,altitude,cadence,latlng&key_by_type=true`, H, { label: 'strava streams' });
      const laps = await http(`${API}/activities/${a.stravaId}/laps`, H, { label: 'strava laps' });
      writeJson(src(`details/${a.id}.json`), compactDetail(st, laps));
      details.push(a.id);
      await sleep(400);
    } catch (e) {
      if (e.status === 429) { console.log('  strava rate limit reached, continuing tomorrow'); break; }
      details.push(a.id); // don't retry broken ones forever
    }
  }
  writeJson(src('strava-details-index.json'), details);
  writeJson(src('strava-activities.json'), acts);
  writeJson(src('strava-routes.json'), routes);
  return { ok: true, count: acts.length, added: fresh.length };
}

// Downsample streams to ~400 points so detail files stay small.
function compactDetail(st, laps) {
  const n = st?.time?.data?.length || 0;
  const step = Math.max(1, Math.ceil(n / 400));
  const keep = (k, f = (x) => x) => st?.[k]?.data ? st[k].data.filter((_, i) => i % step === 0).map(f) : undefined;
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return clean({
    t: keep('time'), d: keep('distance', Math.round), hr: keep('heartrate'), w: keep('watts'),
    v: keep('velocity_smooth', r1), alt: keep('altitude', r1), cad: keep('cadence'),
    hrAll: st?.heartrate?.data, tAll: st?.heartrate ? st.time.data : undefined,
    laps: (laps || []).map((l) => clean({ n: l.name, d: l.distance, t: l.moving_time, v: l.average_speed, hr: l.average_heartrate, w: l.average_watts, cad: l.average_cadence, e: l.total_elevation_gain })),
  });
}
