import { expect, test } from "vitest";
import {
  numberedToMarked,
  numberedWordToMarked,
  pinyinToZhuyin,
} from "../shared/pinyin";

test("pinyinToZhuyin — core syllable coverage", () => {
  const cases: Array<[string, string]> = [
    ["xue2 xiao4", "ㄒㄩㄝˊ ㄒㄧㄠˋ"], // 學校
    ["le4 se4", "ㄌㄜˋ ㄙㄜˋ"], // 垃圾 (Taiwan)
    ["zhi1", "ㄓ"],
    ["chi1", "ㄔ"],
    ["shi4", "ㄕˋ"],
    ["ri4", "ㄖˋ"],
    ["zi5", "˙ㄗ"],
    ["nu:3", "ㄋㄩˇ"], // 女 CC-CEDICT style
    ["nv3", "ㄋㄩˇ"],
    ["lu:e4", "ㄌㄩㄝˋ"],
    ["jun1", "ㄐㄩㄣ"],
    ["qu4", "ㄑㄩˋ"],
    ["xiong2", "ㄒㄩㄥˊ"],
    ["er2", "ㄦˊ"],
    ["de5", "˙ㄉㄜ"],
    ["wo3", "ㄨㄛˇ"],
    ["you3", "ㄧㄡˇ"],
    ["wen4", "ㄨㄣˋ"],
    ["weng1", "ㄨㄥ"],
    ["yong4", "ㄩㄥˋ"],
    ["liu2", "ㄌㄧㄡˊ"],
    ["gui4", "ㄍㄨㄟˋ"],
    ["lun2", "ㄌㄨㄣˊ"],
    ["ying1", "ㄧㄥ"],
    ["yuan2", "ㄩㄢˊ"],
    ["hong2", "ㄏㄨㄥˊ"],
    ["cong2", "ㄘㄨㄥˊ"],
    ["Tai2 wan1", "ㄊㄞˊ ㄨㄢ"], // capitals fine
  ];
  for (const [pinyin, zhuyin] of cases) {
    expect(pinyinToZhuyin(pinyin), pinyin).toBe(zhuyin);
  }
});

test("pinyinToZhuyin — tone-marked input", () => {
  expect(pinyinToZhuyin("xué xiào")).toBe("ㄒㄩㄝˊ ㄒㄧㄠˋ");
  expect(pinyinToZhuyin("lǜ")).toBe("ㄌㄩˋ");
  expect(pinyinToZhuyin("ér")).toBe("ㄦˊ");
  expect(pinyinToZhuyin("nǐ hǎo")).toBe("ㄋㄧˇ ㄏㄠˇ");
});

test("pinyinToZhuyin — rejects garbage", () => {
  expect(pinyinToZhuyin("xyz9")).toBeNull();
  expect(pinyinToZhuyin("")).toBeNull();
  expect(pinyinToZhuyin("q7")).toBeNull();
});

test("numberedToMarked — tone placement rules", () => {
  const cases: Array<[string, string]> = [
    ["xue2", "xué"],
    ["xiao4", "xiào"],
    ["liu2", "liú"], // iu: mark the u
    ["gui4", "guì"], // ui: mark the i
    ["hao3", "hǎo"],
    ["lu:4", "lǜ"],
    ["men5", "men"], // neutral: no mark
    ["Tai2", "Tái"], // capital preserved
    ["er2", "ér"],
    ["you3", "yǒu"],
  ];
  for (const [num, marked] of cases) {
    expect(numberedToMarked(num), num).toBe(marked);
  }
});

test("segmentMarkedPinyin / anyPinyinToZhuyin — unspaced marked input", async () => {
  const { segmentMarkedPinyin, anyPinyinToZhuyin, normalizePinyin } = await import(
    "../shared/pinyin"
  );
  expect(segmentMarkedPinyin("zhāojí")).toEqual(["zhāo", "jí"]);
  expect(segmentMarkedPinyin("bùfen")).toEqual(["bù", "fen"]);
  expect(segmentMarkedPinyin("shuōqilai")).toEqual(["shuō", "qi", "lai"]);
  expect(segmentMarkedPinyin("xiān")).toEqual(["xiān"]);
  expect(anyPinyinToZhuyin("zhāojí")).toBe("ㄓㄠ ㄐㄧˊ");
  expect(anyPinyinToZhuyin("yō")).toBe("ㄧㄛ");
  expect(normalizePinyin("zhāojí")).toBe("zhāo jí");
  expect(normalizePinyin("xue2xiao4")).toBe("xué xiào"); // unspaced numbered (CEDICT Taiwan pr. style)
  expect(normalizePinyin("xue2 xiao4")).toBe("xué xiào");
  expect(pinyinToZhuyin("zhao1ji2")).toBe("ㄓㄠ ㄐㄧˊ");
});

test("numberedWordToMarked — whole words", () => {
  expect(numberedWordToMarked("xue2 xiao4")).toBe("xué xiào");
  expect(numberedWordToMarked("Tai2 wan1")).toBe("Tái wān");
});
