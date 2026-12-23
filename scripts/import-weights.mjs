// Weigh-ins sent from the iPhone Shortcut (Apple Health, fed by the Xiaomi S200 scale).
// Input: one string like "2026-12-23 07:12=69.1;2026-12-22=68.9" (date, optional time, kg).
// Several weigh-ins on the same day are averaged. Anything that doesn't look like a
// date and a sane weight is ignored, since the text comes from outside the repo.
import { readJson, writeJson, src } from './lib.mjs';

const raw = String(process.env.WEIGHTS || process.argv[2] || '');
const byDay = {};
for (const part of raw.split(/[;\n]+/)) {
  const m = part.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[ T][\d:]{4,8})?\s*=\s*(\d{2,3}(?:[.,]\d{1,3})?)\s*(?:kg)?$/i);
  if (!m) continue;
  const kg = Number(m[2].replace(',', '.'));
  if (!(kg >= 30 && kg <= 200)) continue;
  (byDay[m[1]] ||= []).push(kg);
}
const days = Object.keys(byDay);
if (!days.length) { console.log('No valid weigh-ins in the input'); process.exit(0); }

const file = src('manual-weights.json');
const rows = readJson(file, []).filter((r) => !byDay[r.date] || r.src !== 'health');
for (const d of days) {
  const v = byDay[d];
  const avg = Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
  const i = rows.findIndex((r) => r.date === d);
  const row = { date: d, weight: avg, src: 'health' };
  if (i >= 0) rows[i] = row; else rows.push(row);
}
rows.sort((a, b) => a.date.localeCompare(b.date));
writeJson(file, rows);
console.log(`Saved ${days.length} day(s): ${days.sort().map((d) => d + ' ' + rows.find((r) => r.date === d).weight).join(', ')}`);
