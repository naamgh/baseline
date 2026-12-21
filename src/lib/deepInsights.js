// Deep insights: written analysis of the whole dataset. Every number in the text is computed
// here from Nam's data; nothing is canned. Tone is direct on purpose. No em dashes.
import { addDays, daysBetween, dow, weekStart, fmtDate, km, dur, hm, pace, parseHms } from './format.js';
import { avg, sportWeek, riegelHalf, hrvRangeOn, restingHr } from './data.js';
import { readiness } from './insights.js';

const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const sum = (a) => a.reduce((s, x) => s + (x || 0), 0);
const sd = (a) => { const m = avg(a); return a.length > 1 ? Math.sqrt(avg(a.map((x) => (x - m) ** 2))) : 0; };
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const signed = (n, unit = '') => `${n > 0 ? '+' : ''}${n}${unit}`;
const r1 = (x) => Math.round(x * 10) / 10;
const plural = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;
const minsOfDay = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return (h < 12 ? h + 24 : h) * 60 + m; }; // after-midnight bedtimes sort late
const clock = (m) => { m = Math.round(m) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
function corr(xs, ys) {
  const n = xs.length; if (n < 5) return null;
  const mx = avg(xs), my = avg(ys);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { a += (xs[i] - mx) * (ys[i] - my); b += (xs[i] - mx) ** 2; c += (ys[i] - my) ** 2; }
  return b && c ? a / Math.sqrt(b * c) : null;
}

export function buildInsights(d) {
  const t = d.config.targets || {};
  const acts = d.activities;
  const today = d.today;
  const weeks = d.weeks.slice(0, -1); // completed weeks only
  const cur = d.weeks[d.weeks.length - 1];
  const last = (n) => weeks.slice(-n);
  const within = (days) => acts.filter((a) => daysBetween(a.date, today) < days);
  const runs = acts.filter((a) => a.sport === 'run');
  const rides = acts.filter((a) => a.sport === 'ride');
  const sections = [];
  const actions = [];

  // ================= Consistency =================
  {
    const items = [];
    const w12 = last(12);
    const sessions = w12.map((w) => w.count);
    const active = new Set(within(84).map((a) => a.date));
    const daysOff = 84 - active.size;
    items.push({
      title: 'How often you actually train', stat: `${r1(avg(sessions))}`, unit: 'sessions / week', tone: avg(sessions) >= 5 ? 'good' : avg(sessions) >= 3.5 ? 'info' : 'warn',
      body: `Over the last 12 weeks you averaged ${r1(avg(sessions))} sessions a week and trained on ${active.size} of 84 days, so ${daysOff} days off (${Math.round(daysOff / 12 * 10) / 10} a week). Your busiest week had ${Math.max(...sessions)} sessions and your quietest had ${Math.min(...sessions)}. ${Math.min(...sessions) <= 1 ? `A week with ${Math.min(...sessions) === 0 ? 'nothing' : 'one session'} in it is a hole in the block, not a rest week. Rest weeks still have 3 or 4 easy sessions.` : 'No dead weeks in that stretch, which is the base everything else is built on.'}`,
      spark: sessions,
    });

    // Day of week
    const byDow = Array.from({ length: 7 }, () => ({ n: 0, time: 0 }));
    for (const a of within(182)) { const i = dow(a.date); byDow[i].n++; byDow[i].time += a.time || 0; }
    const most = byDow.map((x, i) => ({ ...x, i })).sort((a, b) => b.time - a.time);
    const least = most[most.length - 1];
    items.push({
      title: 'Your training week has a shape', stat: DAY[most[0].i].slice(0, 3), unit: 'biggest day', tone: 'info',
      body: `In the last 6 months, ${DAY[most[0].i]} is your biggest day (${dur(most[0].time / 26, { short: true })} on average), followed by ${DAY[most[1].i]}. ${DAY[least.i]} is your lightest with ${least.n} sessions in 26 weeks${least.n < 6 ? ', which makes it your de facto rest day' : ''}. Weekends carry ${Math.round(((byDow[5].time + byDow[6].time) / sum(byDow.map((x) => x.time))) * 100)}% of your training time. That's normal for someone working weekdays, but it means a missed weekend costs you close to half a week.`,
      bars: byDow.map((x, i) => ({ label: DAY[i], short: DAY[i][0], v: x.time / 3600 / 26 })), barUnit: 'h',
    });

    // Time of day
    const hours = within(182).map((a) => +a.start.slice(11, 13));
    const morning = hours.filter((h) => h < 10).length, evening = hours.filter((h) => h >= 16).length;
    items.push({
      title: morning > evening * 2 ? 'Morning person' : 'Mornings and evenings', stat: `${Math.round((morning / (hours.length || 1)) * 100)}%`, unit: 'before 10am', tone: 'info',
      body: `${morning} of your last ${hours.length} sessions started before 10am and ${evening} after 4pm. ${morning > evening * 2 ? 'You train early. Protect the night before: your bedtime is now the thing that decides the quality of tomorrow\'s session.' : 'You split between mornings and evenings. Fine, but hard sessions late in the day push bedtime and sleep quality back.'}`,
    });

    // Streak
    const allDays = [...new Set(acts.map((a) => a.date))].sort();
    let best = 1, run = 1, bestEnd = allDays[0];
    for (let i = 1; i < allDays.length; i++) {
      run = daysBetween(allDays[i - 1], allDays[i]) === 1 ? run + 1 : 1;
      if (run > best) { best = run; bestEnd = allDays[i]; }
    }
    // Current streak, counting back from today (or yesterday if nothing logged yet today)
    let curStreak = 0;
    for (let x = active.has(today) ? today : addDays(today, -1); active.has(x); x = addDays(x, -1)) curStreak++;
    items.push({
      title: 'Streaks', stat: `${best}`, unit: 'days in a row, best ever', tone: 'info',
      body: `Your longest run of consecutive training days is ${best}, ending ${fmtDate(bestEnd, true)}. ${curStreak ? `You're on ${plural(curStreak, 'day')} right now.` : 'No session today yet.'} Streaks aren't the goal (rest days are where adaptation happens), but they show how sticky the habit is.`,
    });
    sections.push({ id: 'consistency', title: 'Consistency', lede: 'Showing up is the first variable. Here is how reliably you do it.', items });
  }

  // ================= Running =================
  if (runs.length) {
    const items = [];
    const r4 = sum(last(4).map((w) => sportWeek(w, 'run'))) / 4 / 1000;
    const r8 = sum(last(8).slice(0, 4).map((w) => sportWeek(w, 'run'))) / 4 / 1000;
    const hit = last(12).filter((w) => sportWeek(w, 'run') / 1000 >= t.runKmPerWeek).length;
    items.push({
      title: 'Run volume against your 30 km target', stat: r1(r4), unit: 'km / week, last 4', tone: r4 >= t.runKmPerWeek ? 'good' : r4 >= t.runKmPerWeek * 0.75 ? 'info' : 'warn',
      body: `You've averaged ${r1(r4)} km a week over the last 4 weeks, ${r4 >= r8 ? `up from ${r1(r8)}` : `down from ${r1(r8)}`} in the 4 before. You hit ${t.runKmPerWeek} km in ${hit} of the last 12 weeks. ${r4 < t.runKmPerWeek ? `The gap is ${r1(t.runKmPerWeek - r4)} km a week. That's one extra easy 6 to 8 km run, not heroics. Add it on a day you'd otherwise skip and the target takes care of itself.` : 'You are where you said you would be. Now hold it, not chase more.'}`,
      bars: last(12).map((w) => ({ label: `Week of ${fmtDate(w.week)}`, short: fmtDate(w.week), v: sportWeek(w, 'run') / 1000 })), barUnit: 'km', target: t.runKmPerWeek,
    });
    if (r4 < t.runKmPerWeek) actions.push(`Add one easy 6 to 8 km run this week. You're averaging ${r1(r4)} of ${t.runKmPerWeek} km.`);

    // Long run
    const longs = last(12).map((w) => Math.max(0, ...runs.filter((a) => a.date >= w.week && a.date <= addDays(w.week, 6)).map((a) => a.dist || 0)) / 1000);
    const longest8 = Math.max(...longs.slice(-8));
    const long16 = runs.filter((a) => a.dist >= 16000 && daysBetween(a.date, today) < 56);
    const longestEver = runs.reduce((m, a) => (a.dist > (m?.dist || 0) ? a : m), null);
    const race = (d.config.races || []).filter((r) => r.sport === 'run' && daysBetween(today, r.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
    const weeksOut = race ? Math.floor(daysBetween(today, race.date) / 7) : null;
    items.push({
      title: 'The long run', stat: r1(longest8), unit: 'km longest, last 8 weeks', tone: long16.length >= 3 ? 'good' : longest8 >= 16 ? 'info' : 'warn',
      body: `Your longest run in the last 8 weeks was ${r1(longest8)} km, and you've done ${plural(long16.length, 'run')} of 16 km or more in that time. ${longestEver.dist > 30000 ? `You've run ${km(longestEver.dist)} km before (${fmtDate(longestEver.date, true)}), so distance itself isn't the problem. ` : ''}${long16.length >= 3 ? 'The long run is in good shape. Keep one every week or two so it stays routine, not an event.' : `What's missing is regularity: a sub-2 half is built on a 16 to 18 km run most weekends, not one big day here and there.${race ? ` With ${weeksOut} weeks to ${race.name.replace('HOKA Runaway ', '')}, slot one in every second weekend now and weekly from March.` : ''}`} Long runs should feel easy for the first two thirds. If your long run pace is close to your 10 km pace, it's a tempo run in disguise.`,
      bars: longs.map((v, i) => ({ label: `Week of ${fmtDate(last(12)[i].week)}`, short: fmtDate(last(12)[i].week), v })), barUnit: 'km', target: 21.1,
    });
    if (long16.length < 3) actions.push(`Do a 16 km easy long run this weekend. You've done ${plural(long16.length, 'run')} that long in the last 8 weeks.`);

    // Aerobic efficiency: metres per minute per heartbeat
    const ef = runs.filter((a) => a.hr > 100 && a.speed && a.dist > 3000 && !a.sub).map((a) => ({ date: a.date, ef: (a.speed * 60) / a.hr, a }));
    const efNow = avg(ef.filter((x) => daysBetween(x.date, today) < 42).map((x) => x.ef));
    const efThen = avg(ef.filter((x) => daysBetween(x.date, today) >= 42 && daysBetween(x.date, today) < 126).map((x) => x.ef));
    if (efNow && efThen) {
      const ch = pct(efNow, efThen);
      items.push({
        title: 'Aerobic efficiency', stat: signed(ch, '%'), unit: 'speed per heartbeat', tone: ch > 2 ? 'good' : ch < -3 ? 'warn' : 'info',
        body: `This compares how fast you run for each heartbeat, last 6 weeks against the 12 weeks before. You're covering ${r1(efNow)} m per minute per beat, versus ${r1(efThen)} before (${signed(ch, '%')}). ${ch > 2 ? 'Same heart rate, more speed. That is fitness, not luck, and it is the clearest sign the base work is landing.' : ch < -3 ? 'You are working harder for the same pace. Heat, fatigue, illness or too much intensity all do this. If it lines up with poor sleep or low HRV, it is fatigue.' : 'Flat. Not bad, but efficiency only climbs with lots of genuinely easy running. Most of your runs should feel conversational.'} Summer heat in Sydney drags this number down, so compare like with like.`,
        spark: ef.slice(0, 30).reverse().map((x) => x.ef),
      });
    }

    // Intensity distribution from HR
    const lthr = d.config.thresholdHr || 170;
    const recent = runs.filter((a) => a.hr && daysBetween(a.date, today) < 56);
    const easy = recent.filter((a) => a.hr < lthr * 0.85).length;
    const hard = recent.filter((a) => a.hr >= lthr * 0.92).length;
    if (recent.length >= 4) {
      const ep = Math.round((easy / recent.length) * 100);
      items.push({
        title: 'Easy really means easy', stat: `${ep}%`, unit: 'of runs easy', tone: ep >= 60 ? 'good' : 'warn',
        body: `Of your ${recent.length} runs in the last 8 weeks, ${easy} averaged under ${Math.round(lthr * 0.85)} bpm (easy, below 85% of your ${lthr} threshold) and ${hard} averaged above ${Math.round(lthr * 0.92)} bpm (hard). ${ep < 60 ? `That's too much in the middle. The runners who get faster do roughly 80% easy. Your easy runs should be slow enough to talk in full sentences, probably around ${pace(1000 / ((d.profile.coros?.thresholdPace || 304) * 1.3))} /km or slower for you.` : 'That is a healthy spread. Keep the easy days easy so the hard days can be hard.'}`,
      });
      if (ep < 60) actions.push(`Run your easy days under ${Math.round(lthr * 0.85)} bpm. Only ${ep}% of your recent runs were genuinely easy.`);
    }

    // Cadence
    const cads = runs.filter((a) => a.cad > 120 && a.cad < 220 && daysBetween(a.date, today) < 90).map((a) => a.cad);
    if (cads.length > 4) {
      const c = Math.round(avg(cads));
      items.push({
        title: 'Cadence', stat: c, unit: 'steps / min', tone: c >= 170 ? 'good' : 'info',
        body: `Your average cadence over the last 3 months is ${c} spm, ranging ${Math.min(...cads)} to ${Math.max(...cads)}. ${c < 165 ? 'On the low side. A few more steps a minute usually means shorter strides landing under you, which is easier on knees and calves. Try 5% higher on easy runs with a metronome.' : 'That is in a good range. No need to chase a number.'}`,
      });
    }

    // Half marathon
    if (race) {
      const coros = d.profile.coros?.predictions?.half;
      const rg = riegelHalf(acts, today);
      const goal = parseHms(race.goal);
      const best = [coros, rg?.t].filter(Boolean);
      items.push({
        title: `Sub-2 at ${race.name.replace('HOKA Runaway ', '')}`, stat: coros ? dur(coros) : rg ? dur(rg.t) : '-', unit: 'predicted', tone: best.some((x) => x <= goal) ? 'good' : 'warn',
        body: `Coros predicts ${coros ? dur(coros) : 'nothing yet'}${rg ? ` and your fastest recent run (${km(rg.from.dist)} km on ${fmtDate(rg.from.date)}) projects to ${dur(rg.t)}` : ''}. The goal is ${race.goal}, which is ${pace(21097.5 / goal)} /km for 21.1 km. ${best.every((x) => x <= goal) ? `On paper you're already ${best.length > 1 ? `between ${dur(goal - Math.max(...best))} and ${dur(goal - Math.min(...best))}` : dur(goal - best[0])} inside it. ${long16.length >= 3 ? 'And your long runs back it up. Sub-2 is yours to lose: stay healthy and don\'t go out too fast.' : 'Predictions assume regular long runs and steady weekly volume, and right now you have neither. The speed is there; the consistency isn\'t. Fix that and sub-2 is very likely.'}` : 'You are not there yet on current fitness. The gap closes with volume and one quality session a week, not with more racing.'} ${weeksOut} weeks is plenty.`,
      });
    }

    // Shoes
    const shoes = (d.profile.gear || []).filter((g) => g.type === 'shoe' && !g.retired).sort((a, b) => b.dist - a.dist);
    if (shoes.length) {
      const worn = shoes.filter((g) => g.dist > 600000);
      items.push({
        title: 'Shoes', stat: km(shoes[0].dist, 0), unit: `km on ${shoes[0].name}`, tone: worn.length ? 'warn' : 'info',
        body: `Your most-used pair is ${shoes[0].name} at ${km(shoes[0].dist, 0)} km. ${worn.length ? `${worn.map((g) => g.name).join(' and ')} ${worn.length > 1 ? 'are' : 'is'} past 600 km. Most foam goes flat somewhere between 600 and 800 km, and flat shoes are a common source of niggles in a build.` : `Nothing is past 600 km yet. ${shoes[0].name} has about ${km(Math.max(0, 700000 - shoes[0].dist), 0)} km left before it's worth checking.`} Rotating ${shoes.length} active pairs spreads the wear.`,
      });
    }
    sections.push({ id: 'running', title: 'Running', lede: `The ${race ? race.name.replace('HOKA Runaway ', '') : 'half marathon'} is the main event. Here is how the running is tracking.`, items });
  }

  // ================= Cycling =================
  if (rides.length) {
    const items = [];
    const v4 = sum(last(4).map((w) => sportWeek(w, 'ride'))) / 4 / 1000;
    const v8 = sum(last(8).slice(0, 4).map((w) => sportWeek(w, 'ride'))) / 4 / 1000;
    const hit = last(12).filter((w) => sportWeek(w, 'ride') / 1000 >= t.rideKmPerWeek).length;
    items.push({
      title: 'Ride volume against your 200 km target', stat: Math.round(v4), unit: 'km / week, last 4', tone: v4 >= t.rideKmPerWeek ? 'good' : v4 >= t.rideKmPerWeek * 0.7 ? 'info' : 'warn',
      body: `You're averaging ${Math.round(v4)} km a week on the bike over the last 4 weeks (${v4 >= v8 ? 'up' : 'down'} from ${Math.round(v8)}), and hit ${t.rideKmPerWeek} km in ${hit} of the last 12 weeks. ${v4 < t.rideKmPerWeek ? `Running is rightly taking priority until the halves, so ${t.rideKmPerWeek} km is ambitious right now. Either accept ${Math.round(v4 / 10) * 10} km as the off-season number, or set it as a target for after June. A target you miss every week stops meaning anything.` : 'Bang on target.'}`,
      bars: last(12).map((w) => ({ label: `Week of ${fmtDate(w.week)}`, short: fmtDate(w.week), v: sportWeek(w, 'ride') / 1000 })), barUnit: 'km', target: t.rideKmPerWeek,
    });

    const r90 = rides.filter((a) => daysBetween(a.date, today) < 90);
    const indoor = r90.filter((a) => a.indoor);
    const climb = sum(r90.map((a) => a.elev));
    items.push({
      title: 'Indoor, outdoor and climbing', stat: `${Math.round((indoor.length / (r90.length || 1)) * 100)}%`, unit: 'of rides indoors, 90 days', tone: 'info',
      body: `${indoor.length} of your ${r90.length} rides in the last 90 days were indoors, ${dur(sum(indoor.map((a) => a.time)), { short: true })} in total. Outdoors you climbed ${Math.round(climb).toLocaleString()} m in that time, about ${Math.round(climb / 13).toLocaleString()} m a week. Peaks Challenge is 4,000 m in a single day, so the climbing that matters is long, sustained efforts of 30 to 90 minutes, not total metres.`,
    });

    // Power
    const pw = rides.filter((a) => (a.np || a.watts) && a.time > 2400);
    const pNow = avg(pw.filter((a) => daysBetween(a.date, today) < 56).map((a) => a.np || a.watts));
    const pThen = avg(pw.filter((a) => daysBetween(a.date, today) >= 56 && daysBetween(a.date, today) < 168).map((a) => a.np || a.watts));
    const wkg = d.ftp && d.weight ? d.ftp / d.weight : null;
    if (d.ftp && d.weight) {
      const needNow = Math.round(t.ftpWattsPerKg * d.weight), need65 = Math.round(t.ftpWattsPerKg * (t.weightKg?.[0] || d.weight));
      items.push({
        title: 'The road to 3.5 W/kg', stat: wkg.toFixed(2), unit: 'W/kg now', tone: wkg >= t.ftpWattsPerKg ? 'good' : 'info',
        body: `At ${d.ftp} W and ${d.weight.toFixed(1)} kg you're at ${wkg.toFixed(2)} W/kg. To hit ${t.ftpWattsPerKg} you need ${needNow} W at today's weight (+${needNow - d.ftp} W). ${need65 <= d.ftp ? `At ${t.weightKg?.[0]} kg your current ${d.ftp} W is already enough (you'd only need ${need65} W). So the weight goal and the W/kg goal are the same goal.` : `At ${t.weightKg?.[0]} kg you'd need ${need65} W (+${need65 - d.ftp} W).`} The two routes meet in the middle too: ${Math.round(((d.ftp + 10) / t.ftpWattsPerKg) * 10) / 10} kg with 10 more watts also gets you there. ${pNow && pThen ? `Your average ride power on sessions over 40 minutes is ${Math.round(pNow)} W lately, versus ${Math.round(pThen)} W in the months before (${signed(pct(pNow, pThen), '%')}).` : ''} The FTP figure is from your config; retest it so this stays honest.`,
      });
      actions.push(`Book an FTP test in the next 2 weeks. The ${d.ftp} W in your config drives every W/kg number on this site.`);
    }

    // Peaks readiness
    const peaks = (d.config.races || []).find((r) => r.sport === 'ride');
    if (peaks) {
      const longest = rides.reduce((m, a) => (a.dist > (m?.dist || 0) ? a : m), null);
      const longest12 = rides.filter((a) => daysBetween(a.date, today) < 84).reduce((m, a) => (a.dist > (m?.dist || 0) ? a : m), null);
      const mostClimb = rides.reduce((m, a) => ((a.elev || 0) > (m?.elev || 0) ? a : m), null);
      const outdoor = rides.filter((a) => !a.indoor && a.dist > 50000 && daysBetween(a.date, today) < 120);
      const spd = outdoor.length ? sum(outdoor.map((a) => a.dist)) / sum(outdoor.map((a) => a.time)) : null;
      items.push({
        title: 'Peaks Challenge, honestly', stat: daysBetween(today, peaks.date), unit: 'days away', tone: 'info',
        body: `${longest.dist >= 225000 && (mostClimb.elev || 0) >= 3500 ? `You've done this before: ${km(longest.dist, 0)} km and ${Math.round(mostClimb.elev).toLocaleString()} m on ${fmtDate(longest.date, true)}, ${dur(longest.time, { short: true })} moving${longest.elapsed ? ` and ${dur(longest.elapsed, { short: true })} all up` : ''}. ${longest.elapsed && longest.elapsed > 36000 ? `Sub-10 means finding ${dur(longest.elapsed - 36000, { short: true })} on that day, mostly from stops and the climbs.` : 'That was already under 10 hours.'}` : `Your longest ride ever is ${km(longest.dist, 0)} km (${fmtDate(longest.date, true)}) and your biggest climbing day is ${Math.round(mostClimb.elev).toLocaleString()} m.`} In the last 12 weeks your longest ride was ${longest12 ? km(longest12.dist, 0) : 0} km. The last climb starts with 200 km in your legs, so long rides matter more than anything else. ${spd ? `At your recent outdoor average of ${(spd * 3.6).toFixed(1)} km/h on 50 km+ rides, flat-equivalent riding time is ${dur(235000 / spd, { short: true })}. Real climbing days run 15 to 25% slower, which puts you around ${dur((235000 / spd) * 1.2, { short: true })} moving before stops.` : ''} Sub-10 needs a moving average near 24 to 25 km/h with short stops. It is very doable with a summer of long rides in late 2027. Nothing about it needs to happen before the halves are done.`,
      });
    }
    sections.push({ id: 'cycling', title: 'Cycling', lede: 'The bike is in maintenance mode while running leads. Here is what it is maintaining.', items });
  }

  // ================= Recovery =================
  {
    const items = [];
    const slept = d.daily.filter((r) => r.sleep?.total && daysBetween(r.date, today) < 60);
    if (slept.length >= 5) {
      const tgt = (t.sleepHours || 7) * 60;
      const a = avg(slept.map((r) => r.sleep.total));
      const ok = slept.filter((r) => r.sleep.total >= tgt).length;
      items.push({
        title: 'Sleep is your weakest link', stat: hm(a), unit: 'average night', tone: a >= tgt ? 'good' : 'warn',
        body: `Across the ${slept.length} nights with sleep data in the last 2 months you averaged ${hm(a)}. Only ${ok} of ${slept.length} nights (${Math.round((ok / slept.length) * 100)}%) reached your ${t.sleepHours || 7} hour target. ${a < tgt ? `You're ${Math.round(tgt - a)} minutes short a night, which is ${hm((tgt - a) * 7)} a week. No training block undoes that. If you want one cheap performance gain, it's this.` : 'Good. Keep it there through the build.'}`,
        spark: slept.map((r) => r.sleep.total / 60),
      });
      if (a < tgt) actions.push(`Get to bed 30 minutes earlier on weeknights. You're averaging ${hm(a)} against a ${t.sleepHours || 7}h target.`);

      const beds = slept.filter((r) => r.sleep.bed).map((r) => minsOfDay(r.sleep.bed));
      if (beds.length >= 5) {
        const late = beds.filter((m) => m >= 24 * 60).length;
        items.push({
          title: 'Bedtime', stat: clock(avg(beds)), unit: 'average lights out', tone: avg(beds) > 23.5 * 60 ? 'warn' : 'info',
          body: `Your average bedtime is ${clock(avg(beds))}, and it varies by about ${Math.round(sd(beds))} minutes night to night. ${late} of ${beds.length} nights you went to sleep after midnight. You train early, so a late night directly cuts the sleep before your session. A consistent bedtime does more for HRV than almost anything else you can control.`,
        });
      }
    }

    const hrvRows = d.daily.filter((r) => r.hrv);
    if (hrvRows.length >= 7) {
      const h7 = avg(hrvRows.filter((r) => daysBetween(r.date, today) < 7).map((r) => r.hrv));
      const h28 = avg(hrvRows.filter((r) => daysBetween(r.date, today) < 28).map((r) => r.hrv));
      const rng = hrvRangeOn(d, today);
      const below = hrvRows.filter((r) => daysBetween(r.date, today) < 60 && rng && r.hrv < rng.lo).length;
      items.push({
        title: 'HRV trend', stat: h7 ? Math.round(h7) : '-', unit: 'ms, 7-day', tone: h7 && h28 && h7 >= h28 ? 'good' : 'info',
        body: `Your 7-day HRV is ${h7 ? Math.round(h7) : 'unknown'} ms against a 4-week average of ${h28 ? Math.round(h28) : 'unknown'} ms${rng ? `, inside a normal range of ${rng.lo} to ${rng.hi}` : ''}. In the last 60 days you dipped below your normal range on ${plural(below, 'night')}. ${h7 && h28 && h7 >= h28 ? 'Trending flat or up while training, which means you are absorbing the load.' : 'Trending down. Look at the last week: sleep, alcohol, heat and back-to-back hard days are the usual suspects.'}`,
        spark: hrvRows.slice(-30).map((r) => r.hrv),
      });

      // Sleep vs next morning HRV
      const pairs = d.daily.filter((r) => r.hrv && r.sleep?.total);
      const c = corr(pairs.map((r) => r.sleep.total), pairs.map((r) => r.hrv));
      if (c != null && pairs.length >= 8) {
        const longN = pairs.filter((r) => r.sleep.total >= 420), shortN = pairs.filter((r) => r.sleep.total < 390);
        items.push({
          title: 'Does sleep move your HRV?', stat: c.toFixed(2), unit: 'correlation', tone: 'info',
          body: `Across ${pairs.length} nights with both readings, ${longN.length && shortN.length ? `nights of 7 hours or more averaged ${Math.round(avg(longN.map((r) => r.hrv)))} ms HRV, and nights under 6.5 hours averaged ${Math.round(avg(shortN.map((r) => r.hrv)))} ms. ` : ''}The correlation is ${c.toFixed(2)}, ${Math.abs(c) < 0.2 ? 'which is weak. Your HRV is being driven more by training load, stress or alcohol than sleep length alone.' : c > 0 ? 'so longer sleep does line up with better recovery for you.' : 'which is unusual and probably noise at this sample size.'} This sharpens as more nights come in.`,
        });
      }
    }

    const rhr = restingHr(d);
    const rhrRows = d.daily.filter((r) => r.rhr);
    if (rhrRows.length >= 10) {
      const old = avg(rhrRows.filter((r) => daysBetween(r.date, today) >= 28 && daysBetween(r.date, today) < 90).map((r) => r.rhr));
      items.push({
        title: 'Resting heart rate', stat: rhr.avg7 ?? '-', unit: 'bpm, 7-day', tone: old && rhr.avg7 && rhr.avg7 <= old ? 'good' : 'info',
        body: `Your resting HR is ${rhr.avg7} bpm on a 7-day average${old ? `, compared with ${Math.round(old)} bpm one to three months ago` : ''}. ${old && rhr.avg7 > old + 2 ? `Creeping up. ${d.daily.slice(-3).some((r) => r.hrv && hrvRangeOn(d, r.date) && r.hrv < hrvRangeOn(d, r.date).lo) ? 'With HRV also low, that is a real fatigue signal. Ease off for a few days.' : 'Your HRV is still normal, so it is not a worry yet; Sydney summer heat alone raises resting HR. Watch it.'}` : 'Stable or dropping, which is what fitness looks like.'}`,
      });
    }
    sections.push({ id: 'recovery', title: 'Recovery and sleep', lede: 'Training is the stimulus. This is where it actually turns into fitness.', items });
  }

  // ================= Load =================
  {
    const items = [];
    const ratios = d.daily.filter((r) => r.ratio != null && daysBetween(r.date, today) < 90);
    if (ratios.length) {
      const spikes = ratios.filter((r) => r.ratio > 1.5);
      const sweet = ratios.filter((r) => r.ratio >= 0.8 && r.ratio <= 1.3).length;
      items.push({
        title: 'Load ratio over 90 days', stat: `${Math.round((sweet / ratios.length) * 100)}%`, unit: 'of days in the safe zone', tone: spikes.length > 3 ? 'warn' : 'good',
        body: `Your 7-day to 6-week load ratio sat in the 0.8 to 1.3 zone on ${sweet} of ${ratios.length} days. It spiked over 1.5 on ${plural(spikes.length, 'day')}${spikes.length ? `, most recently ${fmtDate(spikes[spikes.length - 1].date)}` : ''}. ${spikes.length > 3 ? 'Spikes usually come from a big weekend after a quiet week. Spreading the same volume more evenly gets you the fitness without the risk.' : 'You are building steadily, which is exactly how you stay uninjured.'}`,
        spark: ratios.map((r) => r.ratio),
      });
    }
    // Monotony
    const dailyLoad = Array.from({ length: 28 }, (_, i) => { const day = addDays(today, -27 + i); return sum(acts.filter((a) => a.date === day).map((a) => a.load || a.re || 0)); });
    const wk = dailyLoad.slice(-7);
    const mono = sd(wk) ? avg(wk) / sd(wk) : null;
    if (mono) {
      items.push({
        title: 'Training monotony', stat: mono.toFixed(1), unit: 'last 7 days', tone: mono > 2 ? 'warn' : 'good',
        body: `Monotony is your average daily load divided by how much it varies. Yours is ${mono.toFixed(1)}. ${mono > 2 ? 'Over 2 means your days are too samey, often moderate every day. That is the pattern that leads to staleness. Make easy days easier and hard days harder.' : 'Under 2 means you have real variation between hard and easy days. Good.'}`,
      });
    }
    // Run jumps
    const jumps = last(16).map((w, i, arr) => (i && sportWeek(arr[i - 1], 'run') > 5000 ? sportWeek(w, 'run') / sportWeek(arr[i - 1], 'run') : null)).filter((x) => x && x > 1.3).length;
    items.push({
      title: 'Run volume jumps', stat: jumps, unit: 'weeks up 30%+, last 16', tone: jumps > 2 ? 'warn' : 'good',
      body: `${plural(jumps, 'week')} in the last 16 had run volume jump more than 30% on the week before. ${jumps > 2 ? 'Runners get hurt on the jumps, not the totals. Your history shows a pattern of dropping off then coming back hard. Ramp 10% at a time instead.' : 'Good control. Running injuries mostly come from sudden jumps, and you have avoided them.'}`,
    });
    sections.push({ id: 'load', title: 'Load and injury risk', lede: 'How hard you train matters less than how suddenly you change it.', items });
  }

  // ================= Body =================
  {
    const items = [];
    const ws = d.daily.filter((r) => r.weight);
    if (ws.length >= 3) {
      const recent = ws.filter((r) => daysBetween(r.date, today) < 28);
      const older = ws.filter((r) => daysBetween(r.date, today) >= 28 && daysBetween(r.date, today) < 120);
      const now = avg(recent.map((r) => r.weight)) || ws[ws.length - 1].weight;
      const then = avg(older.map((r) => r.weight));
      const tgt = t.weightKg?.[0];
      // Trend from a straight-line fit through the last 120 days of weigh-ins, in kg per week
      const fit = ws.filter((r) => daysBetween(r.date, today) < 120);
      let ratePerWeek = null;
      if (fit.length >= 4) {
        const xs = fit.map((r) => -daysBetween(r.date, today)), ys = fit.map((r) => r.weight);
        const mx = avg(xs), my = avg(ys);
        const den = sum(xs.map((x) => (x - mx) ** 2));
        if (den) ratePerWeek = (sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / den) * 7;
      }
      items.push({
        title: `Weight and the ${tgt} kg target`, stat: now.toFixed(1), unit: 'kg, 4-week average', tone: 'info',
        body: `Your 4-week average is ${now.toFixed(1)} kg${then ? ` against ${then.toFixed(1)} kg in the 3 months before` : ''}. ${tgt ? `That's ${(now - tgt).toFixed(1)} kg above ${tgt}. ` : ''}${ratePerWeek != null && Math.abs(ratePerWeek) > 0.02 ? `Your trend over the last 4 months is ${signed(Math.round(ratePerWeek * 100) / 100, ' kg a week')}, so${ratePerWeek < 0 && tgt ? ` at that pace you'd reach ${tgt} kg in about ${Math.round((now - tgt) / -ratePerWeek)} weeks.` : ' you are drifting away from the target, not towards it.'}` : 'Your trend is essentially flat.'} A sustainable rate while training is 0.25 to 0.5 kg a week; faster than that and the sessions suffer. Losing ${tgt ? (now - tgt).toFixed(1) : 'it'} kg at 0.3 kg a week takes about ${tgt ? Math.round((now - tgt) / 0.3) : '-'} weeks${tgt && (now - tgt) / 0.3 <= daysBetween(today, '2027-05-02') / 7 ? ', which lands it before the Sydney Half if you start now' : ''}. Weigh in at the same time, ideally first thing, so the trend means something.`,
      });
    }
    const vo2 = [...d.daily].reverse().find((r) => r.vo2)?.vo2 || d.profile.coros?.vo2;
    if (vo2) items.push({
      title: 'VO2max', stat: vo2, unit: 'Coros estimate', tone: 'info',
      body: `Coros estimates your VO2max at ${vo2}, which sits above average on most published tables for adult men. VO2max is mostly set by genetics and moves slowly; what moves your race times is how much of it you can hold for 2 hours, which is what threshold work and long runs build.`,
    });
    sections.push({ id: 'body', title: 'Body', lede: 'Weight and engine.', items });
  }

  // ================= Records & year =================
  {
    const items = [];
    const year = today.slice(0, 4), prevYear = String(+year - 1);
    const by = (y, s) => acts.filter((a) => a.date.startsWith(y) && (!s || a.sport === s));
    const ytdCut = `${prevYear}${today.slice(4)}`;
    const ty = by(year), py = acts.filter((a) => a.date.startsWith(prevYear) && a.date <= ytdCut);
    const tot = (l, k = 'dist') => sum(l.map((a) => a[k]));
    items.push({
      title: `${year} so far`, stat: Math.round(tot(ty) / 1000).toLocaleString(), unit: 'km all sports', tone: 'good',
      body: `In ${year} you've logged ${ty.length} sessions: ${Math.round(tot(by(year, 'run')) / 1000).toLocaleString()} km running, ${Math.round(tot(by(year, 'ride')) / 1000).toLocaleString()} km riding, ${Math.round(tot(ty, 'time') / 3600)} hours and ${Math.round(tot(ty, 'elev')).toLocaleString()} m of climbing. That's ${(tot(ty, 'elev') / 8849).toFixed(1)} Everests. ${py.length ? `At the same point in ${prevYear} you had ${py.length} sessions and ${Math.round(tot(py) / 1000).toLocaleString()} km (${signed(pct(tot(ty), tot(py)), '%')}). Less total distance, but the mix changed completely: running went from ${Math.round(tot(py.filter((a) => a.sport === 'run')) / 1000)} km to ${Math.round(tot(by(year, 'run')) / 1000).toLocaleString()} km. You became a runner this year.` : ''}`,
    });
    const bigWeek = d.weeks.reduce((m, w) => (w.dist > (m?.dist || 0) ? w : m), null);
    const longRun = runs.reduce((m, a) => (a.dist > (m?.dist || 0) ? a : m), null);
    const fastHalf = runs.filter((a) => a.dist >= 21000).sort((a, b) => b.speed - a.speed)[0];
    items.push({
      title: 'All-time bests in your data', stat: km(bigWeek.dist, 0), unit: 'km biggest week', tone: 'info',
      body: `Biggest week: ${km(bigWeek.dist, 0)} km starting ${fmtDate(bigWeek.week, true)}. Longest run: ${km(longRun.dist)} km on ${fmtDate(longRun.date, true)}${fastHalf ? `. Fastest run of half marathon distance or more: ${pace(fastHalf.speed)} /km over ${km(fastHalf.dist)} km (${fastHalf.name})` : ''}. ${sum(acts.filter((a) => daysBetween(a.date, today) < 30).map((a) => a.prs || 0))} Strava PRs in the last 30 days.`,
    });
    sections.push({ id: 'records', title: 'The numbers', lede: 'Totals and bests, for the record.', items });
  }

  // ================= Headline =================
  const ready = readiness(d);
  const runAvg = sum(last(4).map((w) => sportWeek(w, 'run'))) / 4000;
  const sl = avg(d.daily.filter((r) => r.sleep?.total && daysBetween(r.date, today) < 60).map((r) => r.sleep.total));
  const pred = d.profile.coros?.predictions?.half;
  const goalRace = (d.config.races || []).find((r) => r.sport === 'run');
  const headline = [
    pred && goalRace && pred <= parseHms(goalRace.goal) && runAvg < (t.runKmPerWeek || 30)
      ? `You're fitter than your training volume says. Coros has you at a ${dur(pred)} half on only ${r1(runAvg)} km of running a week. The engine is good; what's below target is how much and how evenly you run, and how easy your easy runs are.`
      : `You're running ${r1(runAvg)} km a week against a ${t.runKmPerWeek} km target${pred ? `, and Coros currently predicts a ${dur(pred)} half` : ''}.`,
    sl && sl < (t.sleepHours || 7) * 60 ? `Sleep is the weak spot: ${hm(sl)} a night on average, short of your own target most nights.` : null,
    `The plan writes itself: more running that's genuinely easy, a long run most weekends, earlier nights, and keep the bike ticking over until June.`,
    ready.call === 'hard' ? 'Today you are recovered. Use it.' : ready.call === 'easy' ? 'Today, keep it easy.' : null,
  ].filter(Boolean).join(' ');

  return { headline, sections, actions: actions.slice(0, 5), generated: today };
}
