// GitHub App mode: the connector acts on the Harold repository as the owner's own GitHub App.
//
// A new Harold is deployed from the starter by Vercel's Deploy button. Its first-run setup page (src/setup.ts) has the
// owner register a private GitHub App from a manifest; this file holds the GitHub side of that:
//   - the app manifest, and the conversion of GitHub's one-time code into the app's credentials;
//   - the owner check: an app is accepted only when its owner is the owner of the repository the deployment was built
//     from (VERCEL_GIT_REPO_OWNER), so nobody else can claim a fresh deployment;
//   - the app's JWT (RS256, signed with its private key) and installation tokens scoped to the Harold repository, which
//     are what every repository read and write uses in this mode. GitHub App user tokens expire after 8 hours, so the
//     connector never depends on them for repository access: they are only used once, at sign-in, to learn who signed in.

import { createSign } from "node:crypto";
import { GITHUB_API, UA, type FetchLike } from "./identity.js";

export interface AppCredentials {
  appId: number;
  slug: string;
  clientId: string;
  clientSecret: string;
  /** PEM. Never logged, never written to the repository. */
  privateKey: string;
}

const API_HEADERS = { Accept: "application/vnd.github+json", "User-Agent": UA, "X-GitHub-Api-Version": "2022-11-28" };

export class AppError extends Error {
  constructor(public code: "owner_mismatch" | "conversion_failed" | "not_installed" | "github_error", message: string) { super(message); }
}

// ───────────── the manifest ─────────────

/** GitHub limits an app's name to 34 characters and requires it to be unique across GitHub. */
export function appName(owner: string, suffix: string): string {
  const tail = `-${suffix}`;
  const base = `Harold ${owner}`.replace(/[^A-Za-z0-9 _-]/g, "").slice(0, 34 - tail.length).trim();
  return `${base}${tail}`;
}

export interface Manifest {
  name: string; url: string; redirect_url: string; callback_urls: string[]; setup_url: string; description: string;
  public: false; request_oauth_on_install: false; setup_on_update: true;
  hook_attributes: { url: string; active: false };
  default_permissions: Record<string, "read" | "write">; default_events: string[];
}

/** The app every Harold registers for itself: private, no webhook, access to repository contents only. */
export function buildManifest(origin: string, owner: string, suffix: string): Manifest {
  return {
    name: appName(owner, suffix),
    url: origin,
    description: `Harold's connector for ${owner}: reads and writes the Harold repository. Created by Harold's setup page.`,
    redirect_url: `${origin}/setup/created`,
    callback_urls: [`${origin}/github/callback`],
    setup_url: `${origin}/setup/installed`,
    setup_on_update: true,
    public: false,
    request_oauth_on_install: false,
    // No webhook: GitHub asks for a URL, and the hook stays inactive so nothing is ever delivered.
    hook_attributes: { url: `${origin}/github/webhook`, active: false },
    // contents: the files, commits, refs and tarballs the tools use. metadata: read is required of every app.
    default_permissions: { contents: "write", metadata: "read" },
    default_events: [],
  };
}

/** Where the manifest form posts: a personal account's settings, or an organization's. */
export function manifestPostUrl(owner: string, ownerIsOrg: boolean, state: string): string {
  const base = ownerIsOrg ? `https://github.com/organizations/${encodeURIComponent(owner)}/settings/apps/new` : "https://github.com/settings/apps/new";
  return `${base}?state=${encodeURIComponent(state)}`;
}

// ───────────── the conversion ─────────────

export interface Conversion extends AppCredentials { owner: { login: string; id: number; type: string }; htmlUrl: string; name: string }

/** POST /app-manifests/{code}/conversions: GitHub's one-time code (valid one hour) for the new app's credentials. */
export async function convertManifestCode(code: string, fetchImpl: FetchLike): Promise<Conversion> {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(code)) throw new AppError("conversion_failed", "GitHub's code is missing or malformed");
  let r: Response;
  try { r = await fetchImpl(`${GITHUB_API}/app-manifests/${code}/conversions`, { method: "POST", headers: API_HEADERS }); }
  catch (e) { throw new AppError("conversion_failed", `GitHub could not be reached: ${(e as Error).message}`); }
  if (!r.ok) throw new AppError("conversion_failed", `GitHub refused the code (HTTP ${r.status}); it may have expired or been used already`);
  const j = (await r.json().catch(() => ({}))) as Record<string, any>;
  const owner = j.owner as Record<string, unknown> | undefined;
  if (typeof j.id !== "number" || typeof j.slug !== "string" || typeof j.client_id !== "string" || typeof j.client_secret !== "string"
    || typeof j.pem !== "string" || !owner || typeof owner.login !== "string" || typeof owner.id !== "number") {
    throw new AppError("conversion_failed", "GitHub's answer was missing the app's details");
  }
  return {
    appId: j.id, slug: j.slug, clientId: j.client_id, clientSecret: j.client_secret, privateKey: j.pem,
    owner: { login: owner.login, id: owner.id, type: String(owner.type || "User") },
    htmlUrl: typeof j.html_url === "string" ? j.html_url : `https://github.com/apps/${j.slug}`, name: typeof j.name === "string" ? j.name : j.slug,
  };
}

