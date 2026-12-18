import json, math, collections, datetime, sys

DATES = ['20261222', '20261223', '20261224', '20261225', '20261226', '20261227']
WD = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def load(p):
    return json.load(open(p))


def stream(p):
    with open(p) as f:
        for line in f:
            line = line.strip().rstrip(',')
            if line.startswith('{'):
                yield json.loads(line)


def active_services(feed):
    cal = load(f'gtfs_json/{feed}/calendar.json')
    cd = load(f'gtfs_json/{feed}/calendar_dates.json')
    out = {}
    for d in DATES:
        dt = datetime.date(int(d[:4]), int(d[4:6]), int(d[6:]))
        s = set()
        for c in cal:
            if c['start_date'] <= d <= c['end_date'] and c[WD[dt.weekday()]] == '1':
                s.add(c['service_id'])
        for c in cd:
            if c['date'] == d:
                (s.add if c['exception_type'] == '1' else s.discard)(c['service_id'])
        out[d] = s
    return out


def tomin(t):
    h, m, s = t.split(':')
    return int(h) * 60 + int(m) + (1 if int(s) >= 30 else 0)


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1e-12
    dmax, idx = 0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        d = abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L
        if d > dmax:
            dmax, idx = d, i
    if dmax > eps:
        return rdp(pts[:idx + 1], eps)[:-1] + rdp(pts[idx:], eps)
    return [a, b]


def process(feed, route_filter, is_subway):
    svc = active_services(feed)
    routes = {r['route_id']: r for r in load(f'gtfs_json/{feed}/routes.json') if route_filter(r['route_id'])}
    trips = {}
    shape_count = collections.Counter()
    for t in load(f'gtfs_json/{feed}/trips.json'):
        if t['route_id'] not in routes:
            continue
        days = [d for d in DATES if t['service_id'] in svc[d]]
        if not days:
            continue
        trips[t['trip_id']] = (t['route_id'], t.get('direction_id', '0'), t.get('trip_headsign', ''), days)
        if '20261222' in days:
            shape_count[(t['route_id'], t.get('direction_id', '0'), t.get('shape_id', ''))] += 1
    print(feed, 'trips', len(trips), file=sys.stderr)
    stops = {s['stop_id']: s for s in load(f'gtfs_json/{feed}/stops.json')}
    # key -> day -> list of minutes ; headsign counter
    sched = collections.defaultdict(lambda: collections.defaultdict(list))
    heads = collections.defaultdict(collections.Counter)
    for st in stream(f'gtfs_json/{feed}/stop_times.json'):
        tr = trips.get(st['trip_id'])
        if not tr:
            continue
        rid, did, hs, days = tr
        sid = st['stop_id']
        if is_subway:
            sp = stops[sid]
            station = sp['parent_station'] or sid
            d = sid[-1] if sid[-1] in 'NS' else did
        else:
            station = sid
            d = did
        m = tomin(st['departure_time'] or st['arrival_time'])
        key = (station, rid, d)
        for day in days:
            sched[key][day].append(m)
        heads[key][hs] += 1
    # shapes
    want = {}
    for rid in routes:
        for did in ('0', '1') if not is_subway else ('0',):
            c = [(n, sh) for (r, dd, sh), n in shape_count.items() if r == rid and dd == did and sh]
            if not c:
                continue
            tot = sum(n for n, _ in c)
            c.sort(reverse=True)
            for n, sh in c[:4]:
                if n >= 0.12 * tot or sh == c[0][1]:
                    want[sh] = rid
    pts = collections.defaultdict(list)
    for s in stream(f'gtfs_json/{feed}/shapes.json'):
        if s['shape_id'] in want:
            pts[s['shape_id']].append((int(s['shape_pt_sequence']), float(s['shape_pt_lat']), float(s['shape_pt_lon'])))
    shapes = []
    for sh, rid in want.items():
        p = [(la, lo) for _, la, lo in sorted(pts[sh])]
        p = rdp(p, 0.00008)
        shapes.append({'r': rid, 'p': [[round(a, 5), round(b, 5)] for a, b in p]})
    return routes, stops, sched, heads, shapes


out = {'dates': DATES, 'routes': {}, 'stations': [], 'shapes': [], 'pool': []}
pool = {}


def pool_id(arr):
    arr = sorted(arr)
    enc = []
    prev = 0
    for v in arr:
        enc.append(v - prev)
        prev = v
    s = '.'.join(map(lambda x: format(x, 'x'), enc))
    if s not in pool:
        pool[s] = len(out['pool'])
        out['pool'].append(s)
    return pool[s]


def add(feed, filt, is_subway, keep_station=None):
    routes, stops, sched, heads, shapes = process(feed, filt, is_subway)
    for rid, r in routes.items():
        out['routes'][rid] = {'n': r['route_short_name'] or rid, 'c': '#' + (r.get('route_color') or '808183'),
                              't': '#' + (r.get('route_text_color') or 'FFFFFF'), 'l': r.get('route_long_name', ''),
                              'bus': not is_subway}
    out['shapes'].extend(shapes)
    bystation = collections.defaultdict(dict)
    for (station, rid, d), days in sched.items():
        hs = heads[(station, rid, d)].most_common(1)[0][0]
        bystation[station][f'{rid}|{d}|{hs}'] = {day: pool_id(v) for day, v in days.items()}
    for station, svc in bystation.items():
        s = stops[station]
        if keep_station and not keep_station(s):
            continue
        out['stations'].append({'id': station, 'n': s['stop_name'], 'la': round(float(s['stop_lat']), 5),
                                'lo': round(float(s['stop_lon']), 5), 'bus': not is_subway, 's': svc})


add('subway_supplemented', lambda r: True, True)
add('bus_busco', lambda r: r == 'Q70+', False)
add('bus_m', lambda r: r in ('M60+', 'M50', 'M42'), False)
json.dump(out, open('transit_data.json', 'w'), separators=(',', ':'))
print('stations', len(out['stations']), 'pool', len(out['pool']), 'shapes', len(out['shapes']), file=sys.stderr)
