/**
 * Which rows are on screen, counted from 1.
 *
 * Browsers limit how tall an element can be, so AG Grid squeezes a long table: all
 * 969,563 rows need 31 million pixels and get 16 million. Scrolled to the end, the
 * position is then 15 million pixels short, and in between it is short by the same
 * share as the distance scrolled. This adds the missing part back.
 */
export function rowsOnScreen(
  total: number,
  rowHeight: number,
  /** The visible part of the scrolled content, in pixels. */
  visible: { top: number; bottom: number },
  /** The height the grid gave all rows together, in pixels. */
  drawnHeight: number,
): { first: number; last: number } {
  const squeezedOut = Math.max(0, total * rowHeight - drawnHeight);
  const furthest = drawnHeight - (visible.bottom - visible.top);
  const missing = furthest > 0 ? Math.floor((visible.top / furthest) * squeezedOut) : 0;
  return {
    first: Math.min(total, Math.floor((visible.top + missing) / rowHeight) + 1),
    last: Math.min(total, Math.ceil((visible.bottom + missing) / rowHeight)),
  };
}
