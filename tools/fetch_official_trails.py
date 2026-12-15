"""Download Norway's official (approved) snowmobile trails from Miljødirektoratet
(public ArcGIS REST service, licence NLOD 2.0) into trails/no.json for the app.
Each line: [name, opens DD.MM, closes DD.MM, speed_kmh, naturbase factsheet id, [lat,lon,lat,lon,...]]"""
import json, time, urllib.request, urllib.parse, datetime
URL = 'https://kart.miljodirektoratet.no/arcgis/rest/services/snoscooterloyper/MapServer/0/query'
F = ['navn', 'kommune', 'aapnesDato', 'stengesDato', 'fartsgrense', 'faktaark', 'loeypestatus']
def get(q):
    for i in range(4):
        try:
            with urllib.request.urlopen(URL + '?' + urllib.parse.urlencode(q), timeout=120) as r: return json.load(r)
        except Exception as e: print('retry', i, e); time.sleep(5 * (i + 1))
    raise SystemExit('download failed')
def day(v):
    v = str(v or '')  # service gives 'MM-DD'
    return v[3:5] + '.' + v[0:2] if len(v) == 5 and v[2] == '-' else v
out, off = [], 0
while True:
    js = get({'where': '1=1', 'outFields': ','.join(F), 'outSR': 4326, 'f': 'json', 'resultOffset': off,
              'resultRecordCount': 1000, 'maxAllowableOffset': 0.00015, 'orderByFields': 'OBJECTID'})
    feats = js.get('features', [])
    for f in feats:
        a = f.get('attributes') or {}
        for p in (f.get('geometry') or {}).get('paths', []):
            flat = [c for x, y in p for c in (round(y, 4), round(x, 4))]
            if len(flat) >= 4:
                fa = str(a.get('faktaark') or '')
                out.append([(a.get('navn') or '')[:60], day(a.get('aapnesDato')), day(a.get('stengesDato')),
                            a.get('fartsgrense') or 0, fa.split('?id=')[-1] if '?id=' in fa else '', flat])
    print('offset', off, len(feats))
    if not feats or not js.get('exceededTransferLimit'): break
    off += len(feats)
if len(out) < 100: raise SystemExit('too few lines: %d' % len(out))
doc = {'src': 'Miljødirektoratet – Snøscooterløyper', 'lic': 'NLOD 2.0', 'upd': datetime.date.today().isoformat(), 'l': out}
s = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
open('trails/no.json', 'w', encoding='utf-8').write(s)
print('lines', len(out), 'bytes', len(s))
