// Daily refresh: pull every source, merge, write status. Each source fails on its own
// without stopping the others, so one broken login never blanks the dashboard.
import { fetchStrava } from './strava.mjs';
import { fetchGarmin } from './garmin.mjs';
import { fetchCoros } from './coros.mjs';
import { merge } from './merge.mjs';
import { readJson, writeJson, pub } from './lib.mjs';

const full = process.argv.includes('--full');
const meta = readJson(pub('meta.json'), { sources: {} });
meta.sources ||= {};

for (const [name, fn] of [['strava', fetchStrava], ['garmin', fetchGarmin], ['coros', fetchCoros]]) {
  console.log(`\n== ${name}`);
  const prev = meta.sources[name] || {};
  try {
    const r = await fn({ full });
    console.log(JSON.stringify(r));
    meta.sources[name] = r.skipped
      ? { ...prev, ok: false, skipped: true, note: r.note }
      : { ok: r.ok, at: r.ok ? new Date().toISOString() : prev.at, count: r.count, days: r.days, note: r.note, errors: r.errors?.slice(0, 3), keyProblem: r.keyProblem };
  } catch (e) {
    console.log(`  ${name} failed: ${e.message}`);
    meta.sources[name] = { ...prev, ok: false, note: e.message.slice(0, 200) };
  }
}

merge();
meta.updated = new Date().toISOString();
delete meta.seeded;
writeJson(pub('meta.json'), meta);
