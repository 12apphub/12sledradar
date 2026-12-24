import unittest
from mvum import classify


class T(unittest.TestCase):
    def test_vehicle_classes(self):
        self.assertEqual(classify({'MOTORCYCLE': 'open'})['cls'], 'moto')
        a = classify({'motorcycle': 'open', 'atv': 'open', 'seasonal': 'seasonal', 'atv_datesopen': '12/01-10/14', 'name': 'VILLARS CREEK'})
        self.assertEqual((a['cls'], a['season'], a['name'], a['moto']), ('atv', '12/01-10/14', 'VILLARS CREEK', 1))
        b = classify({'highclearancevehicle': 'open', 'atv': 'open', 'motorcycle': 'open', 'seasonal': 'yearlong'})
        self.assertEqual(b['cls'], 'all')
        self.assertNotIn('season', b)
        self.assertEqual(b['src'], 'usfs')
        self.assertIsNone(classify({'motorcycle': None, 'atv': 'N/A'}))


if __name__ == '__main__':
    unittest.main()
