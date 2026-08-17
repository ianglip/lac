// Types shared between the worker API and the web client.

export type Health = {
  ok: boolean;
  service: "lac";
  now: string;
};
