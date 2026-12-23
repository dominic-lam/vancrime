# CLAUDE.md

Guidance for Claude Code in this repository. **The repository is public.**

## What this is

A static React + TypeScript page over the Vancouver Police (VPD) open crime data: a neighbourhood map, a monthly trend with counts by type, and a table of every record (about 970,000). No server. A weekly GitHub Actions job rebuilds the data and deploys to GitHub Pages at `/vancrime/`.

`README.md` explains the design. `docs/performance.md` holds the measured numbers.

## Commands

```bash
npm run data        # download from VPD, write data/crime_cube.json and data/records/
npm run dev         # Vite dev server
npm test            # Vitest; needs data/records/ (run "npm run data" once)
npm run build       # tsc --noEmit, then vite build into dist/
npm run bench       # measures production builds in Chrome, about a minute
python3 -m unittest discover -s scripts     # the data checks
python3 scripts/build_data.py --from-dir DIR # build from files on disk
```

## The two data files, and the contract between them

`scripts/build_data.py` writes both in one run, and they must come from the same run: the page draws from the first and then switches to the second, and `npm test` fails if they disagree.

- **`data/crime_cube.json`** (committed): counts by month, type and neighbourhood. `data[month][typeIndex]` is an array per neighbourhood index; `no_neighbourhood[month][typeIndex]` counts records with none. Indexes point into the sorted `meta.types` and `meta.neighbourhoods`.
- **`data/records/`** (ignored by git): one gzipped little-endian typed array per field, all in the same order, oldest record first. `day` is days since `manifest.first_day` (always the 1st of a month), `minute` is minutes after midnight or 65535 for "withheld", `type` and `neighbourhood` are indexes (255 = none), `block` is an index into `blocks`.
- `manifest.counts` are counted from the CSV rows, not from the columns, so the tests compare two independent counts.
- The files end in `.bin`, not `.gz`: Vite's server sees `.gz` and unzips it on the way out, which breaks `DecompressionStream`.

## Rules the code depends on

- **Records are sorted by date.** Date filters are binary searches, and "newest first" is a reversal.
- **One `View` feeds every part.** It carries the filter it answers. Labels are written from `view.filter`, never from the current filter, so a label can't describe a newer choice than its number.
- **`byType` ignores the type choice and `byNeighbourhood` ignores the neighbourhood choice,** so the options not picked stay comparable. Both are summed from one grid of neighbourhood by type (`addUp` in `dataset.ts`), which the pop-up for one area also reads.
- **Cancelling:** the worker checks for a newer filter every `STEP` records and then never answers the old one. Row requests carry the id of their result set and get `null` once it is replaced.
- **AG Grid features are opt-in modules** (`MODULES` in `RecordsTable.tsx`). A missing one throws at runtime, not at build time; the dev server names it.
- **A long table is squeezed.** AG Grid draws at most 16 million pixels of rows in Chrome, half of what all records need, so a scroll position is not a row number. Go through `rowsOnScreen.ts`.
- No `any`. No filtering or sorting of records on the main thread. `bench/naive-engine.ts` does both on purpose and never ships.

## Data source

- All years: `https://geodash.vpd.ca/opendata/crimedata_download/AllNeighbourhoods_AllYears/crimedata_csv_AllNeighbourhoods_AllYears.zip`. One year: replace `AllYears` with the year in both places. Plain GETs; the page's disclaimer box only enables its button. If they move, read `submitLink()` in the source of <https://geodash.vpd.ca/opendata/>.
- **2022 is missing from the all-years file** (checked 2026-12-23), so `vpd.py` fills any gap from that year's own file. If the police restore 2022, the extra download and the note on the page both disappear by themselves.
- Terms: free, non-commercial public use. Keep the credit and the cautions in `AboutData.tsx`.
- `data/local-areas.geojson` is the city's boundary file, committed once. It has 22 areas and the police use 24: Musqueam and Stanley Park have no shape and are listed under the map. Names that differ are mapped by `NAME_FIX` in `NeighbourhoodMap.tsx`; an unmatched one shows a warning on the page.

## Weekly job

`.github/workflows/publish.yml`, Mondays 16:00 UTC, on pushes to `main`, and by hand. Order: check scripts, fetch and check the data, tests, build, commit the count file (not on pushes), deploy. Pages must be set to deploy from GitHub Actions.
