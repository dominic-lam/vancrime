"""The checks that stop a bad week of data from replacing a good one."""

from __future__ import annotations

from vpd import missing_years

MAX_DROP = 0.01  # the total may shrink a little as files are reclassified


class BadData(Exception):
    pass


def check(years: set[int], total: int, previous_total: int | None) -> None:
    if not years or not total:
        raise BadData("no records at all")
    gaps = missing_years(years)
    if gaps:
        raise BadData(f"no records for {', '.join(map(str, gaps))}, though the data "
                      f"runs {min(years)}-{max(years)}")
    if previous_total and total < previous_total * (1 - MAX_DROP):
        drop = 1 - total / previous_total
        raise BadData(f"{total:,} records, down {drop:.1%} from {previous_total:,} last "
                      f"time (the limit is {MAX_DROP:.0%})")
