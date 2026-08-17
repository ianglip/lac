// Course mode: a generated 12-unit Elementary skeleton; each lesson's pack is
// generated on demand (and prefetched by the client) with the same engine as
// topic-of-the-day.
import { callClaude, generateTopicPack } from "./generate";
import type { Env } from "./index";

export type CourseLesson = {
  title: string;
  focus: string;
  vocab: Array<{ trad: string; pinyin: string; gloss: string }>;
  packId?: number;
  done?: boolean;
};
export type CourseUnitData = {
  goal: string;
  grammar: string[];
  lessons: CourseLesson[];
};
export type CoursePos = { unit: number; lesson: number };

const skeletonPrompt = (
  ordStart: number,
  ordEnd: number,
  priorTitles: string[],
): string => `You are designing the spine of a Traditional-Chinese (Taiwan) course for one adult learner starting at Elementary level (≈TOCFL band 2: simple daily sentences, a few hundred characters). The full course is 12 units carrying them toward solid TOCFL band 3.

Design ONLY units ${ordStart} through ${ordEnd}, each themed on a real Taiwan-life scenario (transport, night markets, convenience stores, small talk, weather/typhoons, health, work, plans…). Difficulty progresses steadily across all 12 units, so pitch these accordingly. Don't re-teach absolute basics (我/你/好/謝謝-level).${
  priorTitles.length
    ? `\nUnits already designed (don't repeat their themes): ${priorTitles.join("; ")}`
    : ""
}

Every unit: a can-do goal, 2-3 grammar patterns, and exactly 3 lessons. Every lesson: a short title, its focus, and 6-8 target NEW vocabulary words (Taiwan usage and readings, tone-marked pinyin with syllables space-separated).

