#!/usr/bin/env python3
"""Turn the Vancouver Police CSV into the two things the page loads.

  data/crime_cube.json   counts by month x type x neighbourhood. Small, committed,
                         drawn first.
  data/records/          every record, as one gzipped typed array per field. Built
                         by the weekly job, never committed.

  python scripts/build_data.py --download            what the weekly job runs
  python scripts/build_data.py --from-dir FOLDER     files already on disk

Python 3.9+, standard library only.
"""

from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import sys
from array import array
from collections import Counter, defaultdict
from pathlib import Path

from checks import BadData, check
from vpd import NO_TIME, Row, Source, download_all, read_folder

DATA = Path(__file__).resolve().parent.parent / "data"
NO_NEIGHBOURHOOD = 0xFF


def build_cube(rows: list[Row], sources: list[Source], generated: str) -> dict:
    types = sorted({r.type for r in rows})
    hoods = sorted({r.neighbourhood for r in rows if r.neighbourhood})
    type_index = {t: i for i, t in enumerate(types)}
    hood_index = {h: i for i, h in enumerate(hoods)}

    data: dict[str, dict[str, list[int]]] = defaultdict(dict)
    unplaced: dict[str, dict[str, int]] = defaultdict(dict)
    for (year, month, type_, hood), n in sorted(Counter(
            (r.date.year, r.date.month, r.type, r.neighbourhood) for r in rows).items()):
        key, t = f"{year:04d}-{month:02d}", str(type_index[type_])
        if hood:
            data[key].setdefault(t, [0] * len(hoods))[hood_index[hood]] = n
        else:
            unplaced[key][t] = n

    return {
        "meta": {
            "neighbourhoods": hoods,
            "types": types,
            "months": sorted(set(data) | set(unplaced)),
            "generated_utc": generated,
            "last_date": max(r.date for r in rows).isoformat(),
            "total_records": len(rows),
            "no_neighbourhood": sum(1 for r in rows if not r.neighbourhood),
            "sources": [s._asdict() for s in sources],
        },
        "data": data,
        "no_neighbourhood": unplaced,
    }


def little_endian(values: array) -> bytes:
    if sys.byteorder == "big":
        values = values[:]
        values.byteswap()
    return values.tobytes()


def write_records(rows: list[Row], cube: dict, folder: Path) -> int:
    """One file per field, all in the same order: oldest record first.

    Sorting by date means a date filter is two binary searches, and the date column
    gzips to almost nothing.
    """
    rows = sorted(rows, key=lambda r: (r.date, r.minute, r.type, r.neighbourhood, r.block))
    blocks = sorted({r.block for r in rows})
    first = rows[0].date
    first = first.replace(day=1)
    type_index = {t: i for i, t in enumerate(cube["meta"]["types"])}
    hood_index = {h: i for i, h in enumerate(cube["meta"]["neighbourhoods"])}
    hood_index[""] = NO_NEIGHBOURHOOD
    block_index = {b: i for i, b in enumerate(blocks)}

    columns = {
        "day": array("H", ((r.date - first).days for r in rows)),
        "minute": array("H", (r.minute for r in rows)),
        "type": array("B", (type_index[r.type] for r in rows)),
        "neighbourhood": array("B", (hood_index[r.neighbourhood] for r in rows)),
        "block": array("H", (block_index[r.block] for r in rows)),
    }
    files = {name: little_endian(col) for name, col in columns.items()}
    files["blocks"] = "\n".join(blocks).encode()

    folder.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, raw in files.items():
        # .bin, not .gz: some servers see .gz and unzip it on the way out.
        packed = gzip.compress(raw, 9, mtime=0)
        (folder / f"{name}.bin").write_bytes(packed)
        sizes[name] = len(packed)

    manifest = {
        "generated_utc": cube["meta"]["generated_utc"],
        "rows": len(rows),
        "first_day": first.isoformat(),
        "no_time": NO_TIME,
        "no_neighbourhood": NO_NEIGHBOURHOOD,
        "bytes": sizes,
        # Counted here from the parsed CSV rows, not from the columns above, so the
        # tests can hold the browser's answers against an independent count.
        "counts": {
            "year": dict(sorted(Counter(str(r.date.year) for r in rows).items())),
            "type": dict(sorted(Counter(r.type for r in rows).items())),
            "neighbourhood": dict(sorted(Counter(r.neighbourhood for r in rows).items())),
        },
    }
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=1))
    return sum(sizes.values())


def previous_total(cube_path: Path) -> int | None:
    if not cube_path.exists():
        return None
    meta = json.loads(cube_path.read_text())["meta"]
    # Cubes from before the records were published left out rows with no neighbourhood.
    return meta.get("total_records") or meta["total_incidents"] + meta["dropped_no_neighbourhood"]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--download", action="store_true")
    mode.add_argument("--from-dir", type=Path)
    ap.add_argument("--out", type=Path, default=DATA)
    args = ap.parse_args()

    rows, sources = download_all() if args.download else read_folder(args.from_dir)
    cube_path = args.out / "crime_cube.json"
    try:
        check({r.date.year for r in rows}, len(rows), previous_total(DATA / "crime_cube.json"))
    except BadData as e:
        sys.exit(f"REFUSED: {e}. Nothing was written.")

    generated = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    cube = build_cube(rows, sources, generated)
    size = write_records(rows, cube, args.out / "records")
    cube_path.write_text(json.dumps(cube, separators=(",", ":")))

    for s in sources:
        print(f"  {s.file}: {s.rows:,} records, {s.years[0]}-{s.years[-1]}, "
              f"last changed {s.last_modified}", file=sys.stderr)
    print(f"{len(rows):,} records. Count file {cube_path.stat().st_size / 1e6:.2f} MB, "
          f"record files {size / 1e6:.2f} MB gzipped.", file=sys.stderr)


if __name__ == "__main__":
    main()
