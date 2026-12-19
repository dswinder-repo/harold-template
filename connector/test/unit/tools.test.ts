import { beforeEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../../src/app.js";
import { HaroldRepo } from "../../src/github.js";
import { TOOL_NAMES, WRITABLE_DIRS, type ToolDeps } from "../../src/tools.js";
import { mintPat } from "../../src/pat.js";
import { tokenKey } from "../../src/config.js";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { resetInstructionsCache } from "../../src/instructions.js";

const BASE = "https://harold-connector.example.com";
let gh: FakeGithub;
let client: Client;
let branches: string[];

async function connect(): Promise<Client> {
  resetInstructionsCache();
  const tools: ToolDeps = {
    repoFor: ctx => {
      const r = new HaroldRepo(String((ctx.http?.authInfo?.extra as { gh: string }).gh), "owner-login/harold", "main", gh.fetch);
      const wb = r.withBranch.bind(r);
      r.withBranch = (b: string) => { branches.push(b); return wb(b); };
      return r;
    },
  };
  const app = createApp({ fetch: gh.fetch, tools });
  const pat = mintPat(tokenKey(), { name: "t", days: 1, login: OWNER.login, uid: OWNER.id, gh: "tok-owner" }).token;
  const c = new Client({ name: "tools-test", version: "1.0.0" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    fetch: async (u, init) => app.fetch(u instanceof Request ? u : new Request(u, init)),
    requestInit: { headers: { Authorization: `Bearer ${pat}` } },
  }));
  return c;
}

type R = { structuredContent?: Record<string, any>; isError?: boolean };
const call = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as R;

beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  gh = new FakeGithub();
  gh.users.set("tok-owner", OWNER);
  gh.files.set("tasks/A.md", "---\ntags: [task]\n---\na");
  gh.files.set("tasks/B b.md", "---\ntags: [task]\n---\nb");
  gh.files.set("tasks/sub/C.md", "c");
  gh.files.set("office/projects.md", "## Harold\n");
  branches = [];
  client = await connect();
  branches.length = 0; // the handshake reads the playbooks on the default branch for the server instructions
});

// Cards the filing checks accept (tasks need frontmatter).
const card = (body: string) => `---\ntags: [task]\n---\n${body}`;

