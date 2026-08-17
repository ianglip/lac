// Client side of lesson kits: fetch once, keep in the Cache API forever
// (revision-keyed), play audio from in-memory blob URLs.
import { parseKit } from "../../shared/kit";
import type { Pack } from "../../shared/schemas";
import { getToken } from "./api";

const CACHE_NAME = "lac-kits-v1";
const blobUrls = new Map<string, string>(); // audio key → object URL

/** Audio URL for a key if its kit is loaded (else undefined → network fallback). */
export function kitAudioUrl(key: string): string | undefined {
  return blobUrls.get(key);
}

export async function loadKit(id: number, rev: string): Promise<Pack> {
  const url = `/api/pack/${id}/kit?v=${rev}`;
  let buf: ArrayBuffer | null = null;

  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) buf = await hit.arrayBuffer();
  } catch {
    cache = null; // Cache API unavailable — plain fetch still works
  }

  if (!buf) {
    const token = getToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`kit ${res.status}`);
    buf = await res.arrayBuffer();
    if (cache) {
      await cache.put(url, new Response(buf.slice(0), { headers: { "Content-Type": "application/octet-stream" } }));
      // prune stale revisions of this pack
      for (const req of await cache.keys()) {
        const u = new URL(req.url);
        if (u.pathname === `/api/pack/${id}/kit` && u.search !== `?v=${rev}`) {
          await cache.delete(req);
        }
      }
    }
  }

  const { header, blobSection } = parseKit(buf);
  for (const a of header.audio) {
    if (blobUrls.has(a.key)) continue;
    const blob = new Blob([blobSection.slice(a.off, a.off + a.len)], { type: a.mime });
    blobUrls.set(a.key, URL.createObjectURL(blob));
  }
  return header.pack as Pack;
}

/** Background warm: download + index a kit without blocking anything. */
export function prefetchKit(id: number, rev: string): void {
  void loadKit(id, rev).catch(() => {});
}
