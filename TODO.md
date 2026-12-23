# Vancouver Crime Analysis — TODO

## NEXT SESSION
- Open the live page in Safari and on a real iPhone: the React version has only been checked in Chrome
- Add per-capita crime rate toggle (needs population CSV from City of Vancouver census; changes the whole choropleth story)

## Active Sprint
_(All sprint items shipped — see PROGRESS.md for full history)_

## Backlog
- Per-capita crime rate toggle (needs population CSV; changes the whole map story)
- Export current selection as CSV / JSON
- Time-lapse playback (▶ animates choropleth 2003 → now)
- "Top movers" view — compare two periods, show biggest ∆ by hood/type
- Seasonality panel — month-of-year patterns
- Monthly-trend sparkline inside the per-area modal + citywide comparison line
- Deep-link directly to a neighbourhood's pop-up (the filters are in the link already, the open pop-up is not)
- Add Musqueam + Stanley Park polygons (they exist in crime data but not the city boundary file)

## Tech Debt
- `data/local-areas.geojson` is not refreshed by the weekly job (stable, but should be noted)
