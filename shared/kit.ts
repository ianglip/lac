// Lesson-kit bundle format: one downloadable file per pack containing the pack
// JSON and every audio clip, so a lesson is a single cacheable fetch.
//
//   bytes 0-3   magic "LACK"
//   bytes 4-7   u32 LE header length
//   …           header JSON (utf-8)
//   …           blob section (audio bytes back to back)
//
// header = { v: 1, packId, rev, pack, audio: [{ key, off, len, mime }] }
// (off is relative to the start of the blob section)

export const KIT_MAGIC = "LACK";

export type KitAudioEntry = { key: string; off: number; len: number; mime: string };
export type KitHeader = {
  v: 1;
  packId: number;
  rev: string;
  pack: unknown;
  audio: KitAudioEntry[];
};

export function buildKitBytes(header: KitHeader, blobs: Uint8Array[]): Uint8Array {
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const blobLen = blobs.reduce((n, b) => n + b.byteLength, 0);
  const out = new Uint8Array(8 + headerBytes.byteLength + blobLen);
  out.set(new TextEncoder().encode(KIT_MAGIC), 0);
  new DataView(out.buffer).setUint32(4, headerBytes.byteLength, true);
  out.set(headerBytes, 8);
  let off = 8 + headerBytes.byteLength;
  for (const b of blobs) {
    out.set(b, off);
    off += b.byteLength;
  }
  return out;
}

export function parseKit(buf: ArrayBuffer): { header: KitHeader; blobSection: ArrayBuffer } {
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
  if (magic !== KIT_MAGIC) throw new Error("not a lac kit");
  const headerLen = new DataView(buf).getUint32(4, true);
  const header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf, 8, headerLen)),
  ) as KitHeader;
  return { header, blobSection: buf.slice(8 + headerLen) };
}

/** Collect every audio key a pack references (order = bundle order). */
export function collectAudioKeys(pack: {
  exercises: Array<Record<string, unknown>>;
}): string[] {
  const keys: string[] = [];
  const add = (k: unknown) => {
    if (typeof k === "string" && k.length > 0 && !keys.includes(k)) keys.push(k);
  };
  const addSentence = (s: { audio?: string; audioSlow?: string } | undefined) => {
    add(s?.audio);
    add(s?.audioSlow);
  };
  for (const ex of pack.exercises) {
    addSentence(ex.sentence as { audio?: string; audioSlow?: string } | undefined);
    if (Array.isArray(ex.examples)) {
      for (const s of ex.examples as Array<{ audio?: string; audioSlow?: string }>) addSentence(s);
    }
    add(ex.audio);
  }
  return keys;
}
