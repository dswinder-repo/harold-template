// Configuration, read from the environment at call time (never at import time) so tests can
// set process.env before each case and a missing variable fails loudly where it is needed.

import { redirectHostsFromEnv, type RedirectHosts } from "./redirects.js";
import { cachedAppConfig, deployedBaseUrl, deployedRepo, deploymentMode, type Mode } from "./appstore.js";

export interface Config {
  tokenKey: Buffer;
  githubClientId: string;
  githubClientSecret: string;
  allowedGithubLogin: string;
  allowedGithubId: number;
  /** Optional narrowing of redirect targets; null (the default) means any https host. See redirects.ts. */
  allowedRedirectHosts: RedirectHosts;
  haroldRepo: string;
  haroldBranch: string;
  publicBaseUrl: string;
  /** "oauth-app" (environment variables) or "github-app" (set up by the first-run page; see appstore.ts). */
  mode: Mode;
}

function required(name: string): string {
  const v = (process.env[name] || "").trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

/** The key that seals every sign-in artefact and personal access token. Changing it signs everyone out and voids every
 *  token. OAuth App mode reads TOKEN_KEY. GitHub App mode uses the key setup stored, unless TOKEN_KEY is set in the
 *  project's environment: that is how its owner rotates the key (see ARCHITECTURE.md, Revoking Access). */
export function tokenKey(): Buffer {
  if (deploymentMode() === "github-app" && !(process.env.TOKEN_KEY || "").trim()) return Buffer.from(claimedApp().tokenKey, "hex");
  const hex = required("TOKEN_KEY");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("TOKEN_KEY must be 32 bytes as 64 hex characters (openssl rand -hex 32)");
  return Buffer.from(hex, "hex");
}

/** GitHub App mode: the stored setup, which the app loads before any request reaches OAuth or the tools. */
function claimedApp() {
  const a = cachedAppConfig();
  if (!a) throw new Error("This Harold connector is not set up yet: open its address in a browser to set it up");
  return a;
}

export function config(): Config {
  if (deploymentMode() === "github-app") {
    const a = claimedApp();
    return {
      tokenKey: Buffer.from(a.tokenKey, "hex"),
      githubClientId: a.clientId,
      githubClientSecret: a.clientSecret,
      allowedGithubLogin: a.owner.login,
      allowedGithubId: a.owner.id,
      allowedRedirectHosts: redirectHostsFromEnv(),
      haroldRepo: a.repo,
      haroldBranch: (process.env.HAROLD_BRANCH || "main").trim(),
      publicBaseUrl: deployedBaseUrl(),
      mode: "github-app",
    };
  }
  const id = Number(required("ALLOWED_GITHUB_ID"));
  if (!Number.isInteger(id) || id <= 0) throw new Error("ALLOWED_GITHUB_ID must be a numeric GitHub user id");
  return {
    tokenKey: tokenKey(),
    githubClientId: required("GITHUB_CLIENT_ID"),
    githubClientSecret: required("GITHUB_CLIENT_SECRET"),
    allowedGithubLogin: required("ALLOWED_GITHUB_LOGIN"),
    allowedGithubId: id,
    allowedRedirectHosts: redirectHostsFromEnv(),
    haroldRepo: required("HAROLD_REPO"),
    haroldBranch: (process.env.HAROLD_BRANCH || "main").trim(),
    publicBaseUrl: required("PUBLIC_BASE_URL").replace(/\/+$/, ""),
    mode: "oauth-app",
  };
}

/** Only what the file tools need; lets them run without the OAuth variables. */
export function repoConfig(): { repo: string; branch: string } {
  if (deploymentMode() === "github-app") return { repo: cachedAppConfig()?.repo || deployedRepo(), branch: (process.env.HAROLD_BRANCH || "main").trim() };
  return {
    repo: required("HAROLD_REPO"),
    branch: (process.env.HAROLD_BRANCH || "main").trim(),
  };
}

/** The branch the file tools use when a call names no ref: HAROLD_CARDS_BRANCH, else main. */
export function cardsBranch(): string {
  return (process.env.HAROLD_CARDS_BRANCH || "main").trim();
}

/** The neutral commit address used when no owner address is known; never a person's. */
export const FALLBACK_COMMIT_EMAIL = "harold-connector@users.noreply.github.com";

/** Who commits: in the original deployment HAROLD_COMMIT_EMAIL, else the neutral address; in GitHub App mode the
 *  owner's GitHub no-reply address once setup is stored, else the neutral address. */
export function commitAuthor(): { name: string; email: string } {
  const name = "Harold (connector)";
  if (deploymentMode() !== "github-app") return { name, email: (process.env.HAROLD_COMMIT_EMAIL || "").trim() || FALLBACK_COMMIT_EMAIL };
  const a = cachedAppConfig();
  return { name, email: a ? `${a.owner.id}+${a.owner.login}@users.noreply.github.com` : FALLBACK_COMMIT_EMAIL };
}
