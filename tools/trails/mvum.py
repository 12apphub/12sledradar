#!/usr/bin/env python3
"""US Forest Service Motor Vehicle Use Map (MVUM) roads and trails -> official trail features.
Reads `ogr2ogr -f GeoJSONSeq` lines on stdin, writes features for tippecanoe (layer "official") on stdout.
MVUM is the legal designation: which vehicle types may use a route and on which dates. Public domain (USDA)."""
import json, sys

WIDE = ('passengervehicle', 'highclearancevehicle', 'truck', 'bus', 'motorhome', 'fourwd_gt50inches',
        'twowd_gt50inches', 'tracked_ohv_gt50inches', 'other_ohv_gt50inches')
NARROW = ('atv', 'other_ohv_lt50inches', 'otherwheeled_ohv', 'tracked_ohv_lt50inches')
DATES = {'passengervehicle': 'passengervehicle_datesopen', 'highclearancevehicle': 'highclearancevehicle_datesopen',
         'truck': 'truck_datesopen', 'bus': 'bus_datesopen', 'motorhome': 'motorhome_datesopen',
         'fourwd_gt50inches': 'fourwd_gt50_datesopen', 'twowd_gt50inches': 'twowd_gt50_datesopen',
         'tracked_ohv_gt50inches': 'tracked_ohv_gt50_datesopen', 'other_ohv_gt50inches': 'other_ohv_gt50_datesopen',
         'atv': 'atv_datesopen', 'other_ohv_lt50inches': 'other_ohv_lt50_datesopen',
         'otherwheeled_ohv': 'otherwheeled_ohv_datesopen', 'tracked_ohv_lt50inches': 'tracked_ohv_lt50_datesopen',
         'motorcycle': 'motorcycle_datesopen'}


def is_open(t, k):
    return str(t.get(k) or '').strip().lower() == 'open'


def classify(raw):
    t = {k.lower(): v for k, v in raw.items()}
    wide = [k for k in WIDE if is_open(t, k)]
    narrow = [k for k in NARROW if is_open(t, k)]
    if wide:
        cls, key = 'all', wide[0]
    elif narrow:
        cls, key = 'atv', narrow[0]
    elif is_open(t, 'motorcycle'):
        cls, key = 'moto', 'motorcycle'
    else:
        return None
    p = {'cls': cls, 'legal': 'yes', 'src': 'usfs'}
    # Narrowest machine sets the colour; the dates are those of the widest machine allowed.
    if is_open(t, 'motorcycle'):
        p['moto'] = 1
    if str(t.get('seasonal') or '').lower() == 'seasonal':
        d = t.get(DATES[key]) or t.get('motorcycle_datesopen')
        if d:
            p['season'] = str(d)[:40]
    for k, out in (('name', 'name'), ('forestname', 'forest'), ('id', 'ref')):
        if t.get(k):
            p[out] = str(t[k])[:60]
    return p


def main():
    n = 0
    for line in sys.stdin:
        line = line.strip().lstrip('\x1e')
        if not line:
            continue
        f = json.loads(line)
        g = f.get('geometry') or {}
        if g.get('type') not in ('LineString', 'MultiLineString'):
            continue
        p = classify(f.get('properties') or {})
        if not p:
            continue
        sys.stdout.write(json.dumps({'type': 'Feature', 'properties': p, 'geometry': g}, separators=(',', ':')) + '\n')
        n += 1
    print(f'{n} official routes', file=sys.stderr)


if __name__ == '__main__':
    main()
