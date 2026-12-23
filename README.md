# Vancouver Crime Analysis

Every record in the Vancouver Police open data, 969,563 of them from January 2003 to now, in one page you can filter, map and scroll.

**Live:** <https://dominic-lam.github.io/vancrime/>

![The page: totals, trend, rankings and filters on the left, the neighbourhood map and the record table on the right](img/dashboard.png)

- **Three linked parts.** A neighbourhood map, a monthly trend with counts by crime type, and a table of every record. One filter changes all of them at once.
- **No "first 1,000 rows".** The table scrolls and sorts the whole set.
- **Shareable.** The filters live in the address, so a link opens the same view.
- **No server.** Static files on GitHub Pages, rebuilt every Monday.

## How it stays fast

```
police CSV ──► scripts/build_data.py ──┬─► data/crime_cube.json   0.2 MB, drawn first
  (89 MB)                              └─► data/records/*.bin     3.4 MB, loaded behind it
                                                   │
        page ◄── counts + 100 rows ◄── Web Worker ─┘
```

1. **Columns, not objects.** Each field is one typed array (`Uint16Array`, `Uint8Array`), in date order, with lookup lists for type, neighbourhood and street block. A record is a position in those arrays, 8 bytes in all.
2. **Counts first.** The map and the trend draw from the small count file while the records load.
3. **A worker filters and sorts.** One pass finds and counts the matches. Street text is matched once per distinct block (22,759), not once per record. Sorting is a counting sort, because every column holds small whole numbers.
4. **A newer filter cancels the older one.** The worker pauses every 131,072 records to look for a newer request, and drops the work if there is one.
5. **The table asks for 100 rows at a time.** AG Grid Community, Infinite Row Model.

What that buys, with the method and a plain version for comparison: [docs/performance.md](docs/performance.md).

## Where the data comes from

[Vancouver Police Department GeoDASH open data](https://geodash.vpd.ca/opendata/), offered for free, non-commercial public use. This project is free, non-commercial, and not run or endorsed by the police.

- **2022 comes from a separate police file.** The all-years file has no 2022. The police also publish one file per year, so the build takes 2022 (34,323 records) from there. That file was last updated on January 4, 2026, so later corrections may be missing. The page marks the year.
- **Offences against a person and homicides have no street and no time.** The police withhold both for privacy. The page shows "Withheld", not midnight.
- **All other places are approximate,** given only to the hundred block.
- **Musqueam, Stanley Park** and a few records with no neighbourhood have no shape in the [city's boundary file](https://opendata.vancouver.ca/explore/dataset/local-area-boundary/), so their counts are written under the map.
- **A count is not a safety rating.** It covers offences the police found had happened, not every call, and can't be compared with Statistics Canada figures.

## Run it

Needs Node 22+ and Python 3.9+ (standard library only).

```bash
npm install
npm run data     # downloads the police files and builds data/records/, about 10 seconds
npm run dev      # http://localhost:5173/vancrime/
npm test         # checks the page's answers against the real records
npm run build    # type-check and production build in dist/
npm run bench    # the measurements in docs/performance.md; opens a Chrome window
```

## The weekly job

`.github/workflows/publish.yml` fetches the files, checks them, runs the tests against them, builds and deploys. It stops before the deploy, and the last good site stays up, when:

- any year between the first and the last is missing,
- the total falls by more than 1% from the week before,
- a row can't be read, or
- a test fails.

The record files are built inside the job and never committed. The small count file is.

## Where things are

| Path | What it does |
|---|---|
| `scripts/` | Fetch, check and pack the data |
| `src/engine/query.ts` | Filter, count and sort: the part worth reading first |
| `src/engine/server.ts`, `index.ts` | The worker's side and the page's side of the conversation |
| `src/components/` | Map, trend, type list, table |
| `test/` | 60 random filters against a plain loop, and totals against the Python counts |
| `bench/` | The measuring script and the plain-objects version |
