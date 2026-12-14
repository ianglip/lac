import { expect, test } from "vitest";
import { isMandarinLang, isTaiwanLang } from "../web/src/voice";

// Lang tags as real engines report them. Android tags every Traditional-script
// voice "Hant", so script must never decide what counts as Taiwan.
test("Taiwan voices are recognised across engines", () => {
  for (const lang of ["zh-TW", "zh_TW", "zh_TW_#Hant", "cmn-Hant-TW"]) {
    expect(isTaiwanLang(lang), lang).toBe(true);
    expect(isMandarinLang(lang), lang).toBe(true);
  }
  for (const lang of ["zh_HK_#Hant", "zh_MO_#Hant", "zh_MY_#Hant", "zh-CN", "zh_CN_#Hans"]) {
    expect(isTaiwanLang(lang), lang).toBe(false);
  }
});

test("Cantonese-speaking voices are never offered as Mandarin", () => {
  for (const lang of ["yue_HK_#Hant", "zh-HK", "zh_HK_#Hans", "zh_HK_#Hant", "zh_MO_#Hant", "yue-Hant-HK", "ja-JP"]) {
    expect(isMandarinLang(lang), lang).toBe(false);
  }
  for (const lang of ["zh-CN", "zh_SG_#Hans", "cmn-Hans-CN"]) expect(isMandarinLang(lang), lang).toBe(true);
});
