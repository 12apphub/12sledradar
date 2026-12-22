#!/usr/bin/env python3
"""Splits the world into country extracts from Geofabrik and groups them into build chunks.
Usage: regions.py index.json chunks      -> JSON list of chunk names (for the build matrix)
       regions.py index.json list CHUNK  -> Geofabrik pbf URLs in that chunk, one per line
Countries are used (not continents), so no single download is larger than the US file (~11 GB).
Big countries get a chunk of their own; the rest are spread over a fixed number of shared chunks."""
import json, sys

BIG = {'us', 'germany', 'france', 'russia', 'canada', 'brazil', 'japan', 'italy', 'poland', 'great-britain',
       'china', 'india', 'spain', 'netherlands', 'indonesia', 'australia', 'ukraine', 'austria', 'mexico'}
SHARED = 10


def countries(index):
    feats = index['features']
    out = {}
    for f in feats:
        p = f['properties']
        if not p.get('iso3166-1:alpha2') or not p.get('urls', {}).get('pbf'):
            continue
        if p['id'] in ('antarctica',):
            continue
        out[p['id']] = p['urls']['pbf']
    return dict(sorted(out.items()))


def chunks(index):
    c = countries(index)
    groups = {}
    shared = [k for k in c if k not in BIG]
    for k in c:
        if k in BIG:
            groups[k] = [c[k]]
    for i, k in enumerate(shared):
        groups.setdefault(f'mix{i % SHARED:02d}', []).append(c[k])
    return groups


if __name__ == '__main__':
    idx = json.load(open(sys.argv[1]))
    g = chunks(idx)
    if sys.argv[2] == 'chunks':
        print(json.dumps(sorted(g)))
    else:
        print('\n'.join(g.get(sys.argv[3], [])))
