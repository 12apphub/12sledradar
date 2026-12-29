#!/usr/bin/env python3
"""Victoria (Australia) official unsealed roads and tracks -> official trail features.
Pages through Vicmap Transport TR_ROAD on the Victorian open data WFS (CC BY 4.0, Department of Transport and Planning)
and writes GeoJSON features for tippecanoe (layer "official") on stdout. Keeps unsealed public roads and tracks,
with the seasonal closure dates when the road has them. `--probe` prints the field values of the first pages instead."""
import collections, json, re, sys, time, urllib.parse, urllib.request
from datetime import date, datetime

WFS = 'https://opendata.maps.vic.gov.au/geoserver/wfs'
CANDIDATES = ('open-data-platform:tr_road', 'open-data-platform:tr_road_all')
PAGE = 5000
KEEP_TYPES = {'road', 'bridge', 'ford', 'tunnel'}  # 'trail' and 'foot_bridge' are walking tracks
# Vicmap CLASS_CODE 7 and 8 are 2WD and 4WD tracks, 6 is mostly seasonal forest roads, 9 is walking tracks.
# VEHICULAR_ACCESS 4 = no vehicles. ROAD_SEAL 1 = sealed, 2 and 3 = unsealed. ROAD_STATUS S = seasonally closed.
TRACK_CLASSES = {6, 7, 8}
FILTER = "vehicular_access<>'4' AND (road_seal<>'1' OR class_code IN (6,7,8))"


def get(params, tries=6):
    url = WFS + '?' + urllib.parse.urlencode(params)
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=180) as r:
                return r.read()
        except Exception as e:  # the server is slow at times: wait and retry
            print(f'{params.get("request")} {params.get("startIndex", "")}: {e}', file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    raise SystemExit('Victoria WFS failed')


def layer_name():
    caps = get({'service': 'WFS', 'version': '2.0.0', 'request': 'GetCapabilities'}).decode('utf-8', 'replace')
    names = re.findall(r'<(?:wfs:)?Name>([^<]+)</(?:wfs:)?Name>', caps)
    for c in CANDIDATES:
        if c in names:
            return c
    road = [n for n in names if re.search(r'(^|:)tr_road$', n)]
    if road:
        return road[0]
    raise SystemExit('TR_ROAD layer not found; road layers: ' + ', '.join(n for n in names if 'road' in n.lower())[:2000])


def page(layer, start, probe_mode=False):
    raw = get({'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': layer,
               'outputFormat': 'application/json', 'srsName': 'CRS:84', 'count': PAGE, 'startIndex': start,
               'sortBy': 'ufi', **({} if probe_mode else {'CQL_FILTER': FILTER})})
    return json.loads(raw)


def low(props):
    return {k.lower(): v for k, v in props.items()}


def to_date(v):
    if not v:
        return None
    s = str(v)[:10]
    try:
        return datetime.strptime(s, '%Y-%m-%d').date()
    except ValueError:
        return None


def season(t):
    """Open period as MM/DD-MM/DD (the app shows it as "Open: ..."), from the seasonal open and close dates."""
    o, c = to_date(t.get('seasonal_open_date')), to_date(t.get('seasonal_close_date'))
    if not o or not c:
        return 'seasonal' if (o or c) else None
    return f'{o:%m/%d}-{c:%m/%d}'


def classify(props):
    t = low(props)
    if str(t.get('feature_type_code') or '').lower() not in KEEP_TYPES:
        return None
    if str(t.get('road_status') or 'O').upper() not in ('O', 'S'):  # open or seasonal only
        return None
    if str(t.get('vehicular_access') or '') == '4':
        return None
    try:
        cls_code = int(t.get('class_code'))
    except (TypeError, ValueError):
        cls_code = -1
    unsealed = str(t.get('road_seal') or '') in ('2', '3')
    if cls_code not in TRACK_CLASSES and not unsealed:
        return None
    p = {'cls': 'all', 'legal': 'yes', 'src': 'vic', 'limit': 'Road-registered vehicles only'}
    s = season(t) or ('seasonal' if str(t.get('road_status') or '').upper() == 'S' else None)
    if s:
        p['season'] = s
    name = t.get('ezi_road_name_label') or t.get('ezi_road_name')
    if name and str(name).upper() != 'UNNAMED':
        p['name'] = str(name).title()[:60]
    p['surface'] = 'unsealed' if unsealed else 'track'
    w = t.get('width_m')
    if w:
        try:
            p['width'] = round(float(w), 1)
        except (TypeError, ValueError):
            pass
    return p


def fix_axes(g):
    """Victoria is at lon 140..150, lat -39..-34: swap if the server sent lat,lon."""
    def first(c):
        while isinstance(c[0], list):
            c = c[0]
        return c
    x, y = first(g['coordinates'])[:2]
    if -45 < x < -30 and 135 < y < 155:
        def sw(c):
            return [sw(i) for i in c] if isinstance(c[0], list) else [c[1], c[0]]
        g = {'type': g['type'], 'coordinates': sw(g['coordinates'])}
    return g


def probe(layer):
    counts = collections.defaultdict(collections.Counter)
    for start in range(0, PAGE * 20, PAGE):
        feats = page(layer, start, True).get('features') or []
        for f in feats:
            t = low(f.get('properties') or {})
            for k in ('feature_type_code', 'class_code', 'road_seal', 'vehicular_access', 'restrictions',
                      'physical_condition', 'road_status', 'construction_type'):
                counts[k][str(t.get(k))] += 1
            counts['has_season'][str(bool(t.get('seasonal_close_date')))] += 1
        if len(feats) < PAGE:
            break
    print('first keys:', sorted(t.keys()) if feats else None)
    for k, c in counts.items():
        print(k, dict(c.most_common(30)))


def main():
    layer = layer_name()
    print('layer', layer, file=sys.stderr)
    if '--probe' in sys.argv:
        return probe(layer)
    start, n, seasonal = 0, 0, 0
    while True:
        feats = page(layer, start).get('features') or []
        for f in feats:
            g = f.get('geometry') or {}
            if g.get('type') not in ('LineString', 'MultiLineString'):
                continue
            p = classify(f.get('properties') or {})
            if p:
                seasonal += 'season' in p
                sys.stdout.write(json.dumps({'type': 'Feature', 'properties': p, 'geometry': fix_axes(g)},
                                            separators=(',', ':')) + '\n')
                n += 1
        if len(feats) < PAGE:
            break
        start += PAGE
    print(f'Victoria: {n} unsealed roads and tracks, {seasonal} with seasonal closures', file=sys.stderr)
    if n == 0:
        raise SystemExit('no Victorian roads downloaded')


if __name__ == '__main__':
    main()
