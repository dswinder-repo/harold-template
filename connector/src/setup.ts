// The first-run setup pages of a connector deployed by the Deploy button (GitHub App mode; see appstore.ts).
//
//   GET  /                   unclaimed: a page whose button posts a GitHub App manifest to github.com
//                            claimed, not installed: a button to install the app on the Harold repository
//                            done: the connector's address, and the way back to harold.works
//   GET  /setup/created      GitHub's redirect after the app is created (?code, ?state): converts the code server-side,
//                            checks the app's owner is the Harold repository's owner, stores the app (first write wins),
//                            then sends the browser to install the app with the Harold repository preselected
//   GET  /setup/installed    GitHub's redirect after installation: confirms with the app's own key that the app is
//                            installed on the Harold repository, stores the installation, and returns to harold.works
//
// The way back defaults to https://harold.works/setup/?step=3&connector=<this connector>. A `return` parameter on the
// first page may point elsewhere only if it is on the allow-list (harold.works, localhost and 127.0.0.1 for testing,
// and any https host in HAROLD_SETUP_RETURN_HOSTS); it is re-checked on every hop, so GitHub's state cannot widen it.

import { randomBytes } from "node:crypto";
import type { FetchLike } from "./identity.js";
import {
  configStore, deployedBaseUrl, deployedRepo, deployedRepoOwner, loadAppConfig, newTokenKey, type AppConfig,
} from "./appstore.js";
import { AppError, buildManifest, checkAppOwner, convertManifestCode, findInstallation, manifestPostUrl } from "./ghapp.js";

// TEMP for the end-to-end test: return to the setup preview. Revert after the test.
export const DEFAULT_RETURN = "https://harold-setup-preview.vercel.app/setup/";

// ───────────── the way back ─────────────

/** The return address, if allowed: https://harold.works (any path), http://localhost or 127.0.0.1 on any port, or an
 *  https host listed in HAROLD_SETUP_RETURN_HOSTS. Anything else, or nothing, gives null. */
export function allowedReturn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.username || u.password || u.hash) return null;
  const extra = (process.env.HAROLD_SETUP_RETURN_HOSTS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const host = u.hostname.toLowerCase();
  const ok = (u.protocol === "https:" && (host === "harold.works" || host === "www.harold.works" || host === "harold-setup-preview.vercel.app" || extra.includes(host)))
    || (u.protocol === "http:" && (host === "localhost" || host === "127.0.0.1"));
  return ok ? u.toString() : null;
}

/** The final redirect: the return address with step=3 and this connector's address. */
export function returnUrl(ret: string | null, connector: string): string {
  const u = new URL(allowedReturn(ret) || DEFAULT_RETURN);
  u.searchParams.set("step", "3");
  u.searchParams.set("connector", connector);
  return u.toString();
}

/** GitHub hands `state` back on both redirects; it carries only the return address, which is re-checked each time. */
export const encodeState = (ret: string | null) => Buffer.from(JSON.stringify({ r: allowedReturn(ret) || "", n: randomBytes(6).toString("hex") })).toString("base64url");
export function decodeState(state: string | null): string | null {
  if (!state || state.length > 2000) return null;
  try { const o = JSON.parse(Buffer.from(state, "base64url").toString("utf8")) as { r?: unknown }; return allowedReturn(typeof o.r === "string" ? o.r : null); }
  catch { return null; }
}

/** GitHub's page for installing the app, with the owner's account and the Harold repository chosen in advance. */
export function installUrl(slug: string, ownerId: number, state: string): string {
  const u = new URL(`https://github.com/apps/${encodeURIComponent(slug)}/installations/new/permissions`);
  u.searchParams.set("target_id", String(ownerId));
  const repoId = (process.env.VERCEL_GIT_REPO_ID || "").trim();
  if (/^\d+$/.test(repoId)) u.searchParams.append("repository_ids[]", repoId);
  u.searchParams.set("state", state);
  return u.toString();
}

// ───────────── pages ─────────────

const esc = (s: string) => s.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));

type StepState = "done" | "now" | "todo";
const STEPS = ["Deploy Harold", "Create your Harold app on GitHub", "Let it into your Harold repository", "Back to harold.works"];

