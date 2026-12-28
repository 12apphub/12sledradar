"""Download official US snowmobile trail lines from public state ArcGIS services into trails/<id>.json.
Format (same idea as trails/no.json): {src, lic, upd, l:[[name, status, kind, 0, '', [lat,lon,lat,lon,...]]]}
 - mi: Michigan DNR, DNR Trails Open Data, layer "DNR Snowmobile Trails" ("For public use")
 - wa: Washington State Parks, Winter Recreation Program, motorized (groomed) trails"""
import json, time, datetime, urllib.request, urllib.parse, sys
SRC = {
 'mi': dict(url='https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/15/query',
            name=('SnowmobileName', 'TrailNamePrimary'), status='OpenClosedStatusSnowmobile', kind='TrailGroomType',
            src='Michigan DNR – Snowmobile Trails', lic='Michigan DNR open data'),
 'wa': dict(url='https://services5.arcgis.com/4LKAHwqnBooVDUlX/arcgis/rest/services/PARKS__Winter_Rec_Motorized_Trails/FeatureServer/0/query',
            name=('CommonName', 'ProperName', 'Name'), status=None, kind='Type_of_Tr', area='AreaCode',
            src='Washington State Parks – Winter Recreation', lic='WSPRC open data'),
}
def get(url, q):
    for i in range(4):
        try:
            req = urllib.request.Request(url + '?' + urllib.parse.urlencode(q), headers={'User-Agent': '12SledRadar/1.0 (12apphub.com)'})
            with urllib.request.urlopen(req, timeout=180) as r: return json.load(r)
        except Exception as e: print('retry', i, e); time.sleep(5 * (i + 1))
    raise RuntimeError('download failed')
def clean(v):
    v = str(v or '').strip()
    return '' if v in ('-1', 'None') else v
for sid in (sys.argv[1:] or SRC):
    c = SRC[sid]; out = []; off = 0
    try:
        while True:
            js = get(c['url'], {'where': '1=1', 'outFields': '*', 'outSR': 4326, 'f': 'json', 'resultOffset': off,
                                'resultRecordCount': 1000, 'maxAllowableOffset': 0.0002, 'orderByFields': 'OBJECTID'})
            feats = js.get('features', [])
            for f in feats:
                a = f.get('attributes') or {}
                nm = next((clean(a.get(k)) for k in c['name'] if clean(a.get(k))), '')
                if c.get('area') and clean(a.get(c['area'])): nm = (clean(a.get(c['area'])) + ' · ' + nm).strip(' ·')
                st = clean(a.get(c['status'])) if c['status'] else ''
                kd = clean(a.get(c['kind']))
                for p in (f.get('geometry') or {}).get('paths', []):
                    flat = [v for x, y in p for v in (round(y, 4), round(x, 4))]
                    if len(flat) >= 4: out.append([nm[:60], st[:20], kd[:40], 0, '', flat])
            print(sid, 'offset', off, len(feats))
            if not feats or not js.get('exceededTransferLimit'): break
            off += len(feats)
    except Exception as e:
        print(sid, 'FAILED', e); continue
    if len(out) < 50: print(sid, 'too few lines', len(out)); continue
    doc = {'src': c['src'], 'lic': c['lic'], 'upd': datetime.date.today().isoformat(), 'l': out}
    s = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    open('trails/' + sid + '.json', 'w', encoding='utf-8').write(s)
    print(sid, 'lines', len(out), 'bytes', len(s))
