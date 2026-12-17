// Who is on the other end of a GitHub token. The connector accepts exactly one person:
// ALLOWED_GITHUB_LOGIN and ALLOWED_GITHUB_ID must BOTH match (a login can be renamed and
// re-registered by someone else; the numeric id cannot).

import { sha256 } from "./crypto.js";

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface GithubUser { login: string; id: number }

export const GITHUB_API = "https://api.github.com";
export const UA = "harold-connector";

export async function fetchGithubUser(ghToken: string, fetchImpl: FetchLike = fetch): Promise<GithubUser | null> {
  const r = await fetchImpl(`${GITHUB_API}/user`, {
    headers: { Authorization: `Bearer ${ghToken}`, Accept: "application/vnd.github+json", "User-Agent": UA, "X-GitHub-Api-Version": "2022-11-28" },
  });
  if (!r.ok) return null;
  const u = (await r.json()) as { login?: unknown; id?: unknown };
  if (typeof u.login !== "string" || typeof u.id !== "number") return null;
  return { login: u.login, id: u.id };
}

/** A GitHub identity check with three outcomes, so a passing GitHub outage is never mistaken for a
 *  revoked token: "ok" (who the token belongs to), "denied" (GitHub rejected the token: 401, or a 4xx
 *  that is not a rate limit) and "unavailable" (network error, 5xx, 429, rate-limited 403, odd body). */
export type GithubCheck = { kind: "ok"; user: GithubUser } | { kind: "denied"; status: number } | { kind: "unavailable"; reason: string };

export async function checkGithubToken(ghToken: string, fetchImpl: FetchLike = fetch): Promise<GithubCheck> {
  let r: Response;
  try {
    r = await fetchImpl(`${GITHUB_API}/user`, {
      headers: { Authorization: `Bearer ${ghToken}`, Accept: "application/vnd.github+json", "User-Agent": UA, "X-GitHub-Api-Version": "2022-11-28" },
    });
  } catch (e) { return { kind: "unavailable", reason: `network: ${(e as Error)?.message || e}` }; }
  if (r.ok) {
    const u = (await r.json().catch(() => ({}))) as { login?: unknown; id?: unknown };
    if (typeof u.login !== "string" || typeof u.id !== "number") return { kind: "unavailable", reason: "unexpected /user body" };
    return { kind: "ok", user: { login: u.login, id: u.id } };
  }
  const rateLimited = r.status === 429 || (r.status === 403 && (r.headers.get("x-ratelimit-remaining") === "0" || r.headers.has("retry-after")));
  if (r.status >= 500 || rateLimited) return { kind: "unavailable", reason: `GitHub ${r.status}` };
  return { kind: "denied", status: r.status };
}

export function isAllowedUser(u: GithubUser | null, allowedLogin: string, allowedId: number): boolean {
  if (!u) return false;
  return u.login.toLowerCase() === allowedLogin.toLowerCase() && u.id === allowedId;
}

// One identity check per access token, remembered for the life of this function instance.
// Fluid compute reuses instances, so this is usually one GitHub call per token per instance.
const checked = new Map<string, { ok: boolean; until: number }>();

export async function checkTokenIdentityOnce(
  accessToken: string, ghToken: string, allowedLogin: string, allowedId: number, expSec: number, fetchImpl: FetchLike = fetch,
): Promise<boolean> {
  const k = sha256(accessToken);
  const now = Date.now();
  const hit = checked.get(k);
  if (hit && hit.until > now) return hit.ok;
  const res = await checkGithubToken(ghToken, fetchImpl);
  if (res.kind === "unavailable") {
    // The access token is sealed under TOKEN_KEY, unexpired, and its identity was checked when it was
    // issued; GitHub being briefly unreachable is no reason to sign the client out. Accept it, and check
    // again in a minute.
    console.warn(`[auth] GitHub identity check unavailable (${res.reason}); accepting the sealed token for now`);
    checked.set(k, { ok: true, until: now + 60_000 });
    return true;
  }
  const ok = res.kind === "ok" && isAllowedUser(res.user, allowedLogin, allowedId);
  if (!ok) console.warn(`[auth] access token refused: ${res.kind === "denied" ? `GitHub answered ${res.status}` : "not the allowed GitHub account"}`);
  // A refusal is only cached briefly.
  checked.set(k, { ok, until: ok ? expSec * 1000 : now + 30_000 });
  if (checked.size > 500) for (const [key, v] of checked) if (v.until <= now) checked.delete(key);
  return ok;
}

export function _resetIdentityCache() { checked.clear(); }
