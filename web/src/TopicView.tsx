// Topic-of-the-day: type any scenario, watch the lesson get written and voiced,
// then play it like any other pack.
import { useRef, useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api } from "./api";
import { loadKit } from "./kit";

type Stage =
  | { name: "input" }
  | { name: "writing" }
  | { name: "voicing"; total: number; remaining: number; title: string }
  | { name: "error"; message: string };

// Scenarios worth a lesson each — everyday Taiwan, not textbook set pieces.
const SUGGESTIONS: Array<{ label: string; topics: string[] }> = [
  {
    label: "Eating & drinking",
    topics: [
      "Ordering at a burger restaurant",
      "夜市 street food crawl",
      "Ordering bubble tea exactly how I like it",
      "Breakfast shop: 蛋餅, 豆漿, 飯糰",
      "Pointing at dishes on a 自助餐 counter",
      "Ordering 滷肉飯 and a side of 燙青菜",
      "Hot pot with friends: broths, sauces, refills",
      "Saying 不要香菜, 微辣, 少冰, 半糖",
      "Asking whether a dish contains peanuts",
      "Convenience store: 關東煮, 茶葉蛋, 集點",
      "Asking to 打包 the leftovers and split the bill",
      "Ordering coffee and asking for the wifi password",
    ],
  },
  {
    label: "Getting around",
    topics: [
      "Asking for directions on the MRT",
      "Buying an 悠遊卡 and topping it up",
      "Telling a taxi driver an address and where to stop",
      "Renting a YouBike and finding a free dock",
      "Buying a 高鐵 ticket at the counter",
      "Missing the last bus — what now?",
      "Renting a scooter: helmet, petrol, returning it",
      "Asking a 7-11 clerk where the bus stop is",
      "Working out which exit to leave the station by",
    ],
  },
  {
    label: "Shopping & money",
    topics: [
      "Buying fruit at a traditional market",
      "Asking for a bigger size and trying it on",
      "統一發票: asking for the receipt and the lottery draw",
      "Returning something that broke",
      "Haggling politely at a night market stall",
      "Buying a SIM card and a data plan",
      "Paying by LINE Pay, card, or cash",
      "Asking a shop to hold something until tomorrow",
    ],
  },
  {
    label: "Living in Taiwan",
    topics: [
      "Checking into a hotel in Taipei",
      "Viewing an apartment with the landlord",
      "Reporting a broken water heater to the landlord",
      "Catching the 垃圾車 and sorting recycling",
      "Opening a bank account",
      "Collecting a parcel at the post office",
      "Getting the haircut you actually wanted",
      "Signing up at a gym and cancelling later",
      "Asking a neighbour about the building rules",
    ],
  },
  {
    label: "Health & trouble",
    topics: [
      "Describing symptoms at a clinic",
      "Buying medicine at a pharmacy",
      "Reporting a lost wallet",
      "Making a dentist appointment",
      "Typhoon day: is work cancelled?",
      "After a scooter scrape: exchanging details",
      "Explaining an allergy at a restaurant",
    ],
  },
  {
    label: "People & small talk",
    topics: [
      "Meeting a friend's parents for the first time",
      "Small talk with a taxi driver",
      "Making weekend plans over LINE",
      "Apologising for being late",
      "Deflecting “你的中文很好”",
      "Chatting with a neighbour about the weather",
      "Inviting someone out and reading a soft no",
    ],
  },
  {
    label: "Work & study",
    topics: [
      "Introducing yourself in a job interview",
      "Asking a coworker for help before a deadline",
      "Taking the office 便當 order",
      "Explaining what you do for a living",
      "Asking a teacher to slow down and repeat",
      "Calling in sick",
      "Small talk at a company dinner",
    ],
  },
  {
    label: "Culture & holidays",
    topics: [
      "過年 greetings and red envelopes",
      "Visiting a temple and drawing a 籤",
      "Mid-Autumn barbecue with the neighbours",
      "KTV night: picking songs and ordering food",
      "Cheering at a baseball game",
      "Explaining Taiwan food to a visiting friend",
      "Hiking 步道 chat: gear, distance, weather",
    ],
  },
];

const ALL_TOPICS = SUGGESTIONS.flatMap((g) => g.topics);