describe("tool list", () => {
  it("exposes the start tool, the five file tools, the nine working tools and the two mail tools", async () => {
    expect((await client.listTools()).tools.map(t => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    expect(TOOL_NAMES).toHaveLength(22);
    expect(TOOL_NAMES[0]).toBe("harold_start_here");
  });
});

describe("file_list / file_read / file_read_many", () => {
  it("lists only files directly in the folder, with shas", async () => {
    const r = await call("file_list", { dir: "tasks" });
    expect(r.structuredContent!.files).toEqual([
      { path: "tasks/A.md", name: "A.md", sha: gh.sha("---\ntags: [task]\n---\na") },
      { path: "tasks/B b.md", name: "B b.md", sha: gh.sha("---\ntags: [task]\n---\nb") },
    ]);
    expect((await call("file_list", { dir: "nope" })).structuredContent!.files).toEqual([]);
  });
  it("reads a file, and says found false for a missing one", async () => {
    const r = await call("file_read", { path: "office/projects.md" });
    expect(r.structuredContent).toEqual({ found: true, text: "## Harold\n", sha: gh.sha("## Harold\n") });
    expect((await call("file_read", { path: "office/none.md" })).structuredContent).toEqual({ found: false });
  });
  it("reads many in order, with missing files marked, in one GraphQL call per folder", async () => {
    gh.calls.length = 0;
    const r = await call("file_read_many", { paths: ["tasks/B b.md", "tasks/missing.md", "office/projects.md", "nodir/x.md", "tasks/A.md"] });
    const files = r.structuredContent!.files;
    expect(files.map((f: any) => [f.path, f.found])).toEqual([["tasks/B b.md", true], ["tasks/missing.md", false], ["office/projects.md", true], ["nodir/x.md", false], ["tasks/A.md", true]]);
    expect(files[0]).toMatchObject({ text: "---\ntags: [task]\n---\nb", sha: gh.sha("---\ntags: [task]\n---\nb") });
    expect(gh.calls.filter(c => c === "GRAPHQL")).toHaveLength(3);
    expect(gh.calls.filter(c => c.startsWith("GET /repos") && c.includes("/contents/"))).toHaveLength(0);
  });
  it("uses the configured cards branch by default and the given ref when named", async () => {
    await call("file_list", { dir: "tasks" });
    await call("file_read", { path: "tasks/A.md", ref: "feature-x" });
    expect(branches).toEqual(["main", "feature-x"]);
    expect((await call("file_read", { path: "tasks/A.md", ref: "../x" })).isError).toBe(true);
  });
});

describe("file_write", () => {
  it("creates a file, and refuses to create over an existing one (conflict)", async () => {
    const r = await call("file_write", { path: "tasks/New.md", text: card("hello"), message: "H-1: new" });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent!.sha).toBe(gh.sha(card("hello")));
    expect(gh.files.get("tasks/New.md")).toBe(card("hello"));
    expect(gh.puts.at(-1)).toMatchObject({ path: "tasks/New.md", message: "H-1: new", branch: "main" });
    const again = await call("file_write", { path: "tasks/New.md", text: card("other") });
    expect(again.isError).toBe(true);
    expect(again.structuredContent!.code).toBe("conflict");
    expect(gh.files.get("tasks/New.md")).toBe(card("hello"));
  });
  it("replaces only at the current sha (compare and swap)", async () => {
    const old = gh.sha("---\ntags: [task]\n---\na");
    const r = await call("file_write", { path: "tasks/A.md", text: card("v2"), sha: old });
    expect(r.structuredContent!.sha).toBe(gh.sha(card("v2")));
    expect(gh.files.get("tasks/A.md")).toBe(card("v2"));
    const stale = await call("file_write", { path: "tasks/A.md", text: card("v3"), sha: old });
    expect(stale.isError).toBe(true);
    expect(stale.structuredContent!.code).toBe("conflict");
    expect(gh.files.get("tasks/A.md")).toBe(card("v2"));
  });
  it("reports a conflict when someone writes between the read and the write", async () => {
    gh.conflictsToInject = 1;
    gh.concurrentWrite = () => "someone else";
    const r = await call("file_write", { path: "tasks/A.md", text: card("mine"), sha: gh.sha("---\ntags: [task]\n---\na") });
    expect(r.structuredContent!.code).toBe("conflict");
    expect(gh.files.get("tasks/A.md")).toBe("someone else");
  });
  it("returns conflict when the file was removed meanwhile (sha given, file gone), whichever status GitHub uses", async () => {
    for (const is404 of [false, true]) {
      gh.shaOnMissingIs404 = is404;
      const r = await call("file_write", { path: "tasks/Gone.md", text: card("x"), sha: gh.sha("old") });
      expect(r.isError).toBe(true);
      expect(r.structuredContent!.code).toBe("conflict");
    }
    expect(gh.files.has("tasks/Gone.md")).toBe(false);
  });
  it("refuses secrets and oversized files", async () => {
    expect((await call("file_write", { path: "tasks/S.md", text: "key ghp_" + "a".repeat(36) })).structuredContent!.code).toBe("secret");
    expect((await call("file_write", { path: "tasks/Big.md", text: "x".repeat(1_000_001) })).structuredContent!.code).toBe("too_large");
    expect(gh.files.has("tasks/S.md")).toBe(false);
  });
  it("allows every knowledge folder", async () => {
    // x.txt is not a record, so no record format applies; the folder rule is what is under test
    for (const d of WRITABLE_DIRS) expect((await call("file_write", { path: `${d}/x.txt`, text: "ok" })).isError).toBeFalsy();
  });
});

describe("file_remove", () => {
  it("removes at the given sha, and conflicts on a stale one", async () => {
    const stale = await call("file_remove", { path: "tasks/A.md", sha: "0".repeat(40) });
    expect(stale.structuredContent!.code).toBe("conflict");
    expect(gh.files.has("tasks/A.md")).toBe(true);
    const r = await call("file_remove", { path: "tasks/A.md", sha: gh.sha("---\ntags: [task]\n---\na"), message: "H-1: delete card" });
    expect(r.structuredContent!.removed).toBe(true);
    expect(gh.files.has("tasks/A.md")).toBe(false);
    expect(gh.deletes.at(-1)).toMatchObject({ path: "tasks/A.md", message: "H-1: delete card", branch: "main" });
  });
  it("returns conflict, not not_found, when a sha is given and the file is already gone", async () => {
    const r = await call("file_remove", { path: "tasks/Gone.md", sha: gh.sha("old") });
    expect(r.structuredContent!.code).toBe("conflict");
  });
  it("removes the current version when no sha is given, and says not_found for a missing file", async () => {
    expect((await call("file_remove", { path: "tasks/B b.md" })).isError).toBeFalsy();
    expect(gh.files.has("tasks/B b.md")).toBe(false);
    expect((await call("file_remove", { path: "tasks/B b.md" })).structuredContent!.code).toBe("not_found");
  });
});

describe("path safety", () => {
  it("refuses traversal and absolute paths on every tool", async () => {
    for (const path of ["../etc/passwd", "tasks/../bin/harold", "~/x", "C:/x", "tasks/./A.md"]) {
      for (const [name, args] of [["file_read", { path }], ["file_write", { path, text: "x" }], ["file_remove", { path }], ["file_list", { dir: path }], ["file_read_many", { paths: [path] }]] as const) {
        const r = await call(name, args);
        expect(r.isError, `${name} ${path}`).toBe(true);
      }
    }
    expect(gh.puts).toHaveLength(0);
  });
  it("refuses writes and removals to machinery and to folders outside the knowledge folders", async () => {
    for (const path of ["bin/harold", "tools/desk/data.js", ".github/workflows/x.yml", "CLAUDE.md", "projects/Acme/CLAUDE.md", "projects/Acme/AGENTS.md", "README.md", "vault/people/x.md", "notes.md"]) {
      gh.files.set(path.replace("tasks/../", ""), "old");
      const w = await call("file_write", { path, text: "new", sha: gh.sha("old") });
      expect(w.structuredContent!.code, path).toBe("forbidden");
      if (!path.includes("..")) expect((await call("file_remove", { path })).structuredContent!.code, path).toBe("forbidden");
    }
    expect(gh.puts).toHaveLength(0);
    expect(gh.deletes).toHaveLength(0);
  });
  it("still reads outside the write folders", async () => {
    gh.files.set("bin/x", "p");
    expect((await call("file_read", { path: "bin/x" })).structuredContent!.found).toBe(true);
  });
  it("writes to roles, playbooks, formats, archive and AGENTS.md through the same tool", async () => {
    for (const [path, text] of [["archive/tasks/Old.md", "old card"], ["AGENTS.md", "# Harold\n"], ["formats/note.md", "# Note\n"]] as const) {
      const w = await call("file_write", { path, text });
      expect(w.isError, path).toBeFalsy();
      expect(gh.files.get(path)).toBe(text);
    }
  });
});
