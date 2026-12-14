// Pre-fill a deployment's ancient-form image cache. The worker fetches each
// image from its source the first time it is asked for and keeps it in R2
// (src/worker/glyph.ts); this asks for them ahead of time, slowly, so the
// first lesson on a phone does not wait on the source.
//
//   npx tsx scripts/warm-glyphs.ts --base http://localhost:8804 --from 1 --to 2
//
//   --base <url>        the app to warm (required — nothing defaults to production)
//   --from <n> --to <n> character levels (TOCFL band 1–7), default 1–7
//   --forms a,b         oracle,bronze,seal,clerical (default: all four)
//   --oracle-only       only characters that have an oracle form (the Origins path)
//   --per-second <n>    request rate, default 4
//   --limit <n>         stop after n requests
//   --dry               list what would be fetched, fetch nothing
//
// The access token comes from ACCESS_TOKEN in the environment or .dev.vars.
import fs from "node:fs";
import path from "node:path";
import { ANCIENT_FORMS, type AncientForm } from "../shared/schemas";
import { loadDevVars } from "./env";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i > -1 ? args[i + 1] : undefined;
};
const has = (name: string): boolean => args.includes(`--${name}`);

const BASE = flag("base")?.replace(/\/$/, "");
const DRY = has("dry");
if (!BASE && !DRY) throw new Error("usage: warm-glyphs.ts --base <url> [--from 1] [--to 7] [--forms oracle,bronze] [--oracle-only] [--per-second 4] [--limit n] [--dry]");
const FROM = Number(flag("from") ?? 1);
const TO = Number(flag("to") ?? 7);
const PER_SECOND = Math.max(0.2, Number(flag("per-second") ?? 4));
const LIMIT = flag("limit") ? Number(flag("limit")) : Infinity;
const FORMS = (flag("forms")?.split(",") ?? [...ANCIENT_FORMS]).filter((f): f is AncientForm =>
  (ANCIENT_FORMS as readonly string[]).includes(f),
);
if (![FROM, TO, LIMIT].every((n) => !Number.isNaN(n)) || FROM > TO || FORMS.length === 0) throw new Error("bad --from/--to/--forms/--limit");

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
type CharRow = { trad: string; data: { tocflBand?: number } };
type Glyph = { char: string; form: AncientForm; n: number };

const level = new Map<string, number>();
for (const c of [...read<CharRow[]>("chars.json"), ...read<CharRow[]>("extra-chars.json")]) level.set(c.trad, c.data.tocflBand ?? 7);
const glyphs = read<Glyph[]>("glyphs.json");
const hasOracle = new Set(glyphs.filter((g) => g.form === "oracle").map((g) => g.char));

const wanted = glyphs
  .filter((g) => {
    const l = level.get(g.char);
    return l !== undefined && l >= FROM && l <= TO && FORMS.includes(g.form) && (!has("oracle-only") || hasOracle.has(g.char));
  })
  // lowest level first, oracle before bronze before seal before clerical, default variant first
  .sort(
    (a, b) =>
      level.get(a.char)! - level.get(b.char)! ||
      a.n - b.n ||
      ANCIENT_FORMS.indexOf(a.form) - ANCIENT_FORMS.indexOf(b.form) ||
      a.char.localeCompare(b.char),
  )
  .slice(0, LIMIT);

const chars = new Set(wanted.map((g) => g.char)).size;
const minutes = Math.ceil(wanted.length / PER_SECOND / 60);
console.log(`${wanted.length} images of ${chars} characters, levels ${FROM}–${TO}, forms ${FORMS.join(",")} — about ${minutes} min at ${PER_SECOND}/s`);
if (DRY) {
  for (const g of wanted.slice(0, 20)) console.log(`  /api/glyph/${g.char}/${g.form}/${g.n}`);
  if (wanted.length > 20) console.log(`  … and ${wanted.length - 20} more`);
  process.exit(0);
}

const TOKEN = process.env.ACCESS_TOKEN ?? loadDevVars().ACCESS_TOKEN;
if (!TOKEN) throw new Error("ACCESS_TOKEN missing (environment or .dev.vars)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
const failed: string[] = [];
for (const [i, g] of wanted.entries()) {
  const started = Date.now();
  const url = `${BASE}/api/glyph/${encodeURIComponent(g.char)}/${g.form}/${g.n}`;
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
    await res.arrayBuffer();
    if (res.ok) ok++;
    else {
      failed.push(`${g.char}/${g.form}/${g.n} → ${res.status}`);
      if (res.status === 401) throw new Error("401 unauthorized — wrong ACCESS_TOKEN for this base URL");
    }
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("401")) throw e;
    failed.push(`${g.char}/${g.form}/${g.n} → ${e instanceof Error ? e.message : String(e)}`);
  }
  if ((i + 1) % 100 === 0 || i + 1 === wanted.length) console.log(`  ${i + 1}/${wanted.length} (${failed.length} failed)`);
  await sleep(Math.max(0, 1000 / PER_SECOND - (Date.now() - started)));
}
console.log(`done: ${ok} cached, ${failed.length} failed`);
for (const f of failed.slice(0, 30)) console.log(`  ${f}`);
if (failed.length > 0) process.exitCode = 1;
