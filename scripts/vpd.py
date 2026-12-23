"""Fetch the Vancouver Police (VPD) open-data files and parse them into rows.

The police publish one zip with every year, plus one zip per year. The all-years
file has been missing 2022, so any year absent between its first and last year is
fetched from that year's own file.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import re
import sys
import urllib.error
import urllib.request
import zipfile
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import NamedTuple

BASE_URL = "https://geodash.vpd.ca/opendata/crimedata_download"
HEADER = ["TYPE", "YEAR", "MONTH", "DAY", "HOUR", "MINUTE",
          "HUNDRED_BLOCK", "NEIGHBOURHOOD", "X", "Y"]

# The police blank out the place and time of offences against a person and write
# this in the street field instead. Hour and minute are then 0, which would read
# as midnight, so those rows are treated as having no time.
PRIVACY_BLOCK = "OFFSET TO PROTECT PRIVACY"
NO_TIME = 0xFFFF


class Row(NamedTuple):
    date: dt.date
    minute: int          # minutes after midnight, or NO_TIME
    type: str
    neighbourhood: str   # "" when the police give none
    block: str           # "" when the police give none


class Source(NamedTuple):
    file: str
    last_modified: str   # ISO date the police last changed the file, or ""
    years: list[int]
    rows: int


def file_url(year: int | None) -> str:
    part = "AllNeighbourhoods_" + (str(year) if year else "AllYears")
    return f"{BASE_URL}/{part}/crimedata_csv_{part}.zip"


def csv_from_zip(raw: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        names = [n for n in zf.namelist() if n.lower().endswith(".csv")]
        if len(names) != 1:
            raise ValueError(f"expected one .csv in the zip, found {names}")
        return zf.read(names[0]).decode("utf-8-sig")


def parse(csv_text: str) -> list[Row]:
    """Parse the CSV. Any row that can't be read is an error, never skipped."""
    reader = csv.reader(io.StringIO(csv_text))
    header = [h.strip().upper() for h in next(reader, [])]
    if header != HEADER:
        raise ValueError(f"unexpected CSV header: {header}")
    rows = []
    for line, r in enumerate(reader, start=2):
        try:
            block = r[6].strip()
            hour, minute = int(r[4]), int(r[5])
            if not (0 <= hour < 24 and 0 <= minute < 60):
                raise ValueError(f"time {hour}:{minute}")
            hood = r[7].strip()
            rows.append(Row(
                date=dt.date(int(r[1]), int(r[2]), int(r[3])),
                minute=NO_TIME if block == PRIVACY_BLOCK else hour * 60 + minute,
                type=r[0].strip(),
                neighbourhood="" if hood.lower() == "null" else hood,
                block=block,
            ))
        except (ValueError, IndexError) as e:
            raise ValueError(f"line {line} can't be read ({e}): {r}") from e
    return rows


def missing_years(years: set[int]) -> list[int]:
    return [y for y in range(min(years), max(years) + 1) if y not in years]


def download(year: int | None) -> tuple[list[Row], Source]:
    url = file_url(year)
    print(f"Downloading {url}", file=sys.stderr)
    req = urllib.request.Request(url, headers={"User-Agent": "vancrime-bot/2.0"})
    with urllib.request.urlopen(req, timeout=180) as resp:
        raw = resp.read()
        stamp = resp.headers.get("Last-Modified")
    rows = parse(csv_from_zip(raw))
    return rows, Source(
        file=url.rsplit("/", 1)[1],
        last_modified=parsedate_to_datetime(stamp).date().isoformat() if stamp else "",
        years=sorted({r.date.year for r in rows}),
        rows=len(rows),
    )


def download_all() -> tuple[list[Row], list[Source]]:
    rows, source = download(None)
    sources = [source]
    for year in missing_years(set(source.years)):
        print(f"{year} is missing from the all-years file; trying its own file",
              file=sys.stderr)
        try:
            extra, extra_source = download(year)
        except urllib.error.HTTPError as e:
            print(f"  no file for {year}: {e}", file=sys.stderr)
            continue  # checks.py fails the build for the gap
        if extra_source.years != [year]:
            raise ValueError(f"the {year} file holds years {extra_source.years}")
        rows += extra
        sources.append(extra_source)
    return rows, sources


def read_folder(folder: Path) -> tuple[list[Row], list[Source]]:
    """Read files already on disk. Same rule: later files only fill missing years."""
    paths = sorted(p for p in folder.iterdir()
                   if re.fullmatch(r"crimedata_csv_.*\.(csv|zip)", p.name))
    if not paths:
        raise FileNotFoundError(f"no crimedata_csv_*.csv or .zip in {folder}")
    paths.sort(key=lambda p: "AllYears" not in p.name)
    rows: list[Row] = []
    sources: list[Source] = []
    for p in paths:
        raw = p.read_bytes()
        found = parse(csv_from_zip(raw) if p.suffix == ".zip" else raw.decode("utf-8-sig"))
        have = {y for s in sources for y in s.years}
        found = [r for r in found if r.date.year not in have]
        if not found:
            continue
        rows += found
        changed = dt.datetime.fromtimestamp(p.stat().st_mtime, dt.timezone.utc)
        sources.append(Source(p.name, changed.date().isoformat(),
                              sorted({r.date.year for r in found}), len(found)))
    return rows, sources
