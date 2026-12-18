// GitHub App mode (a connector made by the Deploy button): the manifest, the code conversion and owner check, the stored
// setup (mocked Blob store), installation tokens minted with a test key, the setup pages end to end, sign-in without
// keeping GitHub's expiring user token, and tool calls that use the installation token.

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  discoverAuthorizationServerMetadata, discoverOAuthProtectedResourceMetadata, exchangeAuthorization, refreshAuthorization, registerClient, startAuthorization,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { createApp } from "../../src/app.js";
import { _resetAppConfigCache, deploymentMode, memoryStore, setConfigStore, type AppConfig } from "../../src/appstore.js";
import {
  AppError, _resetInstallationTokens, appJwt, appName, buildManifest, checkAppOwner, convertManifestCode, findInstallation, installationToken,
} from "../../src/ghapp.js";
import { DEFAULT_RETURN, allowedReturn, decodeState, encodeState, returnUrl } from "../../src/setup.js";
import { _resetOauthCaches } from "../../src/oauth.js";
import { _resetIdentityCache } from "../../src/identity.js";
import { HaroldRepo } from "../../src/github.js";
import { installationTokenSource, type ToolDeps } from "../../src/tools.js";
import { personalize } from "../../src/owner.js";
import { config } from "../../src/config.js";
import { FakeGithub } from "./fakes.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const NEW = { login: "newperson", id: 4242 };
const OTHER = { login: "intruder", id: 666 };
const BASE = "https://harold-newperson.vercel.app";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const APP = { appId: 77, slug: "harold-newperson-abc123", clientId: "Iv23.app-client", clientSecret: "app-client-secret", privateKey };

const SAVED = { ...process.env };
afterAll(() => { process.env = SAVED; });

function appModeEnv() {
  for (const k of ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "TOKEN_KEY", "ALLOWED_GITHUB_LOGIN", "ALLOWED_GITHUB_ID", "PUBLIC_BASE_URL", "HAROLD_REPO", "HAROLD_MODE", "HAROLD_CARDS_BRANCH", "HAROLD_OWNER_NAME", "HAROLD_SETUP_RETURN_HOSTS", "ALLOWED_REDIRECT_HOSTS"]) delete process.env[k];
  Object.assign(process.env, {
    VERCEL_GIT_REPO_OWNER: NEW.login, VERCEL_GIT_REPO_SLUG: "harold", VERCEL_GIT_REPO_ID: "987654",
    VERCEL_PROJECT_PRODUCTION_URL: "harold-newperson.vercel.app", VERCEL_URL: "harold-abc-newperson.vercel.app",
  });
}

function verifyJwt(jwt: string): { iss: string; iat: number; exp: number } | null {
  const [h, b, sig] = jwt.split(".");
  const ok = createVerify("RSA-SHA256").update(`${h}.${b}`).verify(publicKey, Buffer.from(sig, "base64url"));
  return ok ? JSON.parse(Buffer.from(b, "base64url").toString()) : null;
}

/** FakeGithub plus the GitHub App endpoints. */
class FakeGithubApps extends FakeGithub {
  conversions = new Map<string, { owner: { login: string; id: number; type: string } }>();
  installedOn = new Map<string, { id: number; account: { login: string; id: number } }>(); // repo -> installation
  tokenRequests: { installation: string; body: any; jwt: string }[] = [];
  userTokenRevokes: string[] = [];
  repoAuth: string[] = [];
  appFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method || "GET").toUpperCase();
    const auth = new Headers(init?.headers).get("authorization") || "";
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    let m = url.pathname.match(/^\/app-manifests\/([^/]+)\/conversions$/);
    if (m && method === "POST") {
      const c = this.conversions.get(m[1]);
      if (!c) return json(404, { message: "Not Found" });
      this.conversions.delete(m[1]); // one use
      return json(201, { id: APP.appId, slug: APP.slug, name: APP.slug, client_id: APP.clientId, client_secret: APP.clientSecret, pem: privateKey, webhook_secret: null, html_url: `https://github.com/apps/${APP.slug}`, owner: c.owner });
    }
    m = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/installation$/);
    if (m) {
      const claims = verifyJwt(auth.replace(/^Bearer /, ""));
      if (!claims || claims.iss !== String(APP.appId)) return json(401, { message: "A JSON web token could not be decoded" });
      const i = this.installedOn.get(m[1]);
      return i ? json(200, { id: i.id, account: i.account }) : json(404, { message: "Not Found" });
    }
    m = url.pathname.match(/^\/app\/installations\/(\d+)\/access_tokens$/);
    if (m && method === "POST") {
      const jwt = auth.replace(/^Bearer /, "");
      if (!verifyJwt(jwt)) return json(401, { message: "bad jwt" });
      this.tokenRequests.push({ installation: m[1], body: JSON.parse(String(init?.body)), jwt });
      return json(201, { token: `ghs_installation_${this.tokenRequests.length}`, expires_at: new Date(Date.now() + 3600_000).toISOString() });
    }
    m = url.pathname.match(/^\/applications\/([^/]+)\/token$/);
    if (m && method === "DELETE") { this.userTokenRevokes.push(JSON.parse(String(init?.body)).access_token); return new Response(null, { status: 204 }); }
    if (url.pathname.startsWith("/repos/") || url.pathname === "/graphql") this.repoAuth.push(auth);
    return this.fetch(input, init);
  };
}

