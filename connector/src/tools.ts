// MCP tool surface: five file tools, a 1:1 mapping onto the Harold desk's data-layer transport
// (list, read, write, remove, readMany). Reads are readOnlyHint; file_write is a non-destructive write;
// file_remove is marked destructive. Errors carry a stable code (see FileToolError) in structuredContent.

import type { McpServer, ServerContext, CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { personalize } from "./owner.js";
import { repoConfig } from "./config.js";
import { cachedAppConfig, deploymentMode } from "./appstore.js";
import { installationToken } from "./ghapp.js";
import type { FetchLike } from "./identity.js";
import { GithubError, HaroldRepo } from "./github.js";
import { FileToolError, READ, REMOVE, WRITE, asConflict, guard, refField, refOf, safePath } from "./toolkit.js";
import { secretScan } from "./text.js";
import { runFilingChecks, refusalMessage } from "./filing.js";
import { buildStartPack } from "./orientation.js";
import { MORE_TOOL_NAMES, registerMoreTools } from "./tools-more.js";
import { MAIL_TOOL_NAMES, registerMailTools } from "./tools-mail.js";

export interface ToolDeps {
  repoFor: (ctx: ServerContext) => HaroldRepo;
}

export function githubTokenFrom(ctx: ServerContext): string {
  const gh = (ctx.http?.authInfo?.extra as { gh?: unknown } | undefined)?.gh;
  if (typeof gh !== "string" || !gh) throw new Error("Not authenticated: no GitHub authorization on this request");
  return gh;
}

/** GitHub App mode: an installation token scoped to the Harold repository, minted from the app's key (never a user token). */
export function installationTokenSource(ctx: ServerContext, fetchImpl: FetchLike = (i, init) => fetch(i, init)): () => Promise<string> {
  if (!ctx.http?.authInfo) throw new Error("Not authenticated: no sign-in on this request");
  return async () => {
    const a = cachedAppConfig();
    if (!a || !a.installationId) throw new Error("This Harold connector is not set up yet: open its address in a browser to finish setup");
    return installationToken(a, a.installationId, a.repo, fetchImpl);
  };
}

export const defaultDeps: ToolDeps = {
  repoFor: ctx => {
    const c = repoConfig();
    const token = deploymentMode() === "github-app" ? installationTokenSource(ctx) : githubTokenFrom(ctx);
    return new HaroldRepo(token, c.repo, c.branch);
  },
};

export const FILE_TOOL_NAMES = ["harold_start_here", "file_list", "file_read", "file_read_many", "file_write", "file_remove"] as const;
export const TOOL_NAMES = [...FILE_TOOL_NAMES, ...MORE_TOOL_NAMES, ...MAIL_TOOL_NAMES] as const;

/** Top-level folders the connector may write to or remove from. Roles, playbooks, formats, AGENTS.md and archive/ are
 *  writable too, through the same file tools and the same filing checks (one way in). bin/, tools/, .github/ and
 *  CLAUDE.md are machinery and change only in a code session. */
export const WRITABLE_DIRS = ["tasks", "people", "companies", "projects", "meetings", "office", "research", "daily", "roles", "playbooks", "formats", "archive"] as const;
/** The one root file that may be written. */
export const WRITABLE_ROOT_FILES = ["AGENTS.md"] as const;
const MACHINERY = /^(bin|tools|\.github|\.git)(\/|$)|(^|\/)CLAUDE\.md$/i;
export const MAX_WRITE_BYTES = 1_000_000;
export const MAX_READ_MANY = 200;

function writablePath(p: string): string {
  const s = safePath(p);
  if (!s || s.endsWith("/")) throw new FileToolError("invalid", "A file path is required");
  if (MACHINERY.test(s)) throw new FileToolError("forbidden", `${s} is part of Harold's machinery (bin/, tools/, .github/, CLAUDE.md) and is only changed in a code session.`);
  if ((WRITABLE_ROOT_FILES as readonly string[]).includes(s)) return s;
  const top = s.split("/")[0];
  if (/(^|\/)AGENTS\.md$/i.test(s) || !s.includes("/") || !(WRITABLE_DIRS as readonly string[]).includes(top)) {
    throw new FileToolError("forbidden", `Writes are limited to these folders: ${WRITABLE_DIRS.join(", ")}. ${s} is outside them.`);
  }
  return s;
}

const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

export function registerTools(server: McpServer, deps: ToolDeps = defaultDeps) {
  const repoAt = (ctx: ServerContext, ref?: string) => deps.repoFor(ctx).withBranch(refOf(ref));

  server.registerTool("harold_start_here", {
    title: "Harold: start here",
    description: personalize("Call this at the start of every conversation, before anything else. It loads who the owner is, their projects and how they work, including how to work with them (their About Me page, in full): the constitution (AGENTS.md), the project map, the roles (each with what it is for) and the names of the playbooks, and the current date and time in their time zone (HAROLD_TZ in office/settings) with a short alert summary (overdue tasks, follow-ups past due, what is waiting on them) and the unhandled memos in every inbox, oldest first (recipient, sent time, title, thinking flag, path). Read-only. inbox (optional: chief-of-staff, or a project's name or alias) lists only that inbox's memos; a project manager passes its project. Do not answer anything about their work, people, projects or commitments until you have it."),
    inputSchema: z.object({
      inbox: z.string().max(200).optional().describe("Only this inbox's memos: chief-of-staff, or a project's name or alias from the map"),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ inbox, ref }, ctx) => guard(async () => {
    const pack = await buildStartPack(repoAt(ctx, ref), new Date(), { inbox });
    return { __text: pack.text };
  }));

  server.registerTool("file_list", {
    title: "List files in a folder",
    description: personalize("List the files directly inside one folder of Harold's repository (subfolders are not included). Returns {files: [{path, name, sha}]}; a folder that does not exist gives an empty list. Use '' for the repository root."),
    inputSchema: z.object({ dir: z.string().max(400).describe("Repo-relative folder, e.g. 'tasks'"), ref: refField }),
    annotations: READ,
  }, async ({ dir, ref }, ctx) => guard(async () => {
    const d = safePath(dir, "dir");
    return { files: await repoAt(ctx, ref).listFiles(d) };
  }));

  server.registerTool("file_read", {
    title: "Read a file",
    description: personalize("Read one text file by repo-relative path. Returns {found: true, text, sha}, or {found: false} when the file does not exist. Keep the sha: file_write needs it to replace the file safely."),
    inputSchema: z.object({ path: z.string().min(1).max(400).describe("Repo-relative path"), ref: refField }),
    annotations: READ,
  }, async ({ path, ref }, ctx) => guard(async () => {
    const p = safePath(path);
    if (!p) throw new FileToolError("invalid", "A file path is required");
    const f = await repoAt(ctx, ref).get(p);
    if (!f) return { found: false };
    if (f.kind === "dir") throw new FileToolError("invalid", `${p} is a folder: use file_list`);
    if (f.kind === "binary") throw new FileToolError("binary", `${p} is not a text file`);
    return { found: true, text: f.text, sha: f.sha };
  }));

  server.registerTool("file_read_many", {
    title: "Read many files",
    description: personalize(`Read up to ${MAX_READ_MANY} text files in one call, in the order asked. Returns {files: [{path, found, text?, sha?}]}; a missing (or non-text) file has found: false. Files in the same folder are fetched together.`),
    inputSchema: z.object({ paths: z.array(z.string().min(1).max(400)).max(MAX_READ_MANY).describe("Repo-relative paths"), ref: refField }),
    annotations: READ,
  }, async ({ paths, ref }, ctx) => guard(async () => {
    const repo = repoAt(ctx, ref);
    const clean = paths.map(p => safePath(p));
    if (clean.some(p => !p)) throw new FileToolError("invalid", "A file path is required");
    const byDir = new Map<string, string[]>();
    for (const p of new Set(clean)) byDir.set(dirOf(p), [...(byDir.get(dirOf(p)) || []), p]);
    const found = new Map<string, { text: string; sha: string } | null>();
    await Promise.all([...byDir].map(async ([dir, want]) => {
      const entries = await repo.folderTexts(dir);
      const byName = new Map((entries || []).map(e => [e.name, e]));
      await Promise.all(want.map(async p => {
        const e = byName.get(p.slice(p.lastIndexOf("/") + 1));
        if (!e) { found.set(p, null); return; }
        if (e.text !== null) { found.set(p, { text: e.text, sha: e.sha }); return; }
        // GraphQL cannot return it as text (large or binary): ask the contents API, which tells the two apart.
        const f = await repo.get(p);
        found.set(p, f && f.kind === "file" ? { text: f.text, sha: f.sha } : null);
      }));
    }));
    return { files: clean.map(p => { const f = found.get(p); return f ? { path: p, found: true, text: f.text, sha: f.sha } : { path: p, found: false }; }) };
  }));

  server.registerTool("file_write", {
    title: "Create or replace a file",
    description: personalize(`Write one text file as one commit. Without sha it creates the file and fails with code "conflict" if it already exists. With sha it replaces the file only if it is still at that sha (compare-and-swap); if anyone changed it, it fails with code "conflict" and nothing is written: re-read, re-apply the change, retry. Returns {sha, commit} and, when the page is acceptable but could be better, {warnings}. Before committing, the write is checked against Harold's filing rules (record format sections and frontmatter, project-page size and Current Status, lines cut with no archive copy, \"Waiting on the owner\" items with no open task, AI attribution in the message): a write that fails is refused with code \"filing\", a list of what is wrong and how to fix it, and nothing is written. Writes are limited to the folders ${WRITABLE_DIRS.join(", ")} and the file AGENTS.md; content that looks like a secret is refused.`),
    inputSchema: z.object({
      path: z.string().min(1).max(400).describe("Repo-relative path, e.g. 'tasks/Call the bank.md'"),
      text: z.string().describe("The full new text of the file"),
      sha: z.string().max(64).optional().describe("The sha from file_read/file_list: replace only if still at it. Omit to create only."),
      message: z.string().max(300).optional().describe("Commit message"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ path, text, sha, message, ref }, ctx) => guard(async () => {
    const p = writablePath(path);
    if (Buffer.byteLength(text, "utf8") > MAX_WRITE_BYTES) throw new FileToolError("too_large", `File is over ${MAX_WRITE_BYTES} bytes`);
    const hit = secretScan(text);
    if (hit) throw new FileToolError("secret", `Refused: the content looks like it contains a secret (pattern ${hit}). Secrets never go into the knowledge base; remove it and try again.`);
    const repo = repoAt(ctx, ref);
    const commitMessage = message?.trim() || `desk: ${sha ? "update" : "create"} ${p}`;
    const filing = await runFilingChecks(repo, { path: p, text, message: commitMessage }, { uniqueTaskId: true });
    if (filing.blocks.length) {
      throw new FileToolError("filing", refusalMessage(p, filing.blocks), {
        problems: filing.blocks.map(b => ({ check: b.check, message: b.message })),
        warnings: filing.warnings.map(w => w.message),
      });
    }
    try {
      const r = await repo.put(p, text, commitMessage, sha || undefined);
      return { sha: r.sha, commit: r.commit, ...(filing.warnings.length ? { warnings: filing.warnings.map(w => w.message) } : {}) };
    } catch (e) { return asConflict(e, p, !!sha); }
  }));

  server.registerTool("file_remove", {
    title: "Remove a file",
    description: personalize(`Delete one file as one commit (it stays in git history). With sha it deletes only if the file is still at that sha, else fails with code "conflict"; without sha it deletes the current version. A missing file fails with code "not_found" (or "conflict" when a sha was given: it was removed meanwhile). Same folder limits as file_write. Returns {removed: true, commit}.`),
    inputSchema: z.object({
      path: z.string().min(1).max(400).describe("Repo-relative path"),
      sha: z.string().max(64).optional().describe("The sha the file was read at"),
      message: z.string().max(300).optional().describe("Commit message"),
      ref: refField,
    }),
    annotations: REMOVE,
  }, async ({ path, sha, message, ref }, ctx) => guard(async () => {
    const p = writablePath(path);
    const repo = repoAt(ctx, ref);
    let at = sha || undefined;
    if (!at) {
      const cur = await repo.get(p);
      if (!cur || cur.kind === "dir") throw new FileToolError("not_found", `${p} does not exist`);
      at = cur.sha;
    }
    try {
      const r = await repo.del(p, message?.trim() || `desk: remove ${p}`, at);
      return { removed: true, commit: r.commit };
    } catch (e) {
      if (e instanceof GithubError && e.status === 404 && !sha) throw new FileToolError("not_found", `${p} does not exist`);
      return asConflict(e, p, !!sha);
    }
  }));

  registerMoreTools(server, deps);
  registerMailTools(server, deps);
}
