// Stable item ids. Review progress (mastery, attempts, error_bank) points at
// items by id, so an item keeps its id forever: data/seed/ids.lock.json maps
// "kind|trad" → id and is only ever appended to. New items take the next free
// id in their kind's block.
import fs from "node:fs";
import path from "node:path";

export type ItemKind = "word" | "char" | "component" | "pattern" | "radical" | "zhuyin";

/** Ids up to here were assigned by seed file order (and by the old generator in production). */
export const BASE_MAX = 9910;

/** [first, last] per kind for everything added after the base. */
export const BLOCKS: Record<ItemKind, [number, number]> = {
  component: [12001, 19999],
  radical: [20001, 20999], // 20000 + Kangxi number
  zhuyin: [21001, 21999],
  pattern: [22001, 23999], // 22000 + TBCL number; authored patterns from 23001
  char: [24001, 29999],
  word: [30001, 99999], // lesson-authored words from 40001
};
export const LESSON_WORD_FIRST = 40001;
export const AUTHORED_PATTERN_FIRST = 23001;

export const LOCK_PATH = path.join(import.meta.dirname, "..", "data", "seed", "ids.lock.json");
const keyOf = (kind: ItemKind, trad: string) => `${kind}|${trad}`;

export class IdLock {
  private ids: Map<string, number>;
  private used: Set<number>;
  private next = new Map<string, number>();
  added = 0;

  constructor(private file = LOCK_PATH) {
    const raw = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, number>) : {};
    this.ids = new Map(Object.entries(raw));
    this.used = new Set(this.ids.values());
    if (this.used.size !== this.ids.size) throw new Error("ids.lock.json holds a duplicate id");
  }

  get size(): number {
    return this.ids.size;
  }

  get(kind: ItemKind, trad: string): number | undefined {
    return this.ids.get(keyOf(kind, trad));
  }

  entries(): Array<[string, number]> {
    return [...this.ids.entries()];
  }

  /**
   * The id of (kind, trad), assigning one if it has none: `fixed` when given
   * (radicals, TBCL patterns, production's own rows), else the next free id at
   * or after `from` inside the kind's block.
   */
  assign(kind: ItemKind, trad: string, opts: { fixed?: number; from?: number } = {}): number {
    const key = keyOf(kind, trad);
    const have = this.ids.get(key);
    if (have !== undefined) {
      if (opts.fixed !== undefined && opts.fixed !== have) {
        throw new Error(`${key} is locked to ${have}, not ${opts.fixed}`);
      }
      return have;
    }
    let id: number;
    if (opts.fixed !== undefined) {
      if (this.used.has(opts.fixed)) throw new Error(`id ${opts.fixed} for ${key} is already taken`);
      id = opts.fixed;
    } else {
      const [first, last] = BLOCKS[kind];
      const start = Math.max(first, opts.from ?? first);
      const cursor = `${kind}:${start}`;
      id = this.next.get(cursor) ?? start;
      while (this.used.has(id)) id++;
      if (id > last) throw new Error(`the ${kind} id block is full`);
      this.next.set(cursor, id + 1);
    }
    this.ids.set(key, id);
    this.used.add(id);
    this.added++;
    return id;
  }

  save(): void {
    const sorted = [...this.ids.entries()].sort((a, b) => a[1] - b[1]);
    fs.writeFileSync(this.file, "{\n" + sorted.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(",\n") + "\n}\n");
  }
}
