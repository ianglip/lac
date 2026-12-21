import { describe, expect, test } from "vitest";
import { isAccepted } from "../shared/answers";

describe("accepted tile answers", () => {
  test("的 is optional before a close relation", () => {
    expect(isAccepted("他是我朋友", "他是我的朋友。")).toBe(true);
    expect(isAccepted("他是我的朋友。", "他是我朋友。")).toBe(true);
    expect(isAccepted("我們學校很大", "我們的學校很大。")).toBe(true);
    expect(isAccepted("她是我媽媽", "她是我的媽媽")).toBe(true);
  });
  test("but not before ordinary things", () => {
    expect(isAccepted("這是我書", "這是我的書。")).toBe(false);
  });
  test("the pronoun is not split (我們朋友 never becomes 我們的朋友 via 們)", () => {
    expect(isAccepted("他是我們的朋友", "他是我們朋友")).toBe(true);
    expect(isAccepted("他是我們朋友", "他是我們的朋友")).toBe(true);
    expect(isAccepted("他是我朋友", "他是我們的朋友")).toBe(false);
  });
  test("punctuation tiles never decide", () => {
    expect(isAccepted("我會說一點中文", "我會說一點中文。")).toBe(true);
  });
  test("wrong order stays wrong", () => {
    expect(isAccepted("我是他的朋友", "他是我的朋友")).toBe(false);
  });
  test("a time word may come before or after the subject", () => {
    expect(isAccepted("今天我去台北", "我今天去台北。")).toBe(true);
    expect(isAccepted("我明天要上班", "明天我要上班。")).toBe(true);
    expect(isAccepted("我去台北今天", "我今天去台北。")).toBe(false);
    expect(isAccepted("請問禮拜一你們有開嗎", "請問你們禮拜一有開嗎？")).toBe(true); // 請問 may stay in front
    expect(isAccepted("禮拜一你們有開嗎", "你們禮拜一有開嗎？")).toBe(true);
    expect(isAccepted("星期天我們去爬山", "我們星期天去爬山。")).toBe(true);
  });
  test("authored alternatives", () => {
    expect(isAccepted("台北我去過", "我去過台北。", ["台北我去過。"])).toBe(true);
  });
});