/** One page in harold.works' look: pale stone ground, graphite ink, Base Camp orange, Archivo. */
export function page(title: string, current: number, body: string, status = 200, extraHeaders: Record<string, string> = {}): Response {
  const steps = STEPS.map((s, i) => {
    const st: StepState = i < current ? "done" : i === current ? "now" : "todo";
    return `<li class="${st}"><span class="n">${st === "done" ? "✓" : i + 1}</span><span>${esc(s)}</span></li>`;
  }).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Harold</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#dcdcd7,#0b0b0c);--bgc:light-dark(#ebebe7,#1a1a1c);--ink:light-dark(#111112,#ededea);--mute:light-dark(#5d5d60,#9d9d9f);--rule:light-dark(#d6d6d2,#2c2c2f);--card:light-dark(#ffffff,#161618);--acc:#FF6A13;--onacc:#140600}
*{box-sizing:border-box}html,body{margin:0}
body{min-height:100vh;background:radial-gradient(120% 90% at 62% 42%,var(--bgc),var(--bg) 75%) fixed,var(--bg);color:var(--ink);font:16px/1.55 Archivo,system-ui,sans-serif;-webkit-font-smoothing:antialiased;padding:24px 16px 48px}
.mark{font-weight:800;font-stretch:125%;font-size:19px;letter-spacing:-.02em;display:flex;align-items:center;gap:8px;margin:0 auto 28px;max-width:40rem}
.mark i{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--acc)}
main{max-width:40rem;margin:0 auto;background:var(--card);border:1px solid var(--rule);border-radius:16px;padding:28px 24px}
h1{font-weight:800;font-stretch:118%;font-size:clamp(24px,5vw,32px);line-height:1.12;letter-spacing:-.02em;margin:0 0 12px}
p{margin:0 0 14px}.mute{color:var(--mute);font-size:14px}
ol.steps{list-style:none;padding:0;margin:0 0 24px;display:grid;gap:8px}
ol.steps li{display:flex;gap:10px;align-items:center;font-size:14px;color:var(--mute)}
ol.steps .n{flex:none;width:24px;height:24px;border-radius:50%;border:1px solid var(--rule);display:grid;place-items:center;font-size:12px;font-weight:700}
ol.steps li.done{color:var(--ink)}ol.steps li.done .n{background:var(--ink);color:var(--card);border-color:var(--ink)}
ol.steps li.now{color:var(--ink);font-weight:700}ol.steps li.now .n{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
button,.btn{display:inline-block;font:inherit;font-weight:700;border:1px solid var(--acc);background:var(--acc);color:var(--onacc);border-radius:99px;padding:11px 20px;cursor:pointer;text-decoration:none}
button:hover,.btn:hover{background:var(--ink);border-color:var(--ink);color:var(--card)}
code,.addr{font:600 14px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;overflow-wrap:anywhere}
.addr{display:block;background:var(--bg);border:1px solid var(--rule);border-radius:10px;padding:10px 12px;margin:0 0 16px}
.err{border-left:3px solid var(--acc);padding-left:12px}
</style></head><body>
<div class="mark"><i></i>Harold</div>
<main><ol class="steps" aria-label="Setup progress">${steps}</ol>${body}</main>
</body></html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; form-action https://github.com; frame-ancestors 'none'; base-uri 'none'",
      "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", ...extraHeaders,
    },
  });
}

const redirect = (url: string) => new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });

function problem(title: string, message: string, current = 1, status = 400): Response {
  return page(title, current, `<h1>${esc(title)}</h1><p class="err">${esc(message)}</p><p class="mute">Nothing was saved. Open this page again to start this step over.</p>`, status);
}

function notConfigurable(): Response | null {
  if (!deployedRepo() || !deployedRepoOwner()) {
    return problem("This connector doesn't know its repository",
      "It was not deployed from a GitHub repository by Vercel, so it cannot tell whose Harold it is. Deploy it with the Deploy Harold button on harold.works, or set HAROLD_REPO to owner/name.", 0, 500);
  }
  return null;
}

async function readStore(): Promise<{ config: AppConfig; etag: string } | null | "unavailable"> {
  try { return await loadAppConfig(true); }
  catch (e) { console.error(`[setup] the Blob store could not be read: ${(e as Error).message}`); return "unavailable"; }
}

const storeMissing = () => problem("Harold's private storage is missing",
  "This deployment has no Vercel Blob store connected, or it cannot be reached. In Vercel, open the project's Storage tab, connect a private Blob store, redeploy, and open this page again.", 1, 500);

/** GET / in GitHub App mode. */
export async function home(req: Request): Promise<Response> {
  const bad = notConfigurable();
  if (bad) return bad;
  const origin = deployedBaseUrl(req.url);
  const ret = allowedReturn(new URL(req.url).searchParams.get("return"));
  const st = await readStore();
  if (st === "unavailable") return storeMissing();

  if (!st) {
    const owner = deployedRepoOwner();
    const manifest = buildManifest(origin, owner, randomBytes(3).toString("hex"));
    return page("Set up your Harold", 1, `<h1>Set up your Harold</h1>
<p>Your connector is online. Next, GitHub creates a private app that lets it read and write your Harold repository, <code>${esc(deployedRepo())}</code>, and nothing else.</p>
<p>On GitHub's page, check you are signed in as <strong>${esc(owner)}</strong> and click <strong>Create GitHub App</strong>. You'll come straight back here.</p>
<form method="post" action="${esc(manifestPostUrl(owner, false, encodeState(ret)))}">
<input type="hidden" name="manifest" value="${esc(JSON.stringify(manifest))}">
<button type="submit">Continue to GitHub</button></form>
<p class="mute" style="margin-top:16px">Only ${esc(owner)} can finish this: an app made by any other account is refused.</p>`);
  }

  const a = st.config;
  if (!a.installationId) {
    return page("Let Harold into your repository", 2, `<h1>One more step on GitHub</h1>
<p>Your Harold app, <strong>${esc(a.slug)}</strong>, is ready. Now let it into your Harold repository: on GitHub's page, keep <strong>Only select repositories</strong> with <code>${esc(a.repo)}</code> chosen, and click <strong>Install</strong>.</p>
<p><a class="btn" href="${esc(installUrl(a.slug, a.owner.id, encodeState(ret)))}">Continue to GitHub</a></p>`);
  }

  return page("Harold is set up", 3, `<h1>Your Harold is set up</h1>
<p>Your connector's address, for adding Harold to your AI tool:</p>
<span class="addr">${esc(origin)}/mcp</span>
<p><a class="btn" href="${esc(returnUrl(ret, origin))}">Continue on harold.works</a></p>`);
}

