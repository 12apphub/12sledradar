import unittest
from nz import classify


class NzTest(unittest.TestCase):
    def test_graded_4wd_track(self):
        p = classify({'Name': 'Old Man Range 4WD Road', 'OffRoadVehicle': 4, 'Status': 'Open', 'ManagedBy': 'Department of Conservation',
                      'ConditionsOfUse': 'Closed 1 June to 31 October'})
        self.assertEqual(p['cls'], 'all')
        self.assertEqual(p['src'], 'nz')
        self.assertEqual(p['limit'], '4WD grade: Hard · Closed 1 June to 31 October')
        self.assertEqual(p['forest'], 'Department of Conservation')

    def test_permitted_without_grade(self):
        self.assertNotIn('limit', classify({'OffRoadVehicle': 98}))

    def test_not_allowed_or_unknown_skipped(self):
        self.assertIsNone(classify({'OffRoadVehicle': 0}))
        self.assertIsNone(classify({'OffRoadVehicle': 99}))
        self.assertIsNone(classify({'OffRoadVehicle': None}))

    def test_closed_or_proposed_skipped(self):
        self.assertIsNone(classify({'OffRoadVehicle': 2, 'Status': 'TempClosed'}))
        self.assertIsNone(classify({'OffRoadVehicle': 2, 'Status': 'Proposed'}))


if __name__ == '__main__':
    unittest.main()
