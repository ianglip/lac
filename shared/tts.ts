// lac no longer synthesizes speech on a server. New audio is the device's own
// zh-TW voice (web/src/voice.ts). What remains here is the lookup key for the
// clips that were synthesized before that change and still sit in R2: the hash
// must stay byte-identical to the one they were stored under.

export type ClipPace = "normal" | "slow";

// The provider + voice every stored clip was made with.
const LEGACY_PROVIDER = "openai";
const LEGACY_VOICE = "marin";

/** R2 key of a previously synthesized clip for this text (it may not exist). */
export async function legacyClipKey(text: string, pace: ClipPace): Promise<string> {
  const enc = new TextEncoder().encode(`${LEGACY_PROVIDER}|${LEGACY_VOICE}|${pace}|${text}`);
  const digest = await crypto.subtle.digest("SHA-256", enc);
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `tts/${LEGACY_PROVIDER}/${LEGACY_VOICE}/${pace}/${hex.slice(0, 32)}.mp3`;
}
