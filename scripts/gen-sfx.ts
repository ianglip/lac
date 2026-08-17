// Render lac's sound-effect set to WAV (44.1kHz mono 16-bit) — all-new sounds,
// nothing sampled. Deterministic synthesis, committed as assets.
// Run: npx tsx scripts/gen-sfx.ts   → web/public/sfx/*.wav
import fs from "node:fs";
import path from "node:path";

const SR = 44100;
const OUT = path.join(import.meta.dirname, "..", "web", "public", "sfx");

type Tone = {
  freq: number;
  start: number; // seconds
  dur: number;
  gain?: number;
  partials?: Array<[number, number]>; // [harmonic multiple, amplitude]
  attack?: number;
  glideTo?: number; // end frequency for chirps
};

function render(tones: Tone[], totalDur: number, peak = 0.55): Float64Array {
  const n = Math.ceil(totalDur * SR);
  const buf = new Float64Array(n);
  for (const t of tones) {
    const partials = t.partials ?? [
      [1, 1],
      [2, 0.32],
      [3, 0.1],
    ];
    const attack = t.attack ?? 0.004;
    const startI = Math.floor(t.start * SR);
    const len = Math.floor(t.dur * SR);
    let phase = 0;
    for (let i = 0; i < len && startI + i < n; i++) {
      const time = i / SR;
      const frac = i / len;
      const freq = t.glideTo ? t.freq + (t.glideTo - t.freq) * frac : t.freq;
      phase += (2 * Math.PI * freq) / SR;
      const env =
        (time < attack ? time / attack : 1) * Math.exp(-time * (4.5 / t.dur));
      let s = 0;
      for (const [mult, amp] of partials) s += amp * Math.sin(phase * mult);
      buf[startI + i]! += (t.gain ?? 1) * env * s;
    }
  }
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < n; i++) buf[i] = (buf[i]! / max) * peak;
  return buf;
}

function noiseTap(dur: number, peak = 0.3): Float64Array {
  const n = Math.ceil(dur * SR);
  const buf = new Float64Array(n);
  let lp = 0;
  let seed = 42;
  const rand = () => {
    // deterministic LCG so the asset is reproducible
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff - 0.5;
  };
  for (let i = 0; i < n; i++) {
    lp += 0.25 * (rand() - lp); // one-pole lowpass
    buf[i] = lp * Math.exp(-i / (SR * 0.008));
  }
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < n; i++) buf[i] = (buf[i]! / max) * peak;
  return buf;
}

function writeWav(name: string, samples: Float64Array) {
  const n = samples.length;
  const data = Buffer.alloc(44 + n * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + n * 2, 4);
  data.write("WAVE", 8);
  data.write("fmt ", 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); // PCM
  data.writeUInt16LE(1, 22); // mono
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i]! * 32767))), 44 + i * 2);
  }
  fs.writeFileSync(path.join(OUT, name), data);
  console.log(`${name}  ${(data.length / 1024).toFixed(1)} KB`);
}

fs.mkdirSync(OUT, { recursive: true });

// correct: bright marimba double-blip, perfect fourth up
writeWav(
  "correct.wav",
  render(
    [
      { freq: 587.33, start: 0, dur: 0.14 }, // D5
      { freq: 783.99, start: 0.09, dur: 0.2, gain: 1.1 }, // G5
    ],
    0.34,
  ),
);

// wrong: soft low "mm" — gentle, not a buzzer
writeWav(
  "wrong.wav",
  render(
    [
      { freq: 196, start: 0, dur: 0.16, attack: 0.012, partials: [[1, 1], [2, 0.15]] }, // G3
      { freq: 174.6, start: 0.1, dur: 0.18, attack: 0.012, partials: [[1, 1], [2, 0.12]], gain: 0.9 }, // F3
    ],
    0.32,
    0.4,
  ),
);

// complete: rising four-note sparkle arpeggio
writeWav(
  "complete.wav",
  render(
    [
      { freq: 523.25, start: 0, dur: 0.22 }, // C5
      { freq: 659.25, start: 0.11, dur: 0.22 },
      { freq: 783.99, start: 0.22, dur: 0.24 },
      { freq: 1046.5, start: 0.33, dur: 0.38, gain: 1.15, partials: [[1, 1], [2, 0.25], [4, 0.08]] },
    ],
    0.75,
  ),
);

// tap: tiny filtered click for tile selection
writeWav("tap.wav", noiseTap(0.03));

// record start/stop: short chirps up / down
writeWav(
  "record-start.wav",
  render([{ freq: 440, glideTo: 880, start: 0, dur: 0.13, partials: [[1, 1]] }], 0.16, 0.4),
);
writeWav(
  "record-stop.wav",
  render([{ freq: 880, glideTo: 440, start: 0, dur: 0.13, partials: [[1, 1]] }], 0.16, 0.4),
);
