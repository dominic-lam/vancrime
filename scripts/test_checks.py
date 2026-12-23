"""python -m unittest discover -s scripts"""

import unittest

from checks import BadData, check
from vpd import NO_TIME, parse

FULL = set(range(2003, 2027))
HEAD = "TYPE,YEAR,MONTH,DAY,HOUR,MINUTE,HUNDRED_BLOCK,NEIGHBOURHOOD,X,Y\r\n"


class Checks(unittest.TestCase):
    def test_a_full_week_passes(self):
        check(FULL, 969_563, 969_000)

    def test_the_first_build_has_nothing_to_compare_with(self):
        check(FULL, 969_563, None)

    def test_a_missing_year_fails(self):
        with self.assertRaisesRegex(BadData, "2022"):
            check(FULL - {2022}, 969_563, 969_000)

    def test_a_fall_of_one_percent_passes_and_more_fails(self):
        check(FULL, 990_000, 1_000_000)
        with self.assertRaisesRegex(BadData, "down 1.0%"):
            check(FULL, 989_999, 1_000_000)

    def test_no_records_fails(self):
        with self.assertRaises(BadData):
            check(set(), 0, None)


class Parse(unittest.TestCase):
    def test_a_person_offence_has_no_time_rather_than_midnight(self):
        row = parse(HEAD + "Offence Against a Person,2024,5,1,0,0,"
                           "OFFSET TO PROTECT PRIVACY,Sunset,0.0,0.0\r\n")[0]
        self.assertEqual(row.minute, NO_TIME)

    def test_real_midnight_is_kept(self):
        row = parse(HEAD + "Mischief,2024,5,1,0,0,10XX MAIN ST,null,1,2\r\n")[0]
        self.assertEqual((row.minute, row.neighbourhood), (0, ""))

    def test_an_unreadable_row_fails(self):
        with self.assertRaisesRegex(ValueError, "line 2"):
            parse(HEAD + "Mischief,2024,13,1,0,0,10XX MAIN ST,Sunset,1,2\r\n")


if __name__ == "__main__":
    unittest.main()
