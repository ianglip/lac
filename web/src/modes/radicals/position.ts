// Where a radical sits inside a character. The worker writes a card's
// `position` as "氵 left · 氺 bottom" (see WHERE_LABEL in
// src/worker/modes/radicals.ts); this reads it back so the card can draw it.
// Pure data, no React: tests/radicals.test.ts checks the two sides agree.

/** Bars of a unit square that the radical fills: [x, y, width, height]. */
type Bar = [number, number, number, number];
const T = 0.3; // bar thickness for the wrap-around shapes
const TOP: Bar = [0, 0, 1, T];
const BOTTOM: Bar = [0, 1 - T, 1, T];
const LEFT: Bar = [0, 0, T, 1];
const RIGHT: Bar = [1 - T, 0, T, 1];

export const PLACES: Record<string, Bar[]> = {
  left: [[0, 0, 0.4, 1]],
  right: [[0.6, 0, 0.4, 1]],
  top: [[0, 0, 1, 0.4]],
  bottom: [[0, 0.6, 1, 0.4]],
  "all around": [TOP, BOTTOM, LEFT, RIGHT],
  "top and left": [TOP, LEFT],
  "left and bottom": [LEFT, BOTTOM],
  "top and right": [TOP, RIGHT],
  "top and both sides": [TOP, LEFT, RIGHT],
  "open to the right": [TOP, LEFT, BOTTOM],
};

export type Placed = { form: string; place: string; bars: Bar[] };

/** Parse "氵 left · 氺 bottom". Returns null for free text it does not know
 *  ("usually on the left"), which the card then shows as written. */
export function parsePosition(text: string | undefined): Placed[] | null {
  if (!text) return null;
  const out: Placed[] = [];
  for (const part of text.split(" · ")) {
    const space = part.indexOf(" ");
    const form = space > 0 ? part.slice(0, space) : "";
    const place = space > 0 ? part.slice(space + 1) : part;
    const bars = PLACES[place];
    if (!bars || /^[\x00-\x7f]+$/.test(form)) return null;
    out.push({ form, place, bars });
  }
  return out.length > 0 ? out : null;
}
