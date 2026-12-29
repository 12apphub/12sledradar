#!/usr/bin/env python3
"""Ontario (Canada) trails that allow ATVs or off-road motorcycles -> official trail features.
Reads the Ontario Trail Network segments from Land Information Ontario (Open Government Licence - Ontario) and keeps
segments whose permitted uses include ATVs or off-road motorcycles. Writes GeoJSON features for tippecanoe
(layer "official") on stdout."""
import json, sys, time, urllib.parse, urllib.request

LAYER = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open04/MapServer/19'
FIELDS = 'OBJECTID,TRAIL_NAME,TRAIL_ASSOCIATION,PERMITTED_USES'
WHERE = "UPPER(PERMITTED_USES) LIKE '%ALL-TERRAIN%' OR UPPER(PERMITTED_USES) LIKE '%(ATV)%' OR UPPER(PERMITTED_USES) LIKE '%OFF-ROAD MOTORCYCLE%'"


def classify(a):
    t = {k.upper(): v for k, v in a.items()}
    uses = str(t.get('PERMITTED_USES') or '').lower()
    atv = 'all-terrain' in uses or '(atv)' in uses
    moto = 'off-road motorcycle' in uses
    if not atv and not moto:
        return None
    # Ontario club trails usually need a trail permit from the club that runs them.
    p = {'cls': 'atv' if atv else 'moto', 'legal': 'yes', 'src': 'on', 'limit': 'Club trail: a trail permit may be required'}
    if t.get('TRAIL_NAME'):
        p['name'] = str(t['TRAIL_NAME'])[:60]
    if t.get('TRAIL_ASSOCIATION'):
        p['forest'] = str(t['TRAIL_ASSOCIATION'])[:60]
    return p


def fetch(after):
    q = urllib.parse.urlencode({'where': f'({WHERE}) AND OBJECTID>{after}', 'outFields': FIELDS, 'orderByFields': 'OBJECTID',
                                'resultRecordCount': 500, 'outSR': 4326, 'f': 'geojson'})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(f'{LAYER}/query?{q}', timeout=180) as r:
                return json.load(r)
        except Exception as e:  # the service is slow at times: wait and retry
            print(f'after {after}: {e}', file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    raise SystemExit('Ontario trail service failed')


def main():
    after, n = 0, 0
    while True:
        feats = fetch(after).get('features') or []
        if not feats:
            break
        for f in feats:
            props = f.get('properties') or {}
            after = max(after, int(props.get('OBJECTID') or 0))
            g = f.get('geometry') or {}
            if g.get('type') not in ('LineString', 'MultiLineString'):
                continue
            p = classify(props)
            if p:
                sys.stdout.write(json.dumps({'type': 'Feature', 'properties': p, 'geometry': g}, separators=(',', ':')) + '\n')
                n += 1
    print(f'Ontario: {n} trail segments open to ATVs or off-road motorcycles', file=sys.stderr)
    if n == 0:
        raise SystemExit('no Ontario trails downloaded')


if __name__ == '__main__':
    main()
