import re, json, sys, time, urllib.request, urllib.parse
html=open('index.html',encoding='utf-8').read()
spots=re.findall(r"\{id:'([a-z0-9]+)',c:'[A-Z]+',n:'[^']*'.*?lat:([\d.]+),lon:([\d.]+)",html)
print(len(spots),'spots')
# 12 SledRadar: downloads forest tracks (OpenStreetMap, ODbL) around each spot into tracks/<id>.json
# Format: {w:[[type t|p|u, [lat0,lon0,dlat,dlon,...] in 1e-5 deg, name?, tracktype?]]}
EPS=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']
T={'track':'t','path':'p','unclassified':'u'}
out_dir='tracks/'
import os
only=sys.argv[1:]
os.makedirs(out_dir,exist_ok=True)
failed=[]
for sid,lat,lon in spots:
    if only and sid not in only: continue
    q=f'[out:json][timeout:60];(way["highway"~"track|path|unclassified"](around:6000,{lat},{lon}););out geom;'
    js=None
    for ep in EPS:
        try:
            req=urllib.request.Request(ep,data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'12SledRadar/1.0 (12apphub.com)'})
            js=json.load(urllib.request.urlopen(req,timeout=180)); break
        except Exception as e: print(' ',sid,ep,'fail',e)
    if js is None: print('FAILED',sid); failed.append(sid); continue
    ways=[]
    for w in js['elements']:
        g=w.get('geometry'); tg=w.get('tags',{})
        if not g: continue
        h=T.get(tg.get('highway'));
        if not h: continue
        # integer microdegrees*1e5, delta encoded
        pts=[(round(p['lat']*1e5),round(p['lon']*1e5)) for p in g]
        flat=[pts[0][0],pts[0][1]]
        for a,b in zip(pts,pts[1:]): flat+= [b[0]-a[0],b[1]-a[1]]
        rec=[h,flat]
        if tg.get('name') or tg.get('tracktype'): rec+= [tg.get('name',''),tg.get('tracktype','')]
        ways.append(rec)
    json.dump({'v':1,'d':time.strftime('%Y-%m-%d'),'w':ways},open(out_dir+sid+'.json','w'),separators=(',',':'),ensure_ascii=False)
    print(sid,len(ways))
    time.sleep(5)

print('failed:',failed)
