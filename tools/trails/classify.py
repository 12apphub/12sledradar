#!/usr/bin/env python3
"""Reads `osmium export -f geojsonseq` lines on stdin and writes trail features for tippecanoe on stdout.
Each trail gets: cls (moto | atv | all | closed), legal (yes | unknown | no), hw, name, surface, width, tracktype.
Same rules as the app: which machine fits (width / track grade) and whether motor vehicles are allowed."""
import json, re, sys

NO = re.compile(r'^(no|private|forestry|agricultural|delivery|military|discouraged)$')
YES = re.compile(r'^(yes|designated|permissive|official)$')
HW = re.compile(r'^(track|path|bridleway|footway|cycleway)$')


def width(t):
    try:
        w = float((t.get('width') or t.get('est_width') or '').replace(',', '.').split()[0])
        return w if w > 0 else None
    except (ValueError, IndexError):
        return None


def classify(t):
    hw = t.get('highway', '')
    if not HW.match(hw):
        return None
    open_tag = any(YES.match(t.get(k, '')) for k in ('motorcycle', 'atv', 'motor_vehicle', 'motorcar'))
    closed_tag = any(NO.match(t.get(k, '')) for k in ('motor_vehicle', 'vehicle', 'access', 'motorcycle'))
    if closed_tag and not open_tag:
        return 'closed', 'no'
    if hw in ('footway', 'cycleway'):
        return ('moto', 'yes') if open_tag else None
    w = width(t)
    if hw == 'track':
        if re.match(r'^grade[12]$', t.get('tracktype', '')) or (w is not None and w >= 2.5):
            cls = 'all'
        else:
            cls = 'moto' if (w is not None and w < 1.3) else 'atv'
    else:
        if w is not None and w >= 2.5:
            cls = 'all'
        elif (w is not None and w >= 1.3) or YES.match(t.get('atv', '')):
            cls = 'atv'
        else:
            cls = 'moto'
    return cls, ('yes' if open_tag or hw == 'track' else 'unknown')


def main():
    out = sys.stdout
    n = 0
    for line in sys.stdin:
        line = line.strip().lstrip('\x1e')
        if not line:
            continue
        f = json.loads(line)
        g = f.get('geometry') or {}
        if g.get('type') not in ('LineString', 'MultiLineString'):
            continue
        t = f.get('properties') or {}
        c = classify(t)
        if not c:
            continue
        p = {'cls': c[0], 'legal': c[1], 'hw': t.get('highway', '')}
        for k in ('name', 'surface', 'tracktype', 'smoothness'):
            if t.get(k):
                p[k] = t[k][:60]
        w = width(t)
        if w is not None:
            p['width'] = round(w, 1)
        out.write(json.dumps({'type': 'Feature', 'properties': p, 'geometry': g}, separators=(',', ':')) + '\n')
        n += 1
    print(f'{n} trails', file=sys.stderr)


if __name__ == '__main__':
    main()
