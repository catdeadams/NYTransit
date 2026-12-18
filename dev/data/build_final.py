import json, math, collections, datetime

D = json.load(open('transit_data.json'))
B = json.load(open('boroughs_small.json'))


def dist(a, b):
    dy = (a[0] - b[0]) * 111320
    dx = (a[1] - b[1]) * 111320 * math.cos(math.radians(40.73))
    return math.hypot(dx, dy)


# merge subway stations with same name within 400 m
XF = collections.defaultdict(set)
for x in json.load(open('gtfs_json/subway_supplemented/transfers.json')):
    XF[x['from_stop_id']].add(x['to_stop_id']); XF[x['to_stop_id']].add(x['from_stop_id'])
merged = []
for st in D['stations']:
    if st['bus']:
        m=dict(st); m['ids']=[st['id']]; m['c']=[[st['la'], st['lo']]]; merged.append(m)
        continue
    hit = None
    for m in merged:
        if not m['bus'] and m['n'] == st['n'] and dist((m['la'], m['lo']), (st['la'], st['lo'])) < 400 and any(st['id'] in XF[i] for i in m['ids']):
            hit = m
            break
    if hit:
        hit['s'].update(st['s']); hit['ids'].append(st['id']); hit['c'].append([st['la'], st['lo']])
    else:
        m=dict(st); m['ids']=[st['id']]; m['c']=[[st['la'], st['lo']]]; merged.append(m)
# drop route-dirs with no trips on any day
for st in merged:
    st['s'] = {k: v for k, v in st['s'].items() if v}
merged = [m for m in merged if m['s']]
for m in merged:
    m['n'] = m['n'].title() if m['bus'] else m['n']
    m.pop('id', None)

# ---------- airport plan (trip-linked) ----------
def stream(p):
    for line in open(p):
        line = line.strip().rstrip(',')
        if line.startswith('{'):
            yield json.loads(line)


def services(feed, d):
    cal = json.load(open(f'gtfs_json/{feed}/calendar.json'))
    cd = json.load(open(f'gtfs_json/{feed}/calendar_dates.json'))
    dt = datetime.date(int(d[:4]), int(d[4:6]), int(d[6:]))
    wd = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'][dt.weekday()]
    s = {c['service_id'] for c in cal if c['start_date'] <= d <= c['end_date'] and c[wd] == '1'}
    for c in cd:
        if c['date'] == d:
            (s.add if c['exception_type'] == '1' else s.discard)(c['service_id'])
    return s


def mm(t):
    h, m, s = map(int, t.split(':'))
    return h * 60 + m + (1 if s >= 30 else 0)


DAY = '20261222'
# Q70
sv = services('bus_busco', DAY)
names = {x['stop_id']: x['stop_name'] for x in json.load(open('gtfs_json/bus_busco/stops.json'))}
qtrips = {t['trip_id'] for t in json.load(open('gtfs_json/bus_busco/trips.json')) if t['route_id'] == 'Q70+' and t['service_id'] in sv}
seq = collections.defaultdict(dict)
for st in stream('gtfs_json/bus_busco/stop_times.json'):
    if st['trip_id'] in qtrips:
        seq[st['trip_id']][names[st['stop_id']]] = mm(st['departure_time'])
q70 = []
for t, d in seq.items():
    if 'LAGUARDIA/TERMINAL B' in d and 'ROOSEVELT AV/74 ST' in d:
        q70.append([d.get('LAGUARDIA/TERMINAL C'), d['LAGUARDIA/TERMINAL B'], d['ROOSEVELT AV/74 ST']])
q70.sort(key=lambda x: x[1])
q70 = [x for x in q70 if 14 * 60 <= x[1] <= 24 * 60 + 60]

