import re, json, sys, time, os, math, subprocess, urllib.request, urllib.parse
# 12 SledRadar: downloads OpenStreetMap ways (ODbL) around each spot into tracks/<id>.json
# A push run fetches only spots without a file yet (--missing); the monthly run refreshes all.
#  - forest tracks, paths and small roads within 6 km
#  - snowmobile trails (snowmobile=designated/yes/permissive, piste:type=snowmobile) within 20 km
# Format: {w:[[type t|p|u|s, [lat0,lon0,dlat,dlon,...] in 1e-5 deg, name?, tracktype?]]}
html = open('index.html', encoding='utf-8').read()
spots = [(m.group(1), m.group(2), m.group(3)) for m in
         re.finditer(r"\{id:'([a-z0-9_]+)',[^{}]*?lat:(-?[\d.]+),lon:(-?[\d.]+)", html)]
print(len(spots), 'spots')
EPS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter',
       'https://overpass.private.coffee/api/interpreter']
T = {'track': 't', 'path': 'p', 'unclassified': 'u'}
SLED = re.compile(r'^(designated|yes|permissive)$')
out_dir = 'tracks/'
os.makedirs(out_dir, exist_ok=True)
args = sys.argv[1:]
missing_only = '--missing' in args
only = [a for a in args if not a.startswith('--')]
failed = []
done = 0

def save_progress(msg):
    """in CI: commit and push what is downloaded so far, so a timeout does not lose the work"""
    if not os.environ.get('GITHUB_ACTIONS'): return
    subprocess.run(['git', 'add', 'tracks', 'trails'])
    if subprocess.run(['git', 'diff', '--cached', '--quiet']).returncode:
        subprocess.run(['git', 'commit', '-qm', msg])
        for _ in range(3):
            if subprocess.run(['git', 'pull', '-q', '--rebase']).returncode == 0 and subprocess.run(['git', 'push', '-q']).returncode == 0: break
            time.sleep(5)

def thin(g, m=12):
    """keep a point only when it is at least m metres from the last kept one (always keep the ends)"""
    out = [g[0]]
    for p in g[1:-1]:
        a = out[-1]
        dy = (p['lat'] - a['lat']) * 111320
        dx = (p['lon'] - a['lon']) * 111320 * math.cos(math.radians(p['lat']))
        if dx * dx + dy * dy >= m * m: out.append(p)
    if len(g) > 1: out.append(g[-1])
    return out

for sid, lat, lon in spots:
    if only and sid not in only: continue
    if missing_only and os.path.exists(out_dir + sid + '.json'): continue
    q = (f'[out:json][timeout:90];(way["highway"~"^(track|path|unclassified)$"](around:6000,{lat},{lon});'
         f'way["snowmobile"~"^(designated|yes|permissive)$"](around:15000,{lat},{lon});'
         f'way["piste:type"="snowmobile"](around:15000,{lat},{lon}););out geom;')
    js = None
    for ep in EPS:
        try:
            req = urllib.request.Request(ep, data=urllib.parse.urlencode({'data': q}).encode(),
                                         headers={'User-Agent': '12SledRadar/1.0 (12apphub.com)'})
            js = json.load(urllib.request.urlopen(req, timeout=100)); break
        except Exception as e: print(' ', sid, ep, 'fail', e)
    if js is None: print('FAILED', sid); failed.append(sid); continue
    ways = []
    for w in js['elements']:
        g = w.get('geometry'); tg = w.get('tags', {})
        if not g or len(g) < 2: continue
        h = 's' if (SLED.match(tg.get('snowmobile', '')) or tg.get('piste:type') == 'snowmobile') else T.get(tg.get('highway'))
        if not h: continue
        g = thin(g)
        pts = [(round(p['lat'] * 1e5), round(p['lon'] * 1e5)) for p in g]
        flat = [pts[0][0], pts[0][1]]
        for a, b in zip(pts, pts[1:]): flat += [b[0] - a[0], b[1] - a[1]]
        rec = [h, flat]
        if tg.get('name') or tg.get('tracktype'): rec += [tg.get('name', '')[:60], tg.get('tracktype', '')]
        ways.append(rec)
    json.dump({'v': 2, 'd': time.strftime('%Y-%m-%d'), 'w': ways}, open(out_dir + sid + '.json', 'w'),
              separators=(',', ':'), ensure_ascii=False)
    print(sid, len(ways), 'sled', sum(1 for w in ways if w[0] == 's'))
    done += 1
    if done % 20 == 0: save_progress('Tracks + snowmobile trails from OpenStreetMap (%d spots)' % done)
    time.sleep(2)

save_progress('Tracks + snowmobile trails from OpenStreetMap')
print('failed:', failed)
