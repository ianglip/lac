import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { BASE_MAX, BLOCKS, type ItemKind } from "../scripts/ids";

// Review progress points at items by id. These tests fail if a re-seed could move one.
const SEED = path.join(import.meta.dirname, "..", "data", "seed");
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
const lock = read<Record<string, number>>("ids.lock.json");
type Row = { trad: string; id?: number };

test("no id is used twice", () => {
  const ids = Object.values(lock);
  expect(new Set(ids).size).toBe(ids.length);
});

test("the original seed keeps the ids production already uses", () => {
  let id = 1;
  for (const [kind, file] of [["word", "words.json"], ["char", "chars.json"], ["component", "components.json"]] as const) {
    for (const row of read<Row[]>(file)) expect(lock[`${kind}|${row.trad}`], `${kind} ${row.trad}`).toBe(id++);
  }
  expect(id - 1).toBe(9872);
  for (const row of read<Row[]>("extra-words.json")) expect(lock[`word|${row.trad}`]).toBe(row.id);
});

test("everything added later sits inside its kind's block", () => {
  for (const [key, id] of Object.entries(lock)) {
    if (id <= BASE_MAX) continue;
    const kind = key.slice(0, key.indexOf("|")) as ItemKind;
    const [first, last] = BLOCKS[kind];
    expect(id >= first && id <= last, `${key} → ${id}`).toBe(true);
  }
});

test("radicals and official grammar points have their number in the id", () => {
  for (const r of read<Array<{ n: number; radical: string }>>("radicals.json")) expect(lock[`radical|${r.radical}`]).toBe(20000 + r.n);
  for (const g of read<Array<{ n: number; key: string }>>("grammar.json")) expect(lock[`pattern|${g.key}`]).toBe(22000 + g.n);
});
