import unittest
from on import classify


class OnTest(unittest.TestCase):
    def test_atv_trail(self):
        p = classify({'TRAIL_NAME': 'Trail of Two Lakes', 'TRAIL_ASSOCIATION': 'Eastern Ontario Trails Alliance',
                      'PERMITTED_USES': 'Hiking or Walking, Snowmobiling, All-Terrain Vehicles (ATV), Off-Road Motorcycle'})
        self.assertEqual(p['cls'], 'atv')
        self.assertEqual(p['src'], 'on')
        self.assertEqual(p['forest'], 'Eastern Ontario Trails Alliance')

    def test_motorcycle_only(self):
        self.assertEqual(classify({'PERMITTED_USES': 'Off-Road Motorcycle'})['cls'], 'moto')

    def test_no_motors_skipped(self):
        self.assertIsNone(classify({'PERMITTED_USES': 'Hiking or Walking, Cycling, Snowmobiling'}))


if __name__ == '__main__':
    unittest.main()
