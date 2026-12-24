import unittest
from blm import classify


class T(unittest.TestCase):
    def test_classes(self):
        a = classify({'ROUTE_PRMRY_NM': 'Swede Lake', 'PLAN_OHV_ROUTE_DSGNTN': 'Limited', 'OBSRVE_ROUTE_USE_CLASS': 'ATV',
                      'PLAN_SEASON_RSTRCT_CODE': 'YES', 'OBSRVE_SRFCE_TYPE': 'Natural Improved'}, 3)
        self.assertEqual((a['cls'], a['src'], a['season'], a['name']), ('atv', 'blm', 'seasonal', 'Swede Lake'))
        self.assertEqual(classify({'PLAN_OHV_ROUTE_DSGNTN': 'Open', 'OBSRVE_ROUTE_USE_CLASS': 'Single Track'}, 2)['cls'], 'moto')
        self.assertEqual(classify({'PLAN_OHV_ROUTE_DSGNTN': 'Open', 'OBSRVE_ROUTE_USE_CLASS': '4WD High Clearance/Specialized'}, 0)['cls'], 'all')
        self.assertEqual(classify({'PLAN_OHV_ROUTE_DSGNTN': 'Open'}, 0)['cls'], 'all')
        self.assertIsNone(classify({'PLAN_OHV_ROUTE_DSGNTN': 'Closed'}, 0))
        self.assertIsNone(classify({'PLAN_OHV_ROUTE_DSGNTN': 'Limited', 'OHV_ROUTE_DSGNTN_LIM': 'Administrative use only'}, 1))
        l = classify({'PLAN_OHV_ROUTE_DSGNTN': 'Limited', 'OHV_ROUTE_DSGNTN_LIM': 'Vehicles 50 inches or less'}, 3)
        self.assertEqual(l['limit'], 'Vehicles 50 inches or less')


if __name__ == '__main__':
    unittest.main()
