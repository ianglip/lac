// Worker bindings, shared by the core routes and every mode.
export type Env = {
  DB: D1Database;
  AUDIO: R2Bucket; // audio clips, hanzi stroke data and ancient-form glyphs
  ASSETS: Fetcher;
  ACCESS_TOKEN: string;
  PIN?: string; // short mobile login PIN (worker secret); exchanges for the session cookie
};
