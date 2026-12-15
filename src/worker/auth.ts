// Accounts: username + password, a session cookie per sign-in, progress per user.
//
// Ways in, checked in this order:
//  1. Authorization: Bearer <ACCESS_TOKEN> or the old lac_t cookie holding it — the
//     owner (user 1): authoring scripts and sign-ins from before accounts existed.
//  2. The lac_s session cookie, set by /api/auth/login, /api/auth/signup and the PIN.
// The old PIN signs in as the owner only until the owner has chosen a password.
import { Hono, type Context } from "hono";
import {
  hashPassword,
  MIN_PASSWORD,
  newSessionToken,
  safeEqual,
  sha256Hex,
  USERNAME_RE,
  verifyPassword,
} from "../../shared/auth";
import { OWNER_ID, type AppEnv, type Env } from "./env";

const LEGACY_COOKIE = "lac_t";
const SESSION_COOKIE = "lac_s";
const YEAR = 31536000;
const MAX_FAILS = 8;
const LOCK_SECONDS = 600;

/** Routes reachable without signing in. */
const PUBLIC = new Set(["/api/auth/status", "/api/auth/login", "/api/auth/signup", "/api/session/pin"]);

function cookie(c: Context, name: string): string {
  const raw = c.req.header("cookie") ?? "";
  const m = raw.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]!) : "";
}

function setCookie(c: Context, name: string, value: string, maxAge: number): void {
  const secure = new URL(c.req.url).protocol === "https:" ? "; Secure" : "";
  c.header("Set-Cookie", `${name}=${encodeURIComponent(value)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${maxAge}`, {
    append: true,
  });
}

/** Who is asking, or null. */
async function resolveUser(c: Context<AppEnv>): Promise<number | null> {
  const token = c.env.ACCESS_TOKEN;
  const bearer = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token && bearer && (await safeEqual(bearer, token))) return OWNER_ID;
  const legacy = cookie(c, LEGACY_COOKIE);
  if (token && legacy && (await safeEqual(legacy, token))) return OWNER_ID;
  const session = cookie(c, SESSION_COOKIE);
  if (!session) return null;
  const row = await c.env.DB.prepare("SELECT user_id FROM sessions WHERE token_hash = ?")
    .bind(await sha256Hex(session))
    .first<{ user_id: number }>();
  return row?.user_id ?? null;
}

export async function requireUser(c: Context<AppEnv>, next: () => Promise<void>) {
  if (PUBLIC.has(c.req.path)) return next();
  const uid = await resolveUser(c);
  if (uid === null) return c.json({ error: "unauthorized" }, 401);
  c.set("uid", uid);
  await next();
}

async function startSession(c: Context<AppEnv>, uid: number): Promise<void> {
  const { token, hash } = await newSessionToken();
  await c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)").bind(hash, uid).run();
  setCookie(c, SESSION_COOKIE, token, YEAR);
}

type UserRow = { id: number; username: string; pass_hash: string | null; fails: number; locked_until: number };

async function userBy(env: Env, field: "id" | "username", value: string | number): Promise<UserRow | null> {
  return env.DB.prepare(`SELECT id, username, pass_hash, fails, locked_until FROM users WHERE ${field} = ?`)
    .bind(value)
    .first<UserRow>();
}

const me = (u: UserRow) => ({ id: u.id, username: u.username, hasPassword: !!u.pass_hash, owner: u.id === OWNER_ID });

async function body(c: Context): Promise<{ username?: string; password?: string; current?: string; pin?: string }> {
  return ((await c.req.json().catch(() => null)) ?? {}) as Record<string, string>;
}

function checkNew(username: string | undefined, password: string | undefined): string | null {
  if (username !== undefined && !USERNAME_RE.test(username)) {
    return "Usernames are 2–24 letters, digits, dots, dashes or underscores.";
  }
  if (password !== undefined && password.length < MIN_PASSWORD) return `Passwords need at least ${MIN_PASSWORD} characters.`;
  return null;
}

export const auth = new Hono<AppEnv>();

/** What the sign-in screen should offer. */
auth.get("/status", async (c) => {
  const owner = await userBy(c.env, "id", OWNER_ID);
  return c.json({ pin: !!c.env.PIN && !!owner && !owner.pass_hash });
});

auth.post("/login", async (c) => {
  const { username, password } = await body(c);
  if (!username || !password) return c.json({ error: "Enter your username and password." }, 400);
  const user = await userBy(c.env, "username", username.trim());
  const now = Math.floor(Date.now() / 1000);
  if (user && user.locked_until > now) {
    return c.json({ error: "Too many wrong passwords. Try again in a few minutes.", retryIn: user.locked_until - now }, 429);
  }
  if (!user || !(await verifyPassword(password, user.pass_hash))) {
    if (user) {
      const fails = user.fails + 1;
      await c.env.DB.prepare("UPDATE users SET fails = ?, locked_until = ? WHERE id = ?")
        .bind(fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? now + LOCK_SECONDS : 0, user.id)
        .run();
    }
    return c.json({ error: "Wrong username or password." }, 401);
  }
  if (user.fails) await c.env.DB.prepare("UPDATE users SET fails = 0 WHERE id = ?").bind(user.id).run();
  await startSession(c, user.id);
  return c.json(me(user));
});

