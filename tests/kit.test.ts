import { expect, test } from "vitest";
import { buildKitBytes, collectAudioKeys, parseKit } from "../shared/kit";

test("kit bundle round-trips", () => {
  const a1 = new Uint8Array([1, 2, 3, 4, 5]);
  const a2 = new Uint8Array([9, 8, 7]);
  const header = {
    v: 1 as const,
    packId: 7,
    rev: "abcd1234",
    pack: { title: "測試", exercises: [] },
    audio: [
      { key: "tts/x/a.mp3", off: 0, len: 5, mime: "audio/mpeg" },
      { key: "tts/x/b.wav", off: 5, len: 3, mime: "audio/wav" },
    ],
  };
  const bytes = buildKitBytes(header, [a1, a2]);
  const { header: parsed, blobSection } = parseKit(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  );
  expect(parsed.packId).toBe(7);
  expect((parsed.pack as { title: string }).title).toBe("測試");
  expect(parsed.audio).toHaveLength(2);
  const b2 = new Uint8Array(blobSection.slice(5, 8));
  expect([...b2]).toEqual([9, 8, 7]);
});

test("collectAudioKeys walks sentences, examples, and prompt audio", () => {
  const pack = {
    exercises: [
      { type: "translate_to_zh", sentence: { audio: "k1", audioSlow: "k2" } },
      { type: "pattern_card", examples: [{ audio: "k3" }, { audio: "k1" }] },
      { type: "choice_gloss", audio: "k4" },
      { type: "match_pairs" },
    ],
  };
  expect(collectAudioKeys(pack)).toEqual(["k1", "k2", "k3", "k4"]);
});