export function TopicView({
  onStart,
  onExit,
}: {
  onStart: (packId: number, pack: Pack) => void;
  onExit: () => void;
}) {
  const [topic, setTopic] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "input" });
  const box = useRef<HTMLTextAreaElement>(null);

  function pick(t: string) {
    setTopic(t);
    box.current?.focus();
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function generate(t: string) {
    const chosen = t.trim();
    if (!chosen) return;
    setStage({ name: "writing" });
    try {
      const gen = await api<{ id: number; sentences: number; title: string }>(
        "/api/topic/generate",
        { method: "POST", body: JSON.stringify({ topic: chosen }) },
      );
      let remaining = Infinity;
      setStage({ name: "voicing", total: gen.sentences, remaining: gen.sentences, title: gen.title });
      while (remaining > 0) {
        const v = await api<{ remaining: number; status: string }>(`/api/pack/${gen.id}/voice`, {
          method: "POST",
          body: "{}",
        });
        remaining = v.remaining;
        setStage({ name: "voicing", total: gen.sentences, remaining, title: gen.title });
        if (v.status === "ready") break;
      }
      const meta = await api<{ id: number; rev: string }>(`/api/pack/${gen.id}`);
      const pack = await loadKit(gen.id, meta.rev);
      onStart(gen.id, pack);
    } catch (err) {
      setStage({ name: "error", message: err instanceof Error ? err.message : "failed" });
    }
  }

  if (stage.name === "writing" || stage.name === "voicing") {
    const voiced = stage.name === "voicing" ? stage.total - stage.remaining : 0;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
        <div className="mb-5 animate-pulse text-6xl">✍️</div>
        <h1 className="mb-2 text-2xl font-extrabold">
          {stage.name === "writing" ? "Writing your lesson…" : stage.title}
        </h1>
        <p className="mb-6 text-muted">
          {stage.name === "writing"
            ? "Claude is building exercises around your topic (30–90s)"
            : `Recording Taiwan-Mandarin audio · ${voiced}/${stage.total} sentences`}
        </p>
        <div className="h-3 w-64 overflow-hidden rounded-full bg-panel2">
          <div
            className="h-full rounded-full bg-gold transition-[width] duration-500"
            style={{
              width:
                stage.name === "writing"
                  ? "18%"
                  : `${20 + Math.round((80 * voiced) / Math.max(1, stage.total))}%`,
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-8 flex items-center gap-4">
        <button onClick={onExit} aria-label="Back" className="text-2xl text-muted hover:text-ink">
          ←
        </button>
        <h1 className="text-2xl font-extrabold">Topic of the day</h1>
      </header>

      <p className="mb-4 text-muted">
        Name any scenario — you'll get a one-off lesson with the vocabulary, patterns, and
        audio you'd need for it in Taiwan.
      </p>

      <textarea
        ref={box}
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void generate(topic);
          }
        }}
        placeholder='e.g. "Ordering at a burger restaurant"'
        rows={2}
        autoFocus
        className="mb-3 w-full resize-none rounded-2xl border-2 border-line bg-panel px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-gold"
      />
      <button
        onClick={() => void generate(topic)}
        disabled={!topic.trim()}
        className="btn3d mb-8 w-full rounded-2xl border-b-4 border-b-amber-700 bg-gold px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg disabled:opacity-40"
      >
        Build my lesson
      </button>

      {stage.name === "error" && (
        <p className="mb-6 rounded-xl border-2 border-red bg-redsoft px-4 py-3 text-sm">
          {stage.message}
        </p>
      )}

      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
          {ALL_TOPICS.length} ideas
        </h2>
        <button
          onClick={() => pick(ALL_TOPICS[Math.floor(Math.random() * ALL_TOPICS.length)]!)}
          className="rounded-full border-2 border-line bg-panel px-3.5 py-1.5 text-sm font-bold text-muted hover:border-gold hover:text-ink"
        >
          🎲 Surprise me
        </button>
      </div>

      <div className="flex flex-col gap-5 pb-6">
        {SUGGESTIONS.map((group) => (
          <section key={group.label}>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-gold/80">
              {group.label}
            </h3>
            <div className="flex flex-wrap gap-2">
              {group.topics.map((s) => (
                <button
                  key={s}
                  onClick={() => pick(s)}
                  className={`rounded-full border-2 px-3.5 py-1.5 text-sm hover:border-gold hover:text-ink ${
                    topic === s ? "border-gold bg-panel2 text-ink" : "border-line bg-panel text-muted"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