/** GET /setup/created: GitHub made the app; convert its code and keep the app only if its owner owns this Harold. */
export async function created(req: Request, fetchImpl: FetchLike): Promise<Response> {
  const bad = notConfigurable();
  if (bad) return bad;
  const q = new URL(req.url).searchParams;
  const ret = decodeState(q.get("state"));
  const st = await readStore();
  if (st === "unavailable") return storeMissing();
  if (st) return redirect(new URL(`/${ret ? `?return=${encodeURIComponent(ret)}` : ""}`, deployedBaseUrl(req.url)).toString());

  let conv;
  try {
    conv = await convertManifestCode(q.get("code") || "", fetchImpl);
    checkAppOwner(conv, deployedRepoOwner());
  } catch (e) {
    if (e instanceof AppError) {
      console.warn(`[setup] app refused: ${e.code}`);
      const extra = e.code === "owner_mismatch" && conv ? ` You can delete the app GitHub just made at ${conv.htmlUrl}.` : "";
      return problem(e.code === "owner_mismatch" ? "That app can't run this Harold" : "GitHub didn't finish creating the app", e.message + extra, 1, e.code === "owner_mismatch" ? 403 : 400);
    }
    throw e;
  }

  const cfg: AppConfig = {
    version: 1, appId: conv.appId, slug: conv.slug, clientId: conv.clientId, clientSecret: conv.clientSecret, privateKey: conv.privateKey,
    tokenKey: newTokenKey(), owner: { login: conv.owner.login, id: conv.owner.id }, repo: deployedRepo(), claimedAt: new Date().toISOString(),
  };
  let won: boolean;
  try { won = await configStore().create(cfg); }
  catch (e) { console.error(`[setup] could not store the app: ${(e as Error).message}`); return storeMissing(); }
  if (!won) return problem("This Harold is already set up", "Another setup finished first. Open the connector's address again to see where it stands.", 1, 409);
  await loadAppConfig(true).catch(() => null);
  console.log(`[setup] app ${conv.slug} claimed for ${conv.owner.login}`);
  return redirect(installUrl(conv.slug, conv.owner.id, encodeState(ret)));
}

/** GET /setup/installed: confirm the installation with the app's own key (the query string is never trusted), store it, go back. */
export async function installed(req: Request, fetchImpl: FetchLike): Promise<Response> {
  const bad = notConfigurable();
  if (bad) return bad;
  const q = new URL(req.url).searchParams;
  const ret = decodeState(q.get("state"));
  const origin = deployedBaseUrl(req.url);
  const st = await readStore();
  if (st === "unavailable") return storeMissing();
  if (!st) return redirect(`${origin}/`);
  let inst;
  try { inst = await findInstallation(st.config, st.config.repo, fetchImpl); }
  catch (e) {
    if (e instanceof AppError && e.code === "not_installed") {
      return page("Your repository wasn't chosen", 2, `<h1>Your Harold repository wasn't chosen</h1>
<p class="err">The app is not installed on <code>${esc(st.config.repo)}</code>. Install it again and choose that repository.</p>
<p><a class="btn" href="${esc(installUrl(st.config.slug, st.config.owner.id, encodeState(ret)))}">Try again on GitHub</a></p>`, 400);
    }
    console.error(`[setup] installation check failed: ${(e as Error).message}`);
    return problem("GitHub couldn't be checked", "GitHub did not answer as expected. Wait a moment and open this page again.", 2, 502);
  }
  if (inst.account.id !== st.config.owner.id) return problem("That installation isn't yours", "The app is installed under another account.", 2, 403);
  if (st.config.installationId !== inst.id) {
    const next: AppConfig = { ...st.config, installationId: inst.id, installedAt: new Date().toISOString() };
    const ok = await configStore().replace(next, st.etag).catch(e => { console.error(`[setup] could not store the installation: ${(e as Error).message}`); return false; });
    if (!ok) {
      const again = await loadAppConfig(true).catch(() => null);
      if (!again?.config.installationId) return problem("The installation couldn't be saved", "Open this page again to retry.", 2, 503);
    }
    await loadAppConfig(true).catch(() => null);
    console.log(`[setup] installation stored for ${st.config.repo}`);
  }
  return redirect(returnUrl(ret, origin));
}
