// Worker bindings, shared by the core routes and every mode.
import type { Context } from "hono";

export type Env = {
  DB: D1Database;
  AUDIO: R2Bucket; // audio clips, hanzi stroke data and ancient-form glyphs
  ASSETS: Fetcher;
  /** The owner's API token (authoring scripts, older sign-ins): acts as user 1. */
  ACCESS_TOKEN: string;
  /** The owner's old mobile PIN: signs in as user 1 until that account has a password. */
  PIN?: string;
};

/** Hono typing for every app and sub-app: the signed-in user's id is set by the auth middleware. */
export type AppEnv = { Bindings: Env; Variables: { uid: number } };

/** Bindings plus the signed-in user. Anything that reads or writes progress takes this. */
export type UEnv = Env & { uid: number };

/** The user-scoped env for a request (a fresh object: the bindings object is shared across requests). */
export const ue = (c: Context<AppEnv>): UEnv => ({ ...c.env, uid: c.get("uid") });

/** The account that owns the progress made before accounts existed. */
export const OWNER_ID = 1;
