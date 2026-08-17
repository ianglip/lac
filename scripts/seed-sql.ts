// Generate data/seed/seed.sql from the seed JSONs, with explicit stable ids
// (words, then chars, then components, in file order) so item_components can
// be seeded as literal triples — no joins. Idempotent via INSERT OR IGNORE.
// Apply: npx wrangler d1 execute lac --file data/seed/seed.sql --local|--remote
import fs from "node:fs";
import path from "node:path";
import { plainPinyin } from "../shared/pinyin";

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
type Row = {
  trad: string;
  pinyin: string;
  zhuyin: string | null;
  gloss: string;
  data: Record<string, unknown>;
};
const read = (n: string) => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8"));
const words = read("words.json") as Row[];
const chars = read("chars.json") as Row[];
const components = read("components.json") as Row[];
const decomp = read("decomp.json") as Array<{ char: string; components: string[] }>;

const q = (s: string | null) => (s === null ? "NULL" : `'${s.replace(/'/g, "''")}'`);

let nextId = 1;
const charId = new Map<string, number>(); // trad → id, kinds char+component
const out: string[] = [];

function insertItems(kind: string, rows: Row[]) {
  const BATCH = 500;
  const withIds = rows.map((r) => {
    const id = nextId++;
    if (kind === "char" || kind === "component") charId.set(r.trad, id);
    return { id, r };
  });
  for (let i = 0; i < withIds.length; i += BATCH) {
    const values = withIds
      .slice(i, i + BATCH)
      .map(
        ({ id, r }) =>
          `(${id},${q(kind)},${q(r.trad)},${q(r.pinyin || null)},${q(r.zhuyin)},${q(
            r.gloss || null,
          )},${q(JSON.stringify(r.data ?? {}))},${q(r.pinyin ? plainPinyin(r.pinyin) : null)})`,
      )
      .join(",\n");
    out.push(
      `INSERT OR IGNORE INTO items (id,kind,trad,pinyin,zhuyin,gloss,data,plain) VALUES\n${values};`,
    );
  }
}

insertItems("word", words);
insertItems("char", chars);
insertItems("component", components);

out.push(`DELETE FROM item_components;`);
{
  const triples: Array<[number, number, number]> = [];
  for (const d of decomp) {
    const cid = charId.get(d.char);
    if (!cid) continue;
    d.components.forEach((comp, i) => {
      const kid = charId.get(comp);
      if (kid) triples.push([cid, kid, i]);
    });
  }
  const BATCH = 500;
  for (let i = 0; i < triples.length; i += BATCH) {
    const values = triples
      .slice(i, i + BATCH)
      .map(([a, b, p]) => `(${a},${b},${p})`)
      .join(",\n");
    out.push(
      `INSERT OR IGNORE INTO item_components (char_item_id, component_item_id, position) VALUES\n${values};`,
    );
  }
  console.log(`component links: ${triples.length}`);
}

fs.writeFileSync(path.join(SEED, "seed.sql"), out.join("\n\n") + "\n");
console.log(
  `seed.sql: ${out.length} statements, ${(fs.statSync(path.join(SEED, "seed.sql")).size / 1e6).toFixed(2)} MB`,
);
