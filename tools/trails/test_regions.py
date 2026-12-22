import unittest
from regions import chunks


def f(id, a2=None, url=True, parent=None):
    p = {'id': id, 'urls': {'pbf': f'https://download.geofabrik.de/{id}-latest.osm.pbf'} if url else {}}
    if a2: p['iso3166-1:alpha2'] = a2
    if parent: p['parent'] = parent
    return {'properties': p}


class T(unittest.TestCase):
    def test_chunks(self):
        idx = {'features': [f('europe'), f('germany', ['DE'], parent='europe'), f('bayern', parent='germany'),
                            f('bulgaria', ['BG'], parent='europe'), f('alps', parent='europe'), f('us', ['US']),
                            f('us/texas', parent='us'), f('antarctica', ['AQ'])]}
        g = chunks(idx)
        self.assertEqual(g['germany'], ['https://download.geofabrik.de/germany-latest.osm.pbf'])
        self.assertIn('us', g)
        flat = [u for v in g.values() for u in v]
        self.assertEqual(len(flat), 3)  # germany, bulgaria, us: no continents, groupings or sub-regions
        self.assertFalse(any('antarctica' in u or 'alps' in u or 'bayern' in u for u in flat))


if __name__ == '__main__':
    unittest.main()