const sampleConfig = (extra: Partial<AppConfig> = {}): AppConfig => ({
  version: 1, ...APP, tokenKey: "ab".repeat(32), owner: { ...NEW }, repo: `${NEW.login}/harold`, claimedAt: "2026-12-17T00:00:00Z", ...extra,
});

describe("the manifest and the owner check", () => {
  it("builds a private app with contents write, no webhook delivery, and the connector's own addresses", () => {
    const m = buildManifest(BASE, NEW.login, "abc123");
    expect(m.public).toBe(false);
    expect(m.request_oauth_on_install).toBe(false);
    expect(m.default_permissions).toEqual({ contents: "write", metadata: "read" });
    expect(m.default_events).toEqual([]);
    expect(m.hook_attributes.active).toBe(false);
    expect(m.callback_urls).toEqual([`${BASE}/github/callback`]);
    expect(m.redirect_url).toBe(`${BASE}/setup/created`);
    expect(m.setup_url).toBe(`${BASE}/setup/installed`);
    expect(m.name.length).toBeLessThanOrEqual(34);
  });

  it("keeps app names within GitHub's 34 characters and unique by suffix", () => {
    const n = appName("a-very-long-github-login-indeed-yes", "f00d12");
    expect(n.length).toBeLessThanOrEqual(34);
    expect(n.endsWith("-f00d12")).toBe(true);
    expect(appName("Bob", "aa")).toBe("Harold Bob-aa");
  });

  it("converts GitHub's code once, and refuses a malformed or used code", async () => {
    const gh = new FakeGithubApps();
    gh.conversions.set("code1", { owner: { login: NEW.login, id: NEW.id, type: "User" } });
    const c = await convertManifestCode("code1", gh.appFetch);
    expect(c).toMatchObject({ appId: 77, slug: APP.slug, clientId: APP.clientId, owner: { login: NEW.login, id: NEW.id } });
    expect(c.privateKey).toContain("PRIVATE KEY");
    await expect(convertManifestCode("code1", gh.appFetch)).rejects.toMatchObject({ code: "conversion_failed" });
    await expect(convertManifestCode("../etc", gh.appFetch)).rejects.toBeInstanceOf(AppError);
  });

  it("accepts only an app owned by the Harold repository's owner, and only a personal account", () => {
    expect(() => checkAppOwner({ owner: { login: "NewPerson", id: 1, type: "User" } }, "newperson")).not.toThrow();
    expect(() => checkAppOwner({ owner: { login: OTHER.login, id: OTHER.id, type: "User" } }, NEW.login)).toThrow(/belongs to intruder/);
    expect(() => checkAppOwner({ owner: { login: NEW.login, id: 1, type: "User" } }, "")).toThrow(AppError);
    expect(() => checkAppOwner({ owner: { login: "acme", id: 1, type: "Organization" } }, "acme")).toThrow(/personal GitHub account/);
  });
});

