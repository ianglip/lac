// The signed-in account: who it is, and the calls that change it.
import { create } from "zustand";
import { api, ApiError, clearToken } from "./api";

export type Me = { id: number; username: string; hasPassword: boolean; owner: boolean };

export const useAccount = create<{ me: Me | null }>(() => ({ me: null }));

/** The signed-in account, or null when signed out. */
export async function loadMe(): Promise<Me | null> {
  try {
    const me = await api<Me>("/api/auth/me");
    useAccount.setState({ me });
    return me;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

/** The server's error message, for showing under a form. */
export function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    try {
      const body = JSON.parse(err.message.replace(/^API \d+: /, "")) as { error?: string };
      if (body.error) return body.error;
    } catch {
      /* not JSON */
    }
  }
  return fallback;
}

export async function signIn(username: string, password: string): Promise<Me> {
  const me = await api<Me>("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
  useAccount.setState({ me });
  return me;
}

export async function signUp(username: string, password: string): Promise<Me> {
  const me = await api<Me>("/api/auth/signup", { method: "POST", body: JSON.stringify({ username, password }) });
  useAccount.setState({ me });
  return me;
}

export async function saveAccount(fields: { username: string; password: string; current?: string }): Promise<Me> {
  const me = await api<Me>("/api/auth/account", { method: "POST", body: JSON.stringify(fields) });
  useAccount.setState({ me });
  return me;
}

export async function signOut(): Promise<void> {
  await api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
  clearToken();
  useAccount.setState({ me: null });
  window.location.reload();
}
