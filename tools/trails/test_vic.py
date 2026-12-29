import unittest
from vic import classify, fix_axes


class VicTest(unittest.TestCase):
    def test_unsealed_road_with_season(self):
        p = classify({'FEATURE_TYPE_CODE': 'road', 'CLASS_CODE': 5, 'ROAD_SEAL': '2', 'EZI_ROAD_NAME_LABEL': 'BLUE RAG TRACK',
                      'SEASONAL_OPEN_DATE': '2026-11-03Z', 'SEASONAL_CLOSE_DATE': '2026-06-08Z'})
        self.assertEqual(p['cls'], 'all')
        self.assertEqual(p['src'], 'vic')
        self.assertEqual(p['season'], '11/03-06/08')
        self.assertEqual(p['name'], 'Blue Rag Track')

    def test_sealed_road_skipped(self):
        self.assertIsNone(classify({'feature_type_code': 'road', 'class_code': 2, 'road_seal': '1'}))

    def test_foot_track_skipped(self):
        self.assertIsNone(classify({'feature_type_code': 'foot_track', 'class_code': 9, 'road_seal': '2'}))

    def test_no_vehicle_access_skipped(self):
        self.assertIsNone(classify({'feature_type_code': 'road', 'road_seal': '2', 'vehicular_access': '4'}))

    def test_seasonal_4wd_track(self):
        p = classify({'feature_type_code': 'ford', 'class_code': 8, 'road_seal': '2', 'road_status': 'S',
                      'vehicular_access': '3', 'seasonal_open_date': '2021-10-28Z', 'seasonal_close_date': '2021-06-17Z'})
        self.assertEqual(p['season'], '10/28-06/17')
        self.assertEqual(p['surface'], 'unsealed')

    def test_seasonal_status_without_dates(self):
        p = classify({'feature_type_code': 'road', 'class_code': 8, 'road_seal': '2', 'road_status': 'S'})
        self.assertEqual(p['season'], 'seasonal')

    def test_walking_trail_skipped(self):
        self.assertIsNone(classify({'feature_type_code': 'trail', 'class_code': 9, 'road_seal': '2', 'vehicular_access': '4'}))

    def test_axes_swapped(self):
        g = fix_axes({'type': 'LineString', 'coordinates': [[-37.5, 146.2], [-37.6, 146.3]]})
        self.assertEqual(g['coordinates'][0], [146.2, -37.5])


if __name__ == '__main__':
    unittest.main()
