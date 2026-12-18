// Which mode this deployment runs in, and (in GitHub App mode) where its settings live.
//
//   "oauth-app"   Legacy, kept for the original deployment: an OAuth App and environment variables (GITHUB_CLIENT_ID,
//                 TOKEN_KEY, ...). Chosen whenever GITHUB_CLIENT_ID is set, so an existing deployment keeps working
//                 exactly as before. Not documented for new users: its `repo` scope reaches every repository.
//   "github-app"  A deployment made by the Deploy button: no environment variables typed by anyone. Its GitHub App's
//                 credentials and its TOKEN_KEY are written once, by the first-run setup page, to the deployment's
//                 private Vercel Blob store (never to the repository, never to a log), and cached in memory.
// HAROLD_MODE=oauth-app|github-app overrides the choice.

import { randomBytes } from "node:crypto";
import type { AppCredentials } from "./ghapp.js";

export type Mode = "oauth-app" | "github-app";

export function deploymentMode(): Mode {
  const forced = (process.env.HAROLD_MODE || "").trim();
  if (forced === "oauth-app" || forced === "github-app") return forced;
  return (process.env.GITHUB_CLIENT_ID || "").trim() ? "oauth-app" : "github-app";
}

/** Everything setup stores. Written once when the app is claimed, then again when the installation is confirmed. */
export interface AppConfig extends AppCredentials {
  version: 1;
  /** 64 hex characters: seals every OAuth artefact, exactly as TOKEN_KEY does in OAuth App mode. */
  tokenKey: string;
  owner: { login: string; id: number; name?: string };
  /** The repository the deployment was built from, owner/name. */
  repo: string;
  installationId?: number;
  claimedAt: string;
  installedAt?: string;
}

export interface ConfigStore {
  read(): Promise<{ config: AppConfig; etag: string } | null>;
  /** Create the config only if none exists. Returns false when one already does (someone claimed it first). */
  create(c: AppConfig): Promise<boolean>;
  /** Replace the config only if it is still at `etag`. Returns false on a lost race. */
  replace(c: AppConfig, etag: string): Promise<boolean>;
}

const PATHNAME = "harold/connector-config.json";

/** The deployment's private Vercel Blob store (BLOB_READ_WRITE_TOKEN, or Vercel's OIDC with BLOB_STORE_ID). */
export function blobStore(): ConfigStore {
  const sdk = () => import("@vercel/blob");
  const body = (c: AppConfig) => JSON.stringify(c);
  const common = { access: "private" as const, addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60 };
  const isConflict = (e: unknown) => /precondition|already exists|exists|412|409/i.test(String((e as Error)?.message || e));
  return {
    async read() {
      const { get } = await sdk();
      const r = await get(PATHNAME, { access: "private", useCache: false });
      if (!r || r.statusCode !== 200 || !r.stream) return null;
      const text = await new Response(r.stream).text();
      return { config: JSON.parse(text) as AppConfig, etag: r.blob.etag };
    },
    async create(c) {
      const { put } = await sdk();
      try { await put(PATHNAME, body(c), { ...common, allowOverwrite: false }); return true; }
      catch (e) {
        if (isConflict(e)) return false;
        // Whatever the error's wording, a config that now exists means someone else's write won.
        if (await this.read().catch(() => null)) return false;
        throw e;
      }
    },
    async replace(c, etag) {
      const { put } = await sdk();
      try { await put(PATHNAME, body(c), { ...common, allowOverwrite: true, ifMatch: etag }); return true; }
      catch (e) { if (isConflict(e)) return false; throw e; }
    },
  };
}

/** For tests and local runs: a store in memory. */
export function memoryStore(initial: AppConfig | null = null): ConfigStore & { current: AppConfig | null } {
  let n = 0;
  const s = {
    current: initial,
    etag: initial ? `e${++n}` : "",
    async read() { return s.current ? { config: structuredClone(s.current), etag: s.etag } : null; },
    async create(c: AppConfig) { if (s.current) return false; s.current = structuredClone(c); s.etag = `e${++n}`; return true; },
    async replace(c: AppConfig, etag: string) { if (!s.current || etag !== s.etag) return false; s.current = structuredClone(c); s.etag = `e${++n}`; return true; },
  };
  return s;
}

let store: ConfigStore | null = null;
export function configStore(): ConfigStore { return store || (store = blobStore()); }
export function setConfigStore(s: ConfigStore | null) { store = s; cache = null; }

// One read of the store per instance once setup is complete; while it is incomplete, re-read at most every few seconds
// so a second instance notices the setup another one just finished.
let cache: { config: AppConfig | null; etag: string; until: number } | null = null;

export async function loadAppConfig(force = false): Promise<{ config: AppConfig; etag: string } | null> {
  const now = Date.now();
  if (!force && cache && cache.until > now) return cache.config ? { config: cache.config, etag: cache.etag } : null;
  const r = await configStore().read();
  const complete = !!r?.config.installationId;
  cache = { config: r?.config || null, etag: r?.etag || "", until: complete ? Number.POSITIVE_INFINITY : now + 5_000 };
  return r;
}

/** The config this instance last loaded (null before setup, or before the first load). Synchronous, for config(). */
export function cachedAppConfig(): AppConfig | null { return cache?.config || null; }

export function _setCachedAppConfig(c: AppConfig | null) { cache = { config: c, etag: "test", until: Number.POSITIVE_INFINITY }; }
export function _resetAppConfigCache() { cache = null; }

export function newTokenKey(): string { return randomBytes(32).toString("hex"); }

// ───────────── what the deployment knows about itself ─────────────

/** owner/name of the Harold repository: HAROLD_REPO, else the repository Vercel built the deployment from. */
export function deployedRepo(): string {
  const explicit = (process.env.HAROLD_REPO || "").trim();
  if (explicit) return explicit;
  const o = (process.env.VERCEL_GIT_REPO_OWNER || "").trim(), s = (process.env.VERCEL_GIT_REPO_SLUG || "").trim();
  return o && s ? `${o}/${s}` : "";
}

/** The account that owns the Harold repository: the only one that may claim this deployment and sign in to it. */
export function deployedRepoOwner(): string {
  return (process.env.VERCEL_GIT_REPO_OWNER || "").trim() || deployedRepo().split("/")[0] || "";
}

/** The connector's public address: PUBLIC_BASE_URL, else the project's production domain, else this deployment's own. */
export function deployedBaseUrl(requestUrl?: string): string {
  const explicit = (process.env.PUBLIC_BASE_URL || "").trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const prod = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  if (prod) return `https://${prod.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  const v = (process.env.VERCEL_URL || "").trim();
  if (v) return `https://${v}`;
  return requestUrl ? new URL(requestUrl).origin : "";
}
