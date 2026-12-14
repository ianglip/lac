// Ancient forms of a character (oracle bone, bronze, seal). The seed lists
// where each attested image lives; the worker fetches it once and keeps it in
// R2 — the same pattern as the stroke-data cache in hanzi.ts. Only URLs from
// the `glyphs` table are ever fetched, so this is not an open proxy.
import { ANCIENT_FORMS, type AncientForm } from "../../shared/schemas";
import type { Env } from "./env";

export type GlyphRef = { form: AncientForm; n: number; src: string; era: string | null; note: string | null };

const isForm = (s: string): s is AncientForm => (ANCIENT_FORMS as readonly string[]).includes(s);

/** Every attested ancient form of a character, default variant first. */
export async function listGlyphs(env: Env, ch: string): Promise<GlyphRef[]> {
  const rows = await env.DB.prepare(
    "SELECT form, n, src, era, note FROM glyphs WHERE char = ? ORDER BY form, n",
  )
    .bind(ch)
    .all<GlyphRef>();
  return rows.results;
}

const HEADERS = {
  "Cache-Control": "private, max-age=31536000, immutable",
  // Images are shown via <img>; these stop an SVG from doing anything if opened directly.
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "X-Content-Type-Options": "nosniff",
};

export async function serveGlyph(env: Env, ch: string, form: string, nRaw: string): Promise<Response> {
  const n = Number(nRaw);
  const cp = ch.codePointAt(0);
  if (!cp || [...ch].length !== 1 || !isForm(form) || !Number.isInteger(n) || n < 0) {
    return Response.json({ error: "bad glyph reference" }, { status: 400 });
  }
  const key = `glyph/${cp.toString(16)}/${form}/${n}`;
  const cached = await env.AUDIO.get(key);
  if (cached) {
    return new Response(cached.body, {
      headers: { ...HEADERS, "Content-Type": cached.httpMetadata?.contentType ?? "image/png" },
    });
  }
  const row = await env.DB.prepare("SELECT url FROM glyphs WHERE char = ? AND form = ? AND n = ?")
    .bind(ch, form, n)
    .first<{ url: string }>();
  if (!row) return Response.json({ error: "no such glyph" }, { status: 404 });
  const res = await fetch(row.url, { headers: { "User-Agent": "lac/2 (personal study app)" } });
  const type = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!res.ok || !/^image\/(png|svg\+xml|jpeg|gif|webp)$/.test(type)) {
    return Response.json({ error: "glyph source unavailable" }, { status: 502 });
  }
  const body = await res.arrayBuffer();
  await env.AUDIO.put(key, body, { httpMetadata: { contentType: type } });
  return new Response(body, { headers: { ...HEADERS, "Content-Type": type } });
}
