import { expect, test } from "vitest";
import { hashPassword, newSessionToken, safeEqual, sha256Hex, verifyPassword } from "../shared/auth";

test("passwords: hash then verify; wrong password or a mangled hash fails", async () => {
  const h = await hashPassword("correct horse");
  expect(h).toMatch(/^pbkdf2-sha256\$100000\$/);
  expect(await verifyPassword("correct horse", h)).toBe(true);
  expect(await verifyPassword("correct hors", h)).toBe(false);
  expect(await verifyPassword("correct horse", null)).toBe(false);
  expect(await verifyPassword("correct horse", "plain")).toBe(false);
  expect(await hashPassword("correct horse")).not.toBe(h); // salted
});

test("session tokens are random and stored only as a hash", async () => {
  const a = await newSessionToken();
  const b = await newSessionToken();
  expect(a.token).not.toBe(b.token);
  expect(a.hash).toBe(await sha256Hex(a.token));
  expect(a.token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
});

test("safeEqual matches identical tokens", async () => {
  expect(await safeEqual("abc123", "abc123")).toBe(true);
});

test("safeEqual rejects different tokens", async () => {
  expect(await safeEqual("abc123", "abc124")).toBe(false);
  expect(await safeEqual("", "abc124")).toBe(false);
  expect(await safeEqual("short", "a-much-longer-token")).toBe(false);
});
