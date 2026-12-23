# Performance: goals, results, and the simple way for comparison

Measured on December 23, 2026 with `npm run bench` (`bench/measure.mjs`), production build, all 969,563 records loaded.

| | Goal | Median | Worst | Runs | Met |
|---|---|---|---|---|---|
| A filter change shows on screen | within 100 ms | **29.6 ms** | **50.2 ms** | 72 | yes |
| Longest main-thread task, wheel scrolling | 50 ms or less | **7.8 ms** | **8.8 ms** | 12 | yes |
| Longest main-thread task, jumping across the whole table | 50 ms or less | **7.5 ms** | **8.4 ms** | 12 | yes |

**Machine:** Apple M4 Pro, 24 GB, macOS 27.3.1. **Browser:** Chrome 159.0.8154.113, normal window, 1440 × 860, empty profile.

## Before and after

"Simple" is the same page with a different engine (`bench/naive-engine.ts`): every record is a plain object, and filtering and sorting run on the main thread with `filter`, `reduce` and `sort`.

| | Simple, median | Simple, worst | Worker, median | Worker, worst |
|---|---|---|---|---|
| Filter to screen, all steps | 93.0 ms | 175.6 ms | 29.6 ms | 50.2 ms |
| One crime type | 100.5 ms | 116.8 ms | 35.3 ms | 50.2 ms |
| Type and neighbourhood | 59.7 ms | 60.6 ms | 24.6 ms | 25.1 ms |
| Type, neighbourhood and dates | 43.1 ms | 44.1 ms | 10.1 ms | 25.5 ms |
| Back to everything | 150.3 ms | 156.0 ms | 35.2 ms | 36.1 ms |
| Street text, "granville" | 54.5 ms | 175.6 ms | 24.0 ms | 24.8 ms |
| Sort everything by street | 353.9 ms | 359.8 ms | 34.3 ms | 34.7 ms |
| Longest task, wheel scrolling | 7.7 ms | 9.0 ms | 7.8 ms | 8.8 ms |
| Longest task, jumping about | 7.4 ms | 8.0 ms | 7.5 ms | 8.4 ms |

| | Simple | Worker |
|---|---|---|
| Main-thread tasks over 50 ms while filtering | 32 in 60 changes, longest 145.0 ms | none in 72 changes |
| Longest main-thread task while loading | 139.0 ms | none over 50 ms |
| JavaScript memory held by the page itself | 72 MB | 9 MB |
| Records on screen, from local files | 980 ms | 860 ms |

What this says:

- **The worker's gain is that the page never freezes.** The simple way blocks typing and scrolling for up to 145 ms on a fast laptop chip.
- **Scrolling is equally smooth both ways.** That comes from the table drawing only the visible rows, not from the worker.
- **The simple version here is a kind one.** It loads the same compact files and shares its text between records. Loading the records as JSON would take more memory and time.

## Method

- **Filter to screen.** Six steps, repeated 12 times (10 for the simple way), with real clicks, menu choices and typing. The clock starts at the browser's own timestamp on the input event. It stops just after the frame in which the map, the trend and the table all show the new answer, and the table's first row has been replaced.
- **Results come in steps of about 8 to 17 ms,** because a screen draws at fixed moments. A difference smaller than one frame means nothing.
- **Longest task.** The longest `RunTask` on the page's main thread in a Chrome trace, per run. A wheel run is 24 ticks, about 60 rows. A jump run is 10 random positions over the whole table. The script fails if the table did not move.
- **Sort.** From the click on the "Street block" heading to the frame with the re-sorted first row.
- **Memory** is the page's own JavaScript heap after a forced clean-up. The worker's memory is separate and not in the figure. Its columns take 8 bytes a record, about 7.8 MB, plus the street names.

## What was not measured

- Any other machine. A phone or an older laptop will be slower.
- Any browser but Chrome.
- The download over a real network. The record files are 3.4 MB; the map and trend don't wait for them.