/** The owner check: the new app must belong to the account that owns the Harold repository. */
export function checkAppOwner(conv: Pick<Conversion, "owner">, repoOwner: string): void {
  if (!repoOwner || conv.owner.login.toLowerCase() !== repoOwner.toLowerCase()) {
    throw new AppError("owner_mismatch", `This app belongs to ${conv.owner.login}, but this Harold belongs to ${repoOwner || "(unknown)"}. Only the owner of the Harold repository can set it up.`);
  }
  if (conv.owner.type !== "User") {
    throw new AppError("owner_mismatch", "Harold must live in a personal GitHub account, not an organization: sign-in accepts one person.");
  }
}

// ───────────── JWT and installation tokens ─────────────

/** The app's JWT (RS256, 9 minutes, issued a minute in the past for clock drift), as GitHub documents. */
export function appJwt(appId: number | string, privateKey: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = b64({ alg: "RS256", typ: "JWT" });
  const body = b64({ iat: nowSec - 60, exp: nowSec + 540, iss: String(appId) });
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(privateKey).toString("base64url");
  return `${head}.${body}.${sig}`;
}

/** The installation of the app on the Harold repository, found with the app's JWT. Throws not_installed when there is none. */
export async function findInstallation(creds: AppCredentials, repo: string, fetchImpl: FetchLike): Promise<{ id: number; account: { login: string; id: number } }> {
  const r = await fetchImpl(`${GITHUB_API}/repos/${repo}/installation`, { headers: { ...API_HEADERS, Authorization: `Bearer ${appJwt(creds.appId, creds.privateKey)}` } });
  if (r.status === 404) throw new AppError("not_installed", `The app is not installed on ${repo}`);
  if (!r.ok) throw new AppError("github_error", `GitHub answered ${r.status} looking up the app's installation`);
  const j = (await r.json()) as { id?: unknown; account?: { login?: unknown; id?: unknown } };
  if (typeof j.id !== "number" || typeof j.account?.login !== "string" || typeof j.account?.id !== "number") throw new AppError("github_error", "Unexpected installation answer from GitHub");
  return { id: j.id, account: { login: j.account.login, id: j.account.id } };
}

const tokens = new Map<string, { token: string; until: number }>();

/**
 * An installation token for the Harold repository only, with contents:write and metadata:read. GitHub issues them for
 * an hour; this instance reuses one until five minutes before it expires.
 */
// Calls that need a token at the same moment (parallel reads) share one request instead of each minting a token.
const minting = new Map<string, Promise<string>>();

export async function installationToken(creds: AppCredentials, installationId: number, repo: string, fetchImpl: FetchLike, now = Date.now()): Promise<string> {
  const key = `${creds.appId}:${installationId}:${repo}`;
  const hit = tokens.get(key);
  if (hit && hit.until > now) return hit.token;
  const pending = minting.get(key);
  if (pending) return pending;
  const p = mintInstallationToken(creds, installationId, repo, fetchImpl, now, key).finally(() => minting.delete(key));
  minting.set(key, p);
  return p;
}

async function mintInstallationToken(creds: AppCredentials, installationId: number, repo: string, fetchImpl: FetchLike, now: number, key: string): Promise<string> {
  const name = repo.split("/")[1];
  const r = await fetchImpl(`${GITHUB_API}/app/installations/${installationId}/access_tokens`, {
    method: "POST",
    headers: { ...API_HEADERS, Authorization: `Bearer ${appJwt(creds.appId, creds.privateKey, Math.floor(now / 1000))}`, "Content-Type": "application/json" },
    body: JSON.stringify({ repositories: [name], permissions: { contents: "write", metadata: "read" } }),
  });
  if (!r.ok) {
    tokens.delete(key);
    throw new AppError(r.status === 404 ? "not_installed" : "github_error", `GitHub refused an installation token (HTTP ${r.status})`);
  }
  const j = (await r.json()) as { token?: unknown; expires_at?: unknown };
  if (typeof j.token !== "string") throw new AppError("github_error", "GitHub's installation token answer had no token");
  const exp = typeof j.expires_at === "string" ? Date.parse(j.expires_at) : now + 3600_000;
  tokens.set(key, { token: j.token, until: (Number.isFinite(exp) ? exp : now + 3600_000) - 5 * 60_000 });
  return j.token;
}

export function _resetInstallationTokens() { tokens.clear(); minting.clear(); }

/** Revoke a GitHub App user token once it has served its one purpose (learning who signed in). Best effort. */
export async function revokeUserToken(creds: Pick<AppCredentials, "clientId" | "clientSecret">, userToken: string, fetchImpl: FetchLike): Promise<void> {
  const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
  await fetchImpl(`${GITHUB_API}/applications/${creds.clientId}/token`, {
    method: "DELETE",
    headers: { ...API_HEADERS, Authorization: `Basic ${basic}`, "Content-Type": "application/json" },
    body: JSON.stringify({ access_token: userToken }),
  });
}