describe("JWT and installation tokens", () => {
  beforeEach(() => _resetInstallationTokens());

  it("signs the app JWT with RS256 and the app id as issuer, nine minutes at most, backdated a minute", () => {
    const now = 1_800_000_000;
    const claims = verifyJwt(appJwt(77, privateKey, now))!;
    expect(claims).toEqual({ iss: "77", iat: now - 60, exp: now + 540 });
    const [h] = appJwt(77, privateKey).split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
  });

  it("mints a token for the Harold repository only, with contents write, and reuses it until near expiry", async () => {
    const gh = new FakeGithubApps();
    const t1 = await installationToken(APP, 555, "newperson/harold", gh.appFetch);
    const t2 = await installationToken(APP, 555, "newperson/harold", gh.appFetch);
    expect(t1).toBe("ghs_installation_1");
    expect(t2).toBe(t1);
    expect(gh.tokenRequests).toHaveLength(1);
    expect(gh.tokenRequests[0]).toMatchObject({ installation: "555", body: { repositories: ["harold"], permissions: { contents: "write", metadata: "read" } } });
    const later = Date.now() + 56 * 60_000; // inside the last five minutes of the hour
    expect(await installationToken(APP, 555, "newperson/harold", gh.appFetch, later)).toBe("ghs_installation_2");
  });

  it("shares one token request between calls made at the same moment", async () => {
    const gh = new FakeGithubApps();
    const ts = await Promise.all([1, 2, 3].map(() => installationToken(APP, 556, "newperson/harold", gh.appFetch)));
    expect(new Set(ts).size).toBe(1);
    expect(gh.tokenRequests).toHaveLength(1);
  });

  it("finds the installation on the repository with the app's key, and says when there is none", async () => {
    const gh = new FakeGithubApps();
    await expect(findInstallation(APP, "newperson/harold", gh.appFetch)).rejects.toMatchObject({ code: "not_installed" });
    gh.installedOn.set("newperson/harold", { id: 555, account: NEW });
    expect(await findInstallation(APP, "newperson/harold", gh.appFetch)).toEqual({ id: 555, account: NEW });
  });
});

describe("the stored setup (mocked Blob store)", () => {
  it("first claim wins; a replace needs the current etag", async () => {
    const s = memoryStore();
    expect(await s.read()).toBeNull();
    expect(await s.create(sampleConfig())).toBe(true);
    expect(await s.create(sampleConfig({ slug: "someone-elses" }))).toBe(false);
    const r = (await s.read())!;
    expect(r.config.slug).toBe(APP.slug);
    expect(await s.replace({ ...r.config, installationId: 1 }, "stale")).toBe(false);
    expect(await s.replace({ ...r.config, installationId: 1 }, r.etag)).toBe(true);
    expect((await s.read())!.config.installationId).toBe(1);
  });
});

describe("the way back to harold.works", () => {
  beforeEach(appModeEnv);
  it("allows harold.works, localhost and listed hosts only, and always adds step=3 and the connector", () => {
    expect(allowedReturn("https://harold.works/setup/")).toBe("https://harold.works/setup/");
    expect(allowedReturn("http://localhost:4321/setup/")).toBe("http://localhost:4321/setup/");
    expect(allowedReturn("http://127.0.0.1:8080/x")).toBe("http://127.0.0.1:8080/x");
    expect(allowedReturn("https://evil.example/setup/")).toBeNull();
    expect(allowedReturn("http://harold.works/")).toBeNull();
    expect(allowedReturn("https://harold.works.evil.example/")).toBeNull();
    expect(allowedReturn("https://user@harold.works/")).toBeNull();
    expect(allowedReturn("javascript:alert(1)")).toBeNull();
    process.env.HAROLD_SETUP_RETURN_HOSTS = "preview.harold-works.pages.dev";
    expect(allowedReturn("https://preview.harold-works.pages.dev/setup/")).toBeTruthy();
    const u = new URL(returnUrl("https://evil.example/", BASE));
    expect(u.origin + u.pathname).toBe(DEFAULT_RETURN); // harold.works/setup/ (release.test.ts holds it there)
    expect(u.searchParams.get("step")).toBe("3");
    expect(u.searchParams.get("connector")).toBe(BASE);
    expect(decodeState(encodeState("http://localhost:3000/setup/"))).toBe("http://localhost:3000/setup/");
    expect(decodeState(Buffer.from(JSON.stringify({ r: "https://evil.example/" })).toString("base64url"))).toBeNull();
    expect(decodeState("garbage")).toBeNull();
  });
});