OUTPUT exactly this JSON, no prose, no fences (double-check it parses):
{"units":[{"ord":${ordStart},"title":"中文 · English","goal":"…","grammar":["…","…"],"lessons":[{"title":"…","focus":"…","vocab":[{"trad":"…","pinyin":"…","gloss":"…"},…]},…3]},…]}`;

type SkeletonUnit = {
  ord: number;
  title: string;
  goal: string;
  grammar: string[];
  lessons: CourseLesson[];
};

async function generateUnits(
  env: Env,
  ordStart: number,
  ordEnd: number,
  priorTitles: string[],
): Promise<SkeletonUnit[]> {
  const system = skeletonPrompt(ordStart, ordEnd, priorTitles);
  const parseUnits = (text: string): SkeletonUnit[] => {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    const parsed = JSON.parse(text.slice(start, end + 1)) as { units: SkeletonUnit[] };
    if (!Array.isArray(parsed.units) || parsed.units.length !== ordEnd - ordStart + 1) {
      throw new Error(`expected ${ordEnd - ordStart + 1} units, got ${parsed.units?.length ?? 0}`);
    }
    return parsed.units;
  };
  const first = await callClaude(env, system, "Design these units now.");
  try {
    return parseUnits(first);
  } catch (err) {
    const repaired = await callClaude(
      env,
      system,
      `Your previous output failed to parse: ${String(err).slice(0, 300)}\n\nPrevious output:\n${first.slice(0, 14000)}\n\nReturn the corrected complete JSON object only.`,
    );
    return parseUnits(repaired);
  }
}

export async function initCourse(env: Env): Promise<{ units: number }> {
  const existing = await env.DB.prepare("SELECT count(*) n FROM course_units").first<{ n: number }>();
  if ((existing?.n ?? 0) > 0) return { units: existing!.n };

  const firstHalf = await generateUnits(env, 1, 6, []);
  const secondHalf = await generateUnits(env, 7, 12, firstHalf.map((u) => u.title));
  const units = [...firstHalf, ...secondHalf];

  const stmts = units.map((u) =>
    env.DB.prepare("INSERT INTO course_units (ord, title, data) VALUES (?,?,?)").bind(
      u.ord,
      u.title,
      JSON.stringify({ goal: u.goal, grammar: u.grammar ?? [], lessons: u.lessons ?? [] }),
    ),
  );
  await env.DB.batch(stmts);
  return { units: units.length };
}

export async function getCourse(env: Env): Promise<{
  units: Array<{ id: number; ord: number; title: string } & CourseUnitData>;
  pos: CoursePos;
}> {
  const rows = await env.DB.prepare(
    "SELECT id, ord, title, data FROM course_units ORDER BY ord",
  ).all<{ id: number; ord: number; title: string; data: string }>();
  const units = rows.results.map((r) => ({
    id: r.id,
    ord: r.ord,
    title: r.title,
    ...(JSON.parse(r.data) as CourseUnitData),
  }));
  const posRow = await env.DB.prepare("SELECT value FROM settings WHERE key='course.pos'").first<{
    value: string;
  }>();
  const pos = posRow ? (JSON.parse(posRow.value) as CoursePos) : { unit: 1, lesson: 0 };
  return { units, pos };
}

async function loadUnit(env: Env, ord: number) {
  const row = await env.DB.prepare("SELECT id, ord, title, data FROM course_units WHERE ord=?")
    .bind(ord)
    .first<{ id: number; ord: number; title: string; data: string }>();
  if (!row) throw new Error(`unit ${ord} not found`);
  return { row, data: JSON.parse(row.data) as CourseUnitData };
}

export async function generateCourseLesson(
  env: Env,
  ord: number,
  lessonIdx: number,
): Promise<{ id: number; sentences: number; title: string; existing?: boolean }> {
  const { row, data } = await loadUnit(env, ord);
  const lesson = data.lessons[lessonIdx];
  if (!lesson) throw new Error(`unit ${ord} has no lesson ${lessonIdx}`);
  if (lesson.packId) {
    const pack = await env.DB.prepare("SELECT title, status FROM packs WHERE id=?")
      .bind(lesson.packId)
      .first<{ title: string; status: string }>();
    if (pack) return { id: lesson.packId, sentences: 0, title: pack.title, existing: true };
  }

  const vocabList = lesson.vocab.map((v) => `${v.trad} (${v.pinyin} — ${v.gloss})`).join("; ");
  const extra = `This is lesson ${lessonIdx + 1} of 3 in course unit ${ord}: "${row.title}" (unit goal: ${data.goal}).
Lesson focus: ${lesson.focus}. Unit grammar patterns: ${data.grammar.join("; ")}.
TARGET VOCABULARY — build the lesson around these words (they don't count against the new-word budget): ${vocabList}`;

  const result = await generateTopicPack(env, `${row.title} — ${lesson.title}`, {
    kind: "lesson",
    extra,
  });

  lesson.packId = result.id;
  await env.DB.prepare("UPDATE course_units SET data=? WHERE id=?")
    .bind(JSON.stringify(data), row.id)
    .run();
  return result;
}

export async function advanceCourse(
  env: Env,
  ord: number,
  lessonIdx: number,
): Promise<{ pos: CoursePos }> {
  const { row, data } = await loadUnit(env, ord);
  if (data.lessons[lessonIdx]) {
    data.lessons[lessonIdx]!.done = true;
    await env.DB.prepare("UPDATE course_units SET data=? WHERE id=?")
      .bind(JSON.stringify(data), row.id)
      .run();
  }
  const current = await getCoursePos(env);
  let pos = current;
  if (current.unit === ord && current.lesson === lessonIdx) {
    pos =
      lessonIdx + 1 < data.lessons.length
        ? { unit: ord, lesson: lessonIdx + 1 }
        : { unit: ord + 1, lesson: 0 };
    await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('course.pos', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
      .bind(JSON.stringify(pos))
      .run();
  }
  return { pos };
}

async function getCoursePos(env: Env): Promise<CoursePos> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='course.pos'").first<{
    value: string;
  }>();
  return row ? (JSON.parse(row.value) as CoursePos) : { unit: 1, lesson: 0 };
}
