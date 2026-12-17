// The HTTP surface: OAuth endpoints, metadata, and the MCP endpoint at /mcp.

import { Hono } from "hono";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import type { AuthInfo, ServerContext } from "@modelcontextprotocol/server";
import { config, tokenKey } from "./config.js";
import { open } from "./crypto.js";
import { checkTokenIdentityOnce, type FetchLike } from "./identity.js";
import { PAT_PREFIX, verifyPat } from "./pat.js";
import { liveInstructions, STATIC_INSTRUCTIONS } from "./instructions.js";
import { refOf } from "./toolkit.js";
import * as oauth from "./oauth.js";
import { registerTools, defaultDeps, type ToolDeps } from "./tools.js";
import { deployedBaseUrl, deploymentMode, loadAppConfig } from "./appstore.js";
import * as setup from "./setup.js";

export interface AppOptions {
  fetch?: FetchLike; tools?: ToolDeps; now?: () => number; lookup?: oauth.LookupLike;
  /** The server instructions for one handshake; default: liveInstructions over the caller's repository. */
  instructions?: (auth: AuthInfo | undefined) => Promise<string>;
}

const HANDSHAKE = new Set(["initialize", "server/discover"]);
/** Whether a POST carries an `initialize` or `server/discover` request (alone or in a batch). Reads a clone of the body. */
async function isHandshake(req: Request): Promise<boolean> {
  if (req.method !== "POST" || !(req.headers.get("content-type") || "").includes("application/json")) return false;
  try {
    const body: unknown = await req.clone().json();
    const msgs = Array.isArray(body) ? body : [body];
    return msgs.some(m => typeof m === "object" && m !== null && HANDSHAKE.has(String((m as { method?: unknown }).method)));
  } catch { return false; }
}

export function verifyAccessToken(fetchImpl: FetchLike) {
  return async (_req: Request, bearer?: string): Promise<AuthInfo | undefined> => {
    if (!bearer) return undefined;
    // A personal access token (src/pat.ts): sealed under its own purpose, minted only by the TOKEN_KEY
    // holder for the owner after a GitHub check, so no GitHub round trip here. Revocable by id.
    if (bearer.startsWith(PAT_PREFIX)) {
      const c = config();
      const pat = verifyPat(c.tokenKey, bearer, { login: c.allowedGithubLogin, id: c.allowedGithubId });
      if (!pat) return undefined;
      return { token: bearer, clientId: `pat:${pat.id}`, scopes: [oauth.SCOPE], expiresAt: pat.exp, resource: new URL(oauth.resourceUrl(c)), extra: { gh: pat.gh, login: pat.login, pat: pat.id } };
    }
    const p = open<oauth.AccessPayload & Record<string, unknown>>(tokenKey(), "access", bearer);
    if (!p || typeof p.gh !== "string" || typeof p.exp !== "number") return undefined;
    const c = config();
    if (c.mode === "github-app") {
      // Sealed under this deployment's own key at a sign-in that checked the owner; no GitHub token to re-check.
      if (p.uid !== c.allowedGithubId || String(p.login).toLowerCase() !== c.allowedGithubLogin.toLowerCase()) return undefined;
      return { token: bearer, clientId: p.client_id, scopes: [oauth.SCOPE], expiresAt: p.exp, resource: new URL(oauth.resourceUrl(c)), extra: { login: p.login, uid: p.uid } };
    }
    const ok = await checkTokenIdentityOnce(bearer, p.gh, c.allowedGithubLogin, c.allowedGithubId, p.exp, fetchImpl);
    if (!ok) return undefined;
    return { token: bearer, clientId: p.client_id, scopes: [oauth.SCOPE], expiresAt: p.exp, resource: new URL(oauth.resourceUrl(c)), extra: { gh: p.gh, login: p.login } };
  };
}

