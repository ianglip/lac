// Generate data/seed/seed.sql from the seed JSONs.
// Idempotent: INSERT OR IGNORE on items (UNIQUE kind+trad+pinyin);
// item_components is rebuilt wholesale. Apply with:
//   npx wrangler d1 execute lac --file data/seed/seed.sql --local|--remote
import fs from "node:fs";
import path from "node:path";

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
type Row = {
  trad: string;
  pinyin: string;
  zhuyin: string | null;
  gloss: string;
  data: Record<string, unknown>;
};
const words = JSON.parse(fs.readFileSync(path.join(SEED, "words.json"), "utf8")) as Row[];
const chars = JSON.parse(fs.readFileSync(path.join(SEED, "chars.json"), "utf8")) as Row[];
const components = JSON.parse(fs.readFileSync(path.join(SEED, "components.json"), "utf8")) as Row[];
const decomp = JSON.parse(fs.readFileSync(path.join(SEED, "decomp.json"), "utf8")) as Array<{
  char: string;
  components: string[];
}>;

const q = (s: string | null) => (s === null ? "NULL" : `'${s.replace(/'/g, "''")}'`);

const out: string[] = [];
function insertItems(kind: string, rows: Row[]) {
  const BATCH = 250;
  for (let i = 0; i < rows.length; i += BATCH) {
    const values = rows
      .slice(i, i + BATCH)
      .map(
        (r) =>
          `(${q(kind)},${q(r.trad)},${q(r.pinyin || null)},${q(r.zhuyin)},${q(r.gloss || null)},${q(
            JSON.stringify(r.data ?? {}),
          )})`,
      )
      .join(",\n");
    out.push(
      `INSERT OR IGNORE INTO items (kind,trad,pinyin,zhuyin,gloss,data) VALUES\n${values};`,
    );
  }
}

insertItems("word", words);
insertItems("char", chars);
insertItems("component", components);

out.push(`DELETE FROM item_components;`);
{
  const triples: Array<[string, string, number]> = [];
  for (const d of decomp) {
    d.components.forEach((c, i) => triples.push([d.char, c, i]));
  }
  const BATCH = 250;
  for (let i = 0; i < triples.length; i += BATCH) {
    const values = triples
      .slice(i, i + BATCH)
      .map(([ch, comp, pos]) => `(${q(ch)},${q(comp)},${pos})`)
      .join(",\n");
    out.push(
      `INSERT OR IGNORE INTO item_components (char_item_id, component_item_id, position)
SELECT c.id, k.id, v.column3 FROM (VALUES\n${values}) AS v
JOIN items c ON c.kind='char' AND c.trad = v.column1
JOIN items k ON k.kind IN ('char','component') AND k.trad = v.column2;`,
    );
  }
}

fs.writeFileSync(path.join(SEED, "seed.sql"), out.join("\n\n") + "\n");
console.log(
  `seed.sql: ${out.length} statements, ${(fs.statSync(path.join(SEED, "seed.sql")).size / 1e6).toFixed(2)} MB`,
);
