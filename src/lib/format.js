export const TZ = 'Australia/Sydney';

export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}
export function addDays(d, n) {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}
// Monday of the week containing d
export function weekStart(d) {
  const t = new Date(d + 'T00:00:00Z');
  const dow = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dow);
  return t.toISOString().slice(0, 10);
}
export const dow = (d) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const dayName = (d) => DAY[dow(d)];
export function fmtDate(d, withYear = false) {
  const [y, m, dd] = d.slice(0, 10).split('-');
  return `${+dd} ${MON[+m - 1]}${withYear ? ' ' + y : ''}`;
}
export const fmtMonth = (d) => MON[+d.slice(5, 7) - 1];
export const fmtTime = (iso) => iso?.slice(11, 16) || '';

export function km(m, dp = 1) {
  if (m == null) return '-';
  return (m / 1000).toFixed(m >= 100000 ? 0 : dp);
}
export function dur(sec, { short = false } = {}) {
  if (sec == null) return '-';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (short) return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export function hm(min) {
  if (min == null) return '-';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
export function pace(speed) {
  // m/s -> "m:ss /km"
  if (!speed) return '-';
  const s = 1000 / speed;
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
}
export const kmh = (speed) => (speed ? (speed * 3.6).toFixed(1) : '-');
export function parseHms(s) {
  const p = s.split(':').map(Number);
  return p.reduce((a, v) => a * 60 + v, 0);
}
export const round = (v, dp = 0) => (v == null ? '-' : Number(v).toFixed(dp));
export function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
// A timestamp shown as Sydney time, e.g. "6:14am Tue 22 Dec", whatever timezone the viewer is in.
export function sydneyTime(iso) {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true, weekday: 'short', day: 'numeric', month: 'short' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}${(p.dayPeriod || '').toLowerCase()} ${p.weekday} ${p.day} ${p.month}`;
}
export function ago(iso) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