export function createApp(opts: AppOptions = {}) {
  const fetchImpl: FetchLike = opts.fetch || ((i, init) => fetch(i, init));
  const deps: oauth.Deps = { fetch: fetchImpl, now: opts.now, lookup: opts.lookup };
  const tools = opts.tools || defaultDeps;

  // mcp-handler builds a fresh McpServer for every request from fixed options, and the SDK answers `initialize` (and the
  // 2026 protocol's `server/discover`) with the options' instructions. So the instructions are chosen per request: a
  // handshake reads the live playbook list (liveInstructions caches it about a minute) and is answered by a handler made
  // with that text; every other request, tool calls included, goes to the static handler and touches no extra GitHub read.
  const handlerFor = (instructions: string) => createMcpHandler(server => registerTools(server, tools), {
    serverInfo: { name: "harold", version: "0.1.0" }, instructions,
    // Stateless means every request must finish when its answer is sent. The tool list never changes while the server
    // runs, so the long-lived `subscriptions/listen` stream modern clients open carries nothing, yet bills memory the
    // whole time. 0 refuses it without opening a stream.
    maxSubscriptions: 0,
    // At the source: never advertise tools.listChanged, so clients have no reason to open the stream at all.
    capabilities: { tools: { listChanged: false } },
  });
  const staticHandler = handlerFor(STATIC_INSTRUCTIONS);
  let live: { text: string; handler: ReturnType<typeof handlerFor> } | null = null;
  const instructionsFor = opts.instructions || (async (auth: AuthInfo | undefined) => {
    if (!auth) return STATIC_INSTRUCTIONS;
    try { return await liveInstructions(tools.repoFor({ http: { authInfo: auth } } as ServerContext).withBranch(refOf(undefined))); }
    catch { return STATIC_INSTRUCTIONS; }
  });
  const mcp = async (req: Request): Promise<Response> => {
    if (!(await isHandshake(req))) return staticHandler(req);
    const text = await instructionsFor((req as Request & { auth?: AuthInfo }).auth);
    if (text === STATIC_INSTRUCTIONS) return staticHandler(req);
    if (!live || live.text !== text) live = { text, handler: handlerFor(text) };
    return live.handler(req);
  };

  const app = new Hono();

  // GitHub App mode: the first-run setup pages, and nothing else until setup is done. Every other request loads the
  // stored setup first (cached per instance), so config() and the tools can read it synchronously.
  if (deploymentMode() === "github-app") {
    app.get("/", c => setup.home(c.req.raw));
    app.get("/setup/created", c => setup.created(c.req.raw, fetchImpl));
    app.get("/setup/installed", c => setup.installed(c.req.raw, fetchImpl));
    app.use("*", async (c, next) => {
      const p = c.req.path;
      if (p === "/" || p.startsWith("/setup/")) return next();
      let ready = false;
      try { ready = !!(await loadAppConfig())?.config.installationId; }
      catch (e) { console.error(`[setup] the Blob store could not be read: ${(e as Error).message}`); }
      if (!ready) {
        return c.json({ error: "not_set_up", error_description: `This Harold connector is not set up yet. Open ${deployedBaseUrl(c.req.url)}/ in a browser to set it up.` }, 503, { "Cache-Control": "no-store", ...oauth.CORS });
      }
      return next();
    });
  }

  if (deploymentMode() !== "github-app") app.get("/", c => c.text(
    "Harold connector.\n\nThis is a private MCP server for one person. Add it in any MCP client as a remote (Streamable HTTP) server with the URL "
    + `${config().publicBaseUrl}/mcp\nSign-in is OAuth with GitHub; tools without OAuth can use a personal access token (npm run token).\n`));

  // Browser-based MCP clients call these straight from a web page: answer the preflight (before the token
  // check, which would refuse it) and mark every response, errors included, as readable cross-origin.
  for (const p of ["/.well-known/*", "/register", "/token", "/mcp", "/mcp/"]) {
    app.use(p, async (c, next) => {
      if (c.req.method === "OPTIONS") return new Response(null, { status: 204, headers: oauth.CORS });
      await next();
      const res = new Response(c.res.body, c.res);
      for (const [k, v] of Object.entries(oauth.CORS)) if (!res.headers.has(k)) res.headers.set(k, v);
      c.res = res;
    });
  }

  app.get("/.well-known/oauth-authorization-server", () => oauth.authorizationServerMetadata());
  app.get("/.well-known/oauth-authorization-server/mcp", () => oauth.authorizationServerMetadata());
  app.get("/.well-known/oauth-protected-resource", () => oauth.protectedResourceMetadata());
  app.get("/.well-known/oauth-protected-resource/mcp", () => oauth.protectedResourceMetadata());

  app.post("/register", c => oauth.register(c.req.raw));
  app.get("/authorize", c => oauth.authorize(c.req.raw, deps));
  app.post("/authorize/approve", c => oauth.approve(c.req.raw, deps));
  app.get("/github/callback", c => oauth.githubCallback(c.req.raw, deps));
  app.post("/token", c => oauth.token(c.req.raw, deps));

  const authed = (req: Request) => withMcpAuth(mcp, verifyAccessToken(fetchImpl), {
    required: true,
    resourceMetadataPath: "/.well-known/oauth-protected-resource/mcp",
    resourceUrl: config().publicBaseUrl,
  })(req);
  app.all("/mcp", c => authed(c.req.raw));
  app.all("/mcp/", c => authed(new Request(c.req.url.replace(/\/mcp\/(\?|$)/, "/mcp$1"), c.req.raw)));

  app.notFound(c => c.text("Not found", 404));
  app.onError((e, c) => { console.error("harold-connector error:", e instanceof Error ? e.message : e); return c.text("Internal error", 500); });
  return app;
}