describe("setup pages and sign-in, end to end (GitHub App mode)", () => {
  let gh: FakeGithubApps;
  let store: ReturnType<typeof memoryStore>;
  let app: ReturnType<typeof createApp>;
  const call = async (url: string, init?: RequestInit) => app.fetch(new Request(url, init));

  beforeEach(() => {
    appModeEnv();
    _resetOauthCaches(); _resetIdentityCache(); _resetInstallationTokens(); _resetAppConfigCache();
    store = memoryStore();
    setConfigStore(store);
    gh = new FakeGithubApps();
    gh.files.set("office/projects.md", "## Example Project\n- folder: projects/Example Project\n");
    gh.files.set("AGENTS.md", "# Harold\n");
    const tools: ToolDeps = { repoFor: ctx => new HaroldRepo(installationTokenSource(ctx, gh.appFetch), `${NEW.login}/harold`, "main", gh.appFetch) };
    app = createApp({ fetch: gh.appFetch, tools });
  });

  it("is in GitHub App mode with no environment variables typed", () => {
    expect(deploymentMode()).toBe("github-app");
    process.env.GITHUB_CLIENT_ID = "Iv1.x";
    expect(deploymentMode()).toBe("oauth-app"); // the original deployment is untouched
    process.env.HAROLD_MODE = "github-app";
    expect(deploymentMode()).toBe("github-app");
  });

  it("refuses MCP and OAuth until setup is done", async () => {
    const r = await call(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(r.status).toBe(503);
    expect(((await r.json()) as { error: string }).error).toBe("not_set_up");
    expect((await call(`${BASE}/.well-known/oauth-authorization-server`)).status).toBe(503);
  });

  it("creates the app, refuses a stranger's, installs on the Harold repository, and returns to harold.works", async () => {
    // 1. The first-run page posts the manifest to GitHub.
    const home = await call(`${BASE}/?return=${encodeURIComponent("http://localhost:4321/setup/")}`);
    expect(home.status).toBe(200);
    const html = await home.text();
    expect(html).toContain('action="https://github.com/settings/apps/new?state=');
    const manifest = JSON.parse(html.match(/name="manifest" value="([^"]+)"/)![1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
    expect(manifest.redirect_url).toBe(`${BASE}/setup/created`);
    expect(manifest.default_permissions).toEqual({ contents: "write", metadata: "read" });
    const state = decodeURIComponent(html.match(/apps\/new\?state=([^"]+)"/)![1]);
    expect(home.headers.get("content-security-policy")).toContain("form-action https://github.com");

    // 2. Someone else's app is refused, and nothing is stored.
    gh.conversions.set("stranger-code", { owner: { login: OTHER.login, id: OTHER.id, type: "User" } });
    const bad = await call(`${BASE}/setup/created?code=stranger-code&state=${state}`);
    expect(bad.status).toBe(403);
    expect(await bad.text()).toContain("can&#39;t run this Harold");
    expect(store.current).toBeNull();

    // 3. The owner's app is stored, then the browser goes to install it with the repository preselected.
    gh.conversions.set("owner-code", { owner: { login: NEW.login, id: NEW.id, type: "User" } });
    const ok = await call(`${BASE}/setup/created?code=owner-code&state=${state}`);
    expect(ok.status).toBe(302);
    const inst = new URL(ok.headers.get("location")!);
    expect(inst.origin + inst.pathname).toBe(`https://github.com/apps/${APP.slug}/installations/new/permissions`);
    expect(inst.searchParams.get("target_id")).toBe(String(NEW.id));
    expect(inst.searchParams.getAll("repository_ids[]")).toEqual(["987654"]);
    expect(store.current).toMatchObject({ appId: 77, slug: APP.slug, owner: NEW, repo: "newperson/harold" });
    expect(store.current!.tokenKey).toMatch(/^[0-9a-f]{64}$/);
    expect(store.current!.installationId).toBeUndefined();

    // A second claim is refused even with a fresh code.
    gh.conversions.set("owner-code-2", { owner: { login: NEW.login, id: NEW.id, type: "User" } });
    const again = await call(`${BASE}/setup/created?code=owner-code-2&state=${state}`);
    expect(again.status).toBe(302);
    expect(again.headers.get("location")).toBe(`${BASE}/?return=${encodeURIComponent("http://localhost:4321/setup/")}`);
    expect(store.current!.slug).toBe(APP.slug);

    // 4. Back from GitHub before installing on the repository: shown how to try again, nothing stored.
    const notYet = await call(`${BASE}/setup/installed?installation_id=1&setup_action=install&state=${inst.searchParams.get("state")}`);
    expect(notYet.status).toBe(400);
    expect(store.current!.installationId).toBeUndefined();

    // 5. Installed: the query string's id is ignored; the app's own key finds the installation.
    gh.installedOn.set("newperson/harold", { id: 555, account: NEW });
    const done = await call(`${BASE}/setup/installed?installation_id=999999&setup_action=install&state=${inst.searchParams.get("state")}`);
    expect(done.status).toBe(302);
    const back = new URL(done.headers.get("location")!);
    expect(back.origin + back.pathname).toBe("http://localhost:4321/setup/");
    expect(back.searchParams.get("step")).toBe("3");
    expect(back.searchParams.get("connector")).toBe(BASE);
    expect(store.current!.installationId).toBe(555);

    // 6. The first page now shows the connector's address.
    const fin = await (await call(`${BASE}/`)).text();
    expect(fin).toContain(`${BASE}/mcp`);
    expect(fin).toContain(`${DEFAULT_RETURN}?step=3`);
  });

  it("signs in only the owner, keeps no GitHub user token, and reads the repository with the installation token", async () => {
    store.current = sampleConfig({ installationId: 555 });
    gh.users.set("ghu_owner", NEW);
    gh.users.set("ghu_other", OTHER);
    gh.users.set("ghs_installation_1", NEW); // the fake GitHub accepts the installation token on the repository
    gh.oauthCodes.set("gh-owner", "ghu_owner");
    gh.oauthCodes.set("gh-other", "ghu_other");
    gh.files.set("office/about-me.md", "# About Me\n\nNew Person, a teacher in Ohio who likes plain answers and short lists.\n");

    const call2 = async (u: string | URL | Request, init?: RequestInit) => app.fetch(u instanceof Request ? u : new Request(u, init));
    const prm = await discoverOAuthProtectedResourceMetadata(`${BASE}/mcp`, {}, call2);
    expect(prm.resource).toBe(`${BASE}/mcp`);
    const as = String(prm.authorization_servers![0]);
    const metadata = (await discoverAuthorizationServerMetadata(as, { fetchFn: call2 }))!;
    const clientInformation = await registerClient(as, { metadata, fetchFn: call2, clientMetadata: { client_name: "Claude", redirect_uris: [REDIRECT], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" } });
    expect(config().githubClientId).toBe(APP.clientId);

    const signIn = async (code: string) => {
      const { authorizationUrl, codeVerifier } = await startAuthorization(as, { metadata, clientInformation, redirectUrl: REDIRECT, scope: "harold", state: "s1", resource: new URL(`${BASE}/mcp`) });
      const a = await call2(authorizationUrl.toString());
      const page = await a.text();
      expect(page).toContain(NEW.login);
      const request = page.match(/name="request" value="([^"]+)"/)![1];
      const ok = await call2(`${BASE}/authorize/approve`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", cookie: a.headers.get("set-cookie")!.split(";")[0] }, body: new URLSearchParams({ request }) });
      const toGithub = new URL(ok.headers.get("location")!);
      expect(toGithub.searchParams.get("client_id")).toBe(APP.clientId);
      const cb = await call2(`${BASE}/github/callback?code=${code}&state=${encodeURIComponent(toGithub.searchParams.get("state")!)}`);
      return { back: new URL(cb.headers.get("location")!), codeVerifier };
    };

    const stranger = await signIn("gh-other");
    expect(stranger.back.searchParams.get("error")).toBe("access_denied");
    expect(gh.userTokenRevokes).toContain("ghu_other");

    const { back, codeVerifier } = await signIn("gh-owner");
    expect(gh.userTokenRevokes).toContain("ghu_owner"); // used once to learn who signed in, then revoked
    const tokens = await exchangeAuthorization(as, { metadata, clientInformation, authorizationCode: back.searchParams.get("code")!, codeVerifier, redirectUri: REDIRECT, resource: new URL(`${BASE}/mcp`), fetchFn: call2 });

    const userCalls = gh.calls.filter(c => c === "GET /user").length;
    const client = new Client({ name: "app-mode-test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { fetch: call2, requestInit: { headers: { Authorization: `Bearer ${tokens.access_token}` } } }));
    const read = await client.callTool({ name: "file_read", arguments: { path: "office/about-me.md" } });
    expect((read.structuredContent as { text: string }).text).toContain("New Person");
    await client.close();
    expect(gh.calls.filter(c => c === "GET /user").length).toBe(userCalls); // no per-request GitHub identity call
    expect(gh.repoAuth.length).toBeGreaterThan(0);
    expect(gh.repoAuth.every(a => a === "Bearer ghs_installation_1")).toBe(true);

    // Refresh works with no GitHub token at all (GitHub's user tokens expire after 8 hours).
    const refreshed = await refreshAuthorization(as, { metadata, clientInformation, refreshToken: tokens.refresh_token!, fetchFn: call2 });
    expect(refreshed.access_token).toBeTruthy();
  });
});

describe("rotating the sealing key in GitHub App mode", () => {
  it("uses TOKEN_KEY from the environment when it is set, else the key setup stored", async () => {
    const { tokenKey } = await import("../../src/config.js");
    appModeEnv();
    _resetAppConfigCache();
    expect(() => tokenKey()).toThrow(/not set up/);
    const hex = "ab".repeat(32);
    process.env.TOKEN_KEY = hex;
    expect(tokenKey().toString("hex")).toBe(hex);
    delete process.env.TOKEN_KEY;
  });
});

describe("wording for someone else's Harold", () => {
  it("keeps 'the owner' when no name is known, in either mode, and uses HAROLD_OWNER_NAME when it is set", () => {
    const t = "It loads who the owner is, their projects and how they work. Things the owner must do; tell them. The owner's second brain.";
    process.env.GITHUB_CLIENT_ID = "Iv1.x"; delete process.env.HAROLD_MODE;
    expect(personalize(t, {})).toBe(t);
    appModeEnv();
    expect(personalize(t, {})).toBe(t);
    process.env.HAROLD_OWNER_NAME = "Sam Lee";
    expect(personalize("the owner's second brain; tell the owner.", {})).toBe("Sam's second brain; tell Sam.");
    delete process.env.HAROLD_OWNER_NAME;
  });
});

describe("time zone and owner name from office/settings (GitHub App mode)", () => {
  const settingsText = (extra = "") => `# Harold settings\n# HAROLD_TZ="America/Chicago"\n${extra}`;
  const startPack = async (settings: string | null) => {
    const { buildStartPack } = await import("../../src/orientation.js");
    const gh = new FakeGithub();
    gh.users.set("tok", NEW);
    gh.files.set("AGENTS.md", "# Harold\n\nThe constitution.\n");
    gh.files.set("office/projects.md", "## Garden\n- folder: projects/Garden\n- type: personal\n");
    gh.files.set("office/about-me.md", "# About Me\n\nSam Lee, a teacher in Ohio who likes plain answers and short lists.\n");
    if (settings !== null) gh.files.set("office/settings", settings);
    return (await buildStartPack(new HaroldRepo("tok", "newperson/harold", "main", gh.fetch), new Date("2026-12-17T03:30:00Z"))).text;
  };

  it("reads the zone and the name the same way in the original deployment (OAuth App mode)", async () => {
    const { zoneOf, waitingOnNames } = await import("../../src/owner.js");
    process.env.GITHUB_CLIENT_ID = "Iv1.x"; delete process.env.HAROLD_MODE;
    expect(zoneOf({ HAROLD_TZ: "Europe/London" })).toEqual({ tz: "Europe/London", fallback: false });
    expect(zoneOf({})).toEqual({ tz: "UTC", fallback: true });
    expect(waitingOnNames({ HAROLD_OPERATOR: "Sam Lee" })).toEqual(["the operator", "the owner", "Sam Lee", "Sam"]);
    expect(personalize("Tell the owner.", { HAROLD_OPERATOR: "Sam Lee" })).toBe("Tell Sam.");
  });

  it("uses HAROLD_TZ when it is a real zone, else UTC, flagged as the fallback", async () => {
    appModeEnv();
    const { zoneOf } = await import("../../src/owner.js");
    const { todayInZone } = await import("../../src/orientation.js");
    expect(zoneOf({ HAROLD_TZ: "Europe/London" })).toEqual({ tz: "Europe/London", fallback: false });
    expect(zoneOf({})).toEqual({ tz: "UTC", fallback: true });
    expect(zoneOf({ HAROLD_TZ: "Mars/Olympus" })).toEqual({ tz: "UTC", fallback: true });
    const t = new Date("2026-12-17T03:30:00Z");
    expect(todayInZone(t, "UTC").iso).toBe("2026-12-17");
    expect(todayInZone(t, "America/Chicago").iso).toBe("2026-12-16");
    expect(todayInZone(t).iso).toBe("2026-12-17"); // UTC when no zone is given
  });

  it("start pack: the owner's zone and name, and says when the zone is the UTC fallback", async () => {
    appModeEnv();
    const set = await startPack(settingsText('HAROLD_TZ="Asia/Tokyo"\nHAROLD_OPERATOR="Sam Lee"\n'));
    expect(set).toMatch(/\*\*Now: Thursday, December 17, 2026, 12:30 PM GMT\+9 \(Asia\/Tokyo\)\.\*\*/);
    expect(set).not.toMatch(/New York|America\/New_York|Jordan/);
    expect(set).toContain("Sam's second brain");
    expect(set).not.toContain("is UTC");
    const unset = await startPack(settingsText());
    expect(unset).toMatch(/\(UTC\)\.\*\* .*so this is UTC: ask the person's time zone and set it there\./);
    expect(unset).toContain("the owner's second brain");
    const none = await startPack(null);
    expect(none).toContain("(UTC)");
  });

  it("filing: 'Waiting on the operator' (the starter's format) or the owner's name must name open tasks", async () => {
    appModeEnv();
    const { waitingFindings, waitingItems } = await import("../../src/filing.js");
    const { waitingOnNames } = await import("../../src/owner.js");
    const lookup = async (refs: string[]) => new Map(refs.map(r => [r, r === "H-1" ? { status: "open" } : { status: "done" }] as const));
    const names = waitingOnNames({ HAROLD_OPERATOR: "Sam Lee" });
    expect(names).toEqual(["the operator", "the owner", "Sam Lee", "Sam"]);
    expect(waitingItems("- **Waiting on the operator:** the paint color (H-1, asked 9 Dec)\n", names)).toEqual(["the paint color (H-1, asked 9 Dec)"]);
    expect(waitingItems("- **Waiting on Sam:** nothing\n", names)).toBeNull();
    const bad = await waitingFindings("- **Waiting on Sam Lee:** the budget (H-2, asked 1 Dec)\n", lookup, names);
    expect(bad[0].message).toMatch(/^"Waiting on Sam Lee" without an open task: .*H-2, which is done/);
    expect(await waitingFindings("- **Waiting on the operator:** the paint color (H-1)\n", lookup, names)).toEqual([]);
    // A list that names only someone else is not the owner's.
    expect(waitingItems("- **Waiting on Jordan:** the paint color (H-1)\n", names)).toBeNull();
  });

  it("wording: HAROLD_OPERATOR from settings wins over the About Me name", async () => {
    const { ABOUT_ME_NAME, aboutMeName } = await import("../../src/owner.js");
    appModeEnv();
    expect(personalize("the owner's second brain; tell the owner.", { HAROLD_OPERATOR: "Sam Lee", [ABOUT_ME_NAME]: "Pat" })).toBe("Sam's second brain; tell Sam.");
    expect(personalize("Tell the owner.", { [ABOUT_ME_NAME]: "Pat" })).toBe("Tell Pat.");
    expect(aboutMeName("# About Me\n\n_Who Pat Kim is and how to work with them._\n")).toBe("Pat Kim");
    expect(aboutMeName("_Who <the operator> is and how to work with them._")).toBe("");
    expect(aboutMeName("# About Me\n\nNo opening line here.\n")).toBe("");
  });
});
