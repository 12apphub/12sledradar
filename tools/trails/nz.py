#!/usr/bin/env python3
"""New Zealand tracks open to off-road vehicles -> official trail features.
Pages through the National Tracks Dataset of Herenga ā Nuku, the Outdoor Access Commission (CC BY 4.0; merged from
DOC and council data) and keeps tracks whose OffRoadVehicle access is allowed. Writes GeoJSON features for tippecanoe
(layer "official") on stdout."""
import json, sys, time, urllib.parse, urllib.request

LAYER = 'https://services2.arcgis.com/b5ADKIcWivL5vNaV/arcgis/rest/services/National_Tracks_Dataset_Pilot/FeatureServer/0'
FIELDS = 'OBJECTID,Name,OffRoadVehicle,Status,ConditionsOfUse,ManagedBy'
WHERE = "OffRoadVehicle IN (1,2,3,4,5,98)"
GRADE = {1: 'Easy', 2: 'Intermediate', 3: 'Medium', 4: 'Hard', 5: 'Extreme'}
SKIP_STATUS = {'decommisioned', 'decommissioned', 'proposed', 'tempclosed'}


def classify(a):
    t = {k.lower(): v for k, v in a.items()}
    try:
        orv = int(t.get('offroadvehicle'))
    except (TypeError, ValueError):
        return None
    if orv not in GRADE and orv != 98:
        return None
    if str(t.get('status') or '').lower() in SKIP_STATUS:
        return None
    p = {'cls': 'all', 'legal': 'yes', 'src': 'nz'}
    lim = []
    if orv in GRADE:
        lim.append(f'4WD grade: {GRADE[orv]}')
    if t.get('conditionsofuse'):
        lim.append(str(t['conditionsofuse']).strip())
    if lim:
        p['limit'] = ' · '.join(lim)[:100]
    if t.get('name'):
        p['name'] = str(t['name'])[:60]
    if t.get('managedby'):
        p['forest'] = str(t['managedby'])[:60]
    return p


def fetch(after):
    q = urllib.parse.urlencode({'where': f'{WHERE} AND OBJECTID>{after}', 'outFields': FIELDS, 'orderByFields': 'OBJECTID',
                                'resultRecordCount': 2000, 'outSR': 4326, 'f': 'geojson'})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(f'{LAYER}/query?{q}', timeout=120) as r:
                return json.load(r)
        except Exception as e:  # the service is slow at times: wait and retry
            print(f'after {after}: {e}', file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    raise SystemExit('NZ tracks service failed')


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
    print(f'New Zealand: {n} tracks open to off-road vehicles', file=sys.stderr)
    if n == 0:
        raise SystemExit('no NZ tracks downloaded')


if __name__ == '__main__':
    main()
