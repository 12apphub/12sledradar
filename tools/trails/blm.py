#!/usr/bin/env python3
"""Bureau of Land Management (BLM) routes managed for public motorized use -> official trail features.
Pages through the national GTLF public service (layers 0-3: roads and trails open or limited to OHVs) and writes
GeoJSON features for tippecanoe (layer "official") on stdout. Public domain (US Department of the Interior)."""
import json, sys, time, urllib.parse, urllib.request

BASE = 'https://gis.blm.gov/arcgis/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer'
LAYERS = (0, 1, 2, 3)  # roads open, roads limited, trails open, trails limited
FIELDS = 'OBJECTID,ROUTE_PRMRY_NM,ADMIN_ST,PLAN_OHV_ROUTE_DSGNTN,OHV_ROUTE_DSGNTN_LIM,OHV_DSGNTN_LIM_EXPLAIN,OBSRVE_ROUTE_USE_CLASS,OBSRVE_SRFCE_TYPE,PLAN_SEASON_RSTRCT_CODE'


def classify(a, layer):
    t = {k.upper(): v for k, v in a.items()}
    dsg = str(t.get('PLAN_OHV_ROUTE_DSGNTN') or '').lower()
    if dsg.startswith('closed'):
        return None
    use = str(t.get('OBSRVE_ROUTE_USE_CLASS') or '').lower()
    if 'single' in use or 'motorcycle' in use:
        cls = 'moto'
    elif 'atv' in use or 'utv' in use or '50' in use:
        cls = 'atv'
    elif any(w in use for w in ('4wd', '2wd', 'high clearance', 'passenger', 'low')):
        cls = 'all'
    else:
        cls = 'all' if layer in (0, 1) else 'atv'
    p = {'cls': cls, 'legal': 'yes', 'src': 'blm'}
    if str(t.get('PLAN_SEASON_RSTRCT_CODE') or '').upper() == 'YES':
        p['season'] = 'seasonal'
    lim = t.get('OHV_ROUTE_DSGNTN_LIM') or t.get('OHV_DSGNTN_LIM_EXPLAIN')
    # Routes limited to administrative or permitted users are not open to the public: leave them out.
    if lim and any(w in str(lim).lower() for w in ('admin', 'authoriz', 'permit', 'private')):
        return None
    if dsg.startswith('limited') and lim:
        p['limit'] = str(lim)[:80]
    if t.get('ROUTE_PRMRY_NM'):
        p['name'] = str(t['ROUTE_PRMRY_NM'])[:60]
    if t.get('OBSRVE_SRFCE_TYPE'):
        p['surface'] = str(t['OBSRVE_SRFCE_TYPE'])[:30]
    return p


def fetch(layer, after):
    q = urllib.parse.urlencode({'where': f'OBJECTID>{after}', 'outFields': FIELDS, 'orderByFields': 'OBJECTID',
                                'resultRecordCount': 2000, 'outSR': 4326, 'f': 'geojson'})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(f'{BASE}/{layer}/query?{q}', timeout=120) as r:
                return json.load(r)
        except Exception as e:  # the service is slow at times: wait and retry
            print(f'layer {layer} after {after}: {e}', file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    raise SystemExit(f'BLM layer {layer} failed')


def main():
    total = 0
    for layer in LAYERS:
        after, n = 0, 0
        while True:
            fc = fetch(layer, after)
            feats = fc.get('features') or []
            if not feats:
                break
            for f in feats:
                props = f.get('properties') or {}
                after = max(after, int(props.get('OBJECTID') or 0))
                g = f.get('geometry') or {}
                if g.get('type') not in ('LineString', 'MultiLineString'):
                    continue
                p = classify(props, layer)
                if p:
                    sys.stdout.write(json.dumps({'type': 'Feature', 'properties': p, 'geometry': g}, separators=(',', ':')) + '\n')
                    n += 1
        print(f'BLM layer {layer}: {n} routes', file=sys.stderr)
        total += n
    if total == 0:
        raise SystemExit('no BLM routes downloaded')


if __name__ == '__main__':
    main()