# subway legs
sv = services('subway_supplemented', DAY)
trips = {t['trip_id']: t['route_id'] for t in json.load(open('gtfs_json/subway_supplemented/trips.json')) if t['service_id'] in sv and t['route_id'] in ('E', 'F', 'M', 'R', '7', '7X', 'FX')}
want = {'G14S', 'D15S', 'D14S', 'F12S', '710S', '725S', 'R16S', 'A27S'}
seq = collections.defaultdict(dict)
for st in stream('gtfs_json/subway_supplemented/stop_times.json'):
    if st['trip_id'] in trips and st['stop_id'] in want:
        seq[st['trip_id']][st['stop_id']] = mm(st['departure_time'] or st['arrival_time'])
legs = collections.defaultdict(list)
pairs = {'FM': ('G14S', 'D15S'), 'E': ('G14S', 'D14S'), '7': ('710S', '725S')}
for tid, d in seq.items():
    r = trips[tid]
    for key, (a, b) in pairs.items():
        if a in d and b in d and d[b] > d[a] and 14 * 60 <= d[a] <= 25 * 60:
            legs[key].append([d[a], d[b], r])
for k in legs:
    legs[k].sort()

# ---------- route patterns for the offline router ----------
WINDOWS = {'wd': ('20261222', 6*60, 21*60), 'wn': ('20261222', 22*60, 29*60), 'we': ('20261226', 8*60, 22*60)}
psv = {k: services('subway_supplemented', v[0]) for k, v in WINDOWS.items()}
stops_all = {x['stop_id']: x for x in json.load(open('gtfs_json/subway_supplemented/stops.json'))}
ptrips = {}
for t in json.load(open('gtfs_json/subway_supplemented/trips.json')):
    ks = [k for k in WINDOWS if t['service_id'] in psv[k]]
    if ks:
        ptrips[t['trip_id']] = (t['route_id'], ks)
pseq = collections.defaultdict(list)
for st in stream('gtfs_json/subway_supplemented/stop_times.json'):
    if st['trip_id'] in ptrips:
        pseq[st['trip_id']].append((int(st['stop_sequence']), st['stop_id'], mm(st['departure_time'] or st['arrival_time'])))
cnt = collections.defaultdict(collections.Counter)
example = {}
for tid, seq in pseq.items():
    seq.sort()
    r, ks = ptrips[tid]
    d = seq[0][1][-1]
    t0 = seq[0][2]
    sig = tuple(s[1][:-1] for s in seq)
    for k in ks:
        lo, hi = WINDOWS[k][1], WINDOWS[k][2]
        if lo <= t0 <= hi:
            cnt[(r, d, k)][sig] += 1
            example[(r, d, k, sig)] = [[s[1][:-1], s[2] - t0] for s in seq]
patterns = {}
for (r, d, k), c in cnt.items():
    sig, n = c.most_common(1)[0]
    patterns[f'{r}|{d}|{k}'] = example[(r, d, k, sig)]
print('patterns', len(patterns))
transfers = {}
for x in json.load(open('gtfs_json/subway_supplemented/transfers.json')):
    a, b = x['from_stop_id'], x['to_stop_id']
    if a != b:
        transfers.setdefault(a, {})[b] = max(3, round(int(x.get('min_transfer_time') or 180) / 60) + 1)
print('transfer stations', len(transfers))

out = {
    'dates': D['dates'], 'routes': D['routes'], 'shapes': D['shapes'], 'pool': D['pool'],
    'stations': merged, 'boroughs': B,
    'plan': {'day': DAY, 'q70': q70, 'legs': legs}, 'patterns': patterns, 'transfers': transfers,
    'built': '2026-12-17', 'feed': 'MTA GTFS static (subway with planned-work supplement, Q70/M-bus feeds), downloaded Dec 17, 2026',
}
s = json.dumps(out, separators=(',', ':'))
open('transit.json', 'w').write(s)
print(len(s), 'stations', len(merged), 'q70', len(q70), {k: len(v) for k, v in legs.items()})
print(q70[:5])
print(legs['FM'][:5])
