import unittest
from classify import classify


class T(unittest.TestCase):
    def test_rules(self):
        self.assertEqual(classify({'highway': 'track', 'tracktype': 'grade1'}), ('all', 'yes'))
        self.assertEqual(classify({'highway': 'track', 'tracktype': 'grade4'}), ('atv', 'yes'))
        self.assertEqual(classify({'highway': 'track', 'width': '1'}), ('moto', 'yes'))
        self.assertEqual(classify({'highway': 'path'}), ('moto', 'unknown'))
        self.assertEqual(classify({'highway': 'path', 'motorcycle': 'yes'}), ('moto', 'yes'))
        self.assertEqual(classify({'highway': 'path', 'width': '1.8', 'atv': 'designated'}), ('atv', 'yes'))
        self.assertEqual(classify({'highway': 'track', 'motor_vehicle': 'no'}), ('closed', 'no'))
        self.assertEqual(classify({'highway': 'track', 'width': '3 m'}), ('all', 'yes'))
        self.assertIsNone(classify({'highway': 'footway'}))
        self.assertIsNone(classify({'highway': 'residential'}))


if __name__ == '__main__':
    unittest.main()
