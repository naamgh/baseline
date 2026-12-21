"""Import sleep, HRV and resting HR from the Coros connector's text replies.

The GitHub Action's Coros login can't read sleep, so a scheduled Claude task pulls
these through the official Coros connector each morning and runs this script.

Usage: python3 scripts/coros-mcp-import.py SLEEP.txt HRV.txt HEALTH.txt [more files...]
Each file is a saved reply from querySleepOverview, querySleepHrv or queryDailyHealthData.
Rows are upserted into data/sources/coros-sleep.json, which merge.mjs reads.
"""
import json, re, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'sources', 'coros-sleep.json')


def text_of(path):
    raw = open(path, encoding='utf-8').read().strip()
    try:
        v = json.loads(raw)
        return v if isinstance(v, str) else json.dumps(v)
    except json.JSONDecodeError:
        return raw


def mins(s):
    h = re.search(r'(\d+)\s*h', s); m = re.search(r'(\d+)\s*min', s)
    return (int(h.group(1)) if h else 0) * 60 + (int(m.group(1)) if m else 0)


def main(paths):
    rows = {r['date']: r for r in (json.load(open(OUT)) if os.path.exists(OUT) else [])}
    def row(d):
        d = d.replace('-', '')
        key = f'{d[:4]}-{d[4:6]}-{d[6:8]}'
        return rows.setdefault(key, {'date': key})

    for p in paths:
        t = text_of(p)
        if t.startswith('Sleep Overview'):
            for block in re.split(r'\n(?=\d{4}-\d{2}-\d{2}\n)', t):
                m = re.match(r'(\d{4}-\d{2}-\d{2})\n', block)
                tot = re.search(r'Daily Sleep: ([^\n(]+)', block)
                if not m or not tot:
                    continue
                total = mins(tot.group(1))
                if not total:
                    continue
                sl = {'total': total}
                sc = re.search(r'Sleep Score: (\d+)', block)
                if sc and int(sc.group(1)) > 0:
                    sl['score'] = int(sc.group(1))
                for k, lab in (('deep', 'Deep'), ('light', 'Light'), ('rem', 'REM')):
                    mm = re.search(lab + r' (?:Sleep )?Ratio: (\d+)%', block)
                    if mm:
                        sl[k] = round(total * int(mm.group(1)) / 100)
                mm = re.search(r'Awake Time: ([^\n]+)', block)
                if mm:
                    sl['awake'] = mins(mm.group(1))
                mm = re.search(r'Main Sleep Window: \S+ (\d\d:\d\d) - \S+ (\d\d:\d\d)', block)
                if mm:
                    sl['bed'], sl['wake'] = mm.group(1), mm.group(2)
                row(m.group(1))['sleep'] = sl
        elif t.startswith('Sleep HRV'):
            assess = t.split('Sleep HRV Time Series')[0]
            for m in re.finditer(r'(\d{4}-\d{2}-\d{2}):\n  HRV Avg: (\d+) ms[^\n]*(?:\n  Normal Range: (\d+) - (\d+) ms)?(?:\n  Baseline: (\d+) ms)?', assess):
                r = row(m.group(1)); r['hrv'] = int(m.group(2))
                if m.group(3):
                    r['hrvLow'], r['hrvHigh'] = int(m.group(3)), int(m.group(4))
                if m.group(5):
                    r['hrvBase'] = int(m.group(5))
        elif t.startswith('Daily Health Data'):
            for block in re.split(r'\n--- ', t)[1:]:
                d, body = block.split(' ---', 1)
                r = row(d)
                mm = re.search(r'Test RHR: (\d+)', body)
                if mm and int(mm.group(1)) >= 40:
                    r['rhr'] = int(mm.group(1))
                mm = re.search(r'Total: ([^|]+)\| Deep: ([^|]+)\| Light: ([^|]+)\| REM: ([^|]+)\| Awake: ([^\n]+)', body)
                if mm and 'sleep' not in r:
                    r['sleep'] = dict(zip(('total', 'deep', 'light', 'rem', 'awake'), (mins(x) for x in mm.groups())))
                for k, pat in (('steps', r'Steps: ([\d,]+)'), ('stress', r'Average Stress: (\d+)')):
                    mm = re.search(pat, body)
                    if mm:
                        r[k] = int(mm.group(1).replace(',', ''))
        elif t.startswith('Weight'):
            for m in re.finditer(r'(\d{4}-\d{2}-\d{2}): ([\d.]+)', t):
                row(m.group(1))['weight'] = float(m.group(2))
        else:
            print(f'skipped {p}: not a recognised Coros reply')

    out = sorted((r for r in rows.values() if len(r) > 1), key=lambda r: r['date'])
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print(f'coros-sleep.json: {len(out)} days, latest {out[-1]["date"] if out else "none"}')


if __name__ == '__main__':
    main(sys.argv[1:])
