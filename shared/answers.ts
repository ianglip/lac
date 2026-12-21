// Other correct ways to write a sentence the learner assembles from tiles.
//
// 的 is optional between a personal pronoun and a close relation or an
// institution one belongs to: 我朋友 = 我的朋友, 我們學校 = 我們的學校, 他家 = 他的家.
// A tile answer with or without it is right. A time word may come before or
// after the subject (我今天去 = 今天我去). Punctuation tiles never decide an answer.

const PRONOUNS = ["我們", "你們", "妳們", "他們", "她們", "我", "你", "妳", "您", "他", "她"];
const CLOSE = [
  "男朋友", "女朋友", "朋友", "家人", "家", "爸爸", "媽媽", "爸媽", "父母", "哥哥", "姐姐", "姊姊",
  "弟弟", "妹妹", "兒子", "女兒", "孩子", "爺爺", "奶奶", "外公", "外婆", "太太", "先生", "老公",
  "老婆", "老師", "同學", "同事", "老闆", "學校", "公司", "國家",
];

const TIME = [
  "今天", "明天", "昨天", "後天", "前天", "現在", "每天", "早上", "上午", "中午", "下午", "晚上",
  "今年", "明年", "去年", "這個週末", "週末", "這個星期", "下個星期", "上個星期", "下個月", "上個月",
  "以後", "以前", "剛才", "等一下",
  "這個禮拜", "下個禮拜", "上個禮拜",
  ...["一", "二", "三", "四", "五", "六", "天", "日"].flatMap((d) => [`禮拜${d}`, `星期${d}`]),
];

const PUNCT = /[\s。，、？！；：「」『』（）.,?!;:"'()…]/g;
export const stripPunct = (s: string): string => s.replace(PUNCT, "");

function deVariants(s: string): string[] {
  const out = new Set<string>();
  for (const p of PRONOUNS) {
    for (const n of CLOSE) {
      if (s.includes(`${p}的${n}`)) out.add(s.split(`${p}的${n}`).join(`${p}${n}`));
      // Add 的 only where the pronoun is not the tail of a longer one (我們朋友 ≠ 們的朋友).
      const bare = `${p}${n}`;
      let at = s.indexOf(bare);
      while (at >= 0) {
        const longer = PRONOUNS.some((q) => q.length > p.length && q.endsWith(p) && s.slice(at - (q.length - p.length), at + p.length) === q);
        if (!longer) out.add(`${s.slice(0, at)}${p}的${n}${s.slice(at + bare.length)}`);
        at = s.indexOf(bare, at + 1);
      }
    }
  }
  return [...out];
}

/** What may stand before the subject without changing the rule: 請問你們禮拜一… ⇄ 請問禮拜一你們… */
const OPENERS = ["請問", "不好意思", "老闆", ""];

/** Swap a leading subject and time word: 我今天… ⇄ 今天我… */
function timeVariants(s: string): string[] {
  for (const o of OPENERS) {
    if (!s.startsWith(o)) continue;
    const rest = s.slice(o.length);
    for (const p of PRONOUNS) {
      for (const t of TIME) {
        if (rest.startsWith(p + t)) return [o + t + p + rest.slice(p.length + t.length)];
        if (rest.startsWith(t + p)) return [o + p + t + rest.slice(p.length + t.length)];
      }
    }
  }
  return [];
}

/** Every accepted form of `answer` (plus any authored alternatives), punctuation stripped. */
export function acceptedAnswers(answer: string, extra: readonly string[] = []): Set<string> {
  const out = new Set<string>();
  for (const a of [answer, ...extra]) {
    const s = stripPunct(a);
    for (const t of [s, ...timeVariants(s)]) {
      out.add(t);
      for (const v of deVariants(t)) out.add(v);
    }
  }
  return out;
}

export function isAccepted(given: string, answer: string, extra: readonly string[] = []): boolean {
  return acceptedAnswers(answer, extra).has(stripPunct(given));
}