auth.post("/signup", async (c) => {
  const { username, password } = await body(c);
  const name = username?.trim();
  const bad = checkNew(name ?? "", password ?? "");
  if (bad) return c.json({ error: bad }, 400);
  if (await userBy(c.env, "username", name!)) return c.json({ error: "That username is taken." }, 409);
  const res = await c.env.DB.prepare("INSERT INTO users (username, pass_hash) VALUES (?, ?)")
    .bind(name, await hashPassword(password!))
    .run();
  const id = res.meta.last_row_id as number;
  await startSession(c, id);
  return c.json(me((await userBy(c.env, "id", id))!));
});

auth.get("/me", async (c) => {
  const user = await userBy(c.env, "id", c.get("uid"));
  if (!user) return c.json({ error: "unauthorized" }, 401);
  return c.json(me(user));
});

/** Choose or change your password (and username). Changing needs the current password. */
auth.post("/account", async (c) => {
  const user = await userBy(c.env, "id", c.get("uid"));
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const { username, password, current } = await body(c);
  const name = username?.trim() || user.username;
  const bad = checkNew(name, password ?? "");
  if (bad) return c.json({ error: bad }, 400);
  if (user.pass_hash && !(await verifyPassword(current ?? "", user.pass_hash))) {
    return c.json({ error: "Your current password is wrong." }, 401);
  }
  if (name.toLowerCase() !== user.username.toLowerCase() && (await userBy(c.env, "username", name))) {
    return c.json({ error: "That username is taken." }, 409);
  }
  await c.env.DB.prepare("UPDATE users SET username = ?, pass_hash = ?, fails = 0, locked_until = 0 WHERE id = ?")
    .bind(name, await hashPassword(password!), user.id)
    .run();
  // Signed in with the old token or PIN cookie: switch this browser to a real session.
  if (!cookie(c, SESSION_COOKIE)) await startSession(c, user.id);
  return c.json(me((await userBy(c.env, "id", user.id))!));
});

auth.post("/logout", async (c) => {
  const session = cookie(c, SESSION_COOKIE);
  if (session) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(session)).run();
  setCookie(c, SESSION_COOKIE, "", 0);
  setCookie(c, LEGACY_COOKIE, "", 0);
  return c.json({ ok: true });
});

// ---------- the owner's older ways in ----------

export const legacy = new Hono<AppEnv>();

// The PIN: owner only, and only until the owner has a password. 5 misses lock it for 10 minutes.
legacy.post("/pin", async (c) => {
  const owner = await userBy(c.env, "id", OWNER_ID);
  if (!c.env.PIN || !owner || owner.pass_hash) return c.json({ error: "pin login not available" }, 404);
  const guardRow = await c.env.DB.prepare("SELECT value FROM settings WHERE user_id = 0 AND key = 'pin.guard'").first<{
    value: string;
  }>();
  const guard = guardRow ? (JSON.parse(guardRow.value) as { fails: number; until: number }) : { fails: 0, until: 0 };
  const now = Math.floor(Date.now() / 1000);
  if (guard.until > now) return c.json({ error: "locked", retryIn: guard.until - now }, 429);
  const { pin } = await body(c);
  if (!pin || !(await safeEqual(pin, c.env.PIN))) {
    const fails = guard.fails + 1;
    const next = fails >= 5 ? { fails: 0, until: now + 600 } : { fails, until: 0 };
    await c.env.DB.prepare(
      "INSERT INTO settings (user_id, key, value) VALUES (0, 'pin.guard', ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
    )
      .bind(JSON.stringify(next))
      .run();
    return c.json({ error: "wrong pin" }, 401);
  }
  await c.env.DB.prepare("DELETE FROM settings WHERE user_id = 0 AND key = 'pin.guard'").run();
  await startSession(c, OWNER_ID);
  return c.json({ ok: true });
});

// The access token in a desktop browser: set the cookie so <audio> and <img> requests authenticate.
legacy.post("/", (c) => {
  if (c.get("uid") !== OWNER_ID) return c.json({ ok: true });
  setCookie(c, LEGACY_COOKIE, c.env.ACCESS_TOKEN, YEAR);
  return c.json({ ok: true });
});

legacy.delete("/", (c) => {
  setCookie(c, SESSION_COOKIE, "", 0);
  setCookie(c, LEGACY_COOKIE, "", 0);
  return c.json({ ok: true });
});
