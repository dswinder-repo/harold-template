import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub, tarballOf } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW } from "./work-fixtures.js";
import { clearSnapshots, filesFromTarball, untar } from "../../src/snapshot.js";
import { parseQuery } from "../../src/search.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

describe("tarball snapshot", () => {
  it("reads a GitHub-style tar: pax global header, top folder stripped, long names, text only", () => {
    const long = `projects/${"Very Long Organisation Name ".repeat(3)}/Project/${"x".repeat(40)}.md`;
    const files = new Map([["a.md", "# A"], [long, "# Long"], ["img.png", "binary"], ["office/settings", "HAROLD_TZ=x"], ["bin/harold", "code"]]);
    const names = [...untar(Buffer.from(require("node:zlib").gunzipSync(tarballOf(files))))].map(f => f.path);
    expect(names).toContain(long);
    const kept = filesFromTarball(tarballOf(files)).files;
    expect([...kept.keys()].sort()).toEqual(["a.md", long, "office/settings"].sort());
    expect(kept.get(long)).toBe("# Long");
  });

  it("is downloaded once per commit: unchanged repository, no second download; a push means a fresh one", async () => {
    await call("harold_search", { query: "guarantee" });
    await call("harold_search", { query: "loan" });
    await call("harold_where", { topic: "Atlas" });
    expect(gh.tarballs).toBe(1);
    expect(gh.headCalls).toBe(3);
    await call("file_write", { path: "research/New note.md", text: "---\ntags: [intel]\nproject: Atlas\n---\n# New note\n\n## Summary\n\nzebra\n\n## Detail\n\nx\n\n## What It Means for Us\n\nx\n\n## Sources\n\nx\n\n## Related\n\nx\n" });
    const r = await call("harold_search", { query: "zebra" });
    expect(gh.tarballs).toBe(2);
    expect(r.structuredContent!.hits[0].path).toBe("research/New note.md");
  });
});

describe("harold_search", () => {
  it("is read-only and ranks, with path, type, heading, snippet and linked notes", async () => {
    const tool = (await h.client.listTools()).tools.find(t => t.name === "harold_search")!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    const r = await call("harold_search", { query: "guarantee" });
    const hits = r.structuredContent!.hits as any[];
    expect(hits.map(x => x.path)).toEqual(expect.arrayContaining(["research/Loan structures.md", "meetings/2026-12-15 Atlas kickoff.md"]));
    const top = hits[0];
    expect(top.snippet.toLowerCase()).toContain("guarantee");
    expect(top.type).toMatch(/research|meeting/);
    expect(top.heading).toBeTruthy();
    expect(hits.find(x => x.path === "research/Loan structures.md").linked[0].path).toBe("projects/Acme/Atlas/Atlas.md");
    expect(r.structuredContent!.as_of).toHaveLength(7);
  });
  it("ranks a title hit above a body mention", async () => {
    gh.files.set("research/Zebra notes.md", "# Zebra notes\n\nstripes");
    gh.files.set("research/Other.md", "# Other\n\nA zebra appears once in a long text. " + "filler ".repeat(40));
    const r = await call("harold_search", { query: "zebra" });
    expect(r.structuredContent!.hits[0].path).toBe("research/Zebra notes.md");
  });
  it("filters by type, matches phrases and word starts, and requires all words unless told otherwise", async () => {
    expect((await call("harold_search", { query: "guarantee", types: ["meeting"] })).structuredContent!.hits.map((x: any) => x.path)).toEqual(["meetings/2026-12-15 Atlas kickoff.md"]);
    expect((await call("harold_search", { query: '"construction loan"' })).structuredContent!.total).toBe(2);
    expect((await call("harold_search", { query: '"loan construction"' })).structuredContent!.total).toBe(0);
    expect((await call("harold_search", { query: "guarant*" })).structuredContent!.total).toBeGreaterThan(0);
    expect((await call("harold_search", { query: "guarant" })).structuredContent!.total).toBe(0);
    const any = await call("harold_search", { query: "guarantee nonexistentword" });
    expect(any.structuredContent!.hits.length).toBeGreaterThan(0);
    expect(any.structuredContent!.matched).toMatch(/any word/);
  });
  it("parses queries", () => {
    expect(parseQuery('a "b c" d* OR').terms.map(t => [t.text, t.phrase, t.prefix])).toEqual([["a", false, false], ["b c", true, false], ["d", false, true]]);
    expect(parseQuery("a OR b").any).toBe(true);
  });
  it("answers an empty result plainly and honours limit", async () => {
    expect((await call("harold_search", { query: "qqqqzzzz" })).structuredContent!.hits).toEqual([]);
    expect((await call("harold_search", { query: "atlas", limit: 2 })).structuredContent!.hits).toHaveLength(2);
  });
});

describe("harold_related", () => {
  it("shows links, backlinks, staleness and broken links", async () => {
    gh.files.set("research/Stale one.md", "---\ntags: [intel]\nlast_updated: 2026-01-01\n---\n# Stale one\n\nSee [[Atlas]] and [[Nobody Home]].");
    const tool = (await h.client.listTools()).tools.find(t => t.name === "harold_related")!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: true });
    const r = (await call("harold_related", { note_or_topic: "Atlas" })).structuredContent!;
    expect(r.found).toBe(true);
    expect(r.note.path).toBe("projects/Acme/Atlas/Atlas.md");
    const by = Object.fromEntries((r.neighbours as any[]).map(n => [n.path, n]));
    expect(by["meetings/2026-12-15 Atlas kickoff.md"].relation).toBe("linked from");
    expect(by["people/Sam Lee.md"].relation).toBe("both");
    expect(r.stale).toContain("research/Stale one.md");
    const s = (await call("harold_related", { note_or_topic: "Stale one" })).structuredContent!;
    expect(s.gaps.broken_links).toEqual(["Nobody Home"]);
  });
  it("finds a note by alias or topic and follows a second degree", async () => {
    const r = (await call("harold_related", { note_or_topic: "Sammy", depth: 2 })).structuredContent!;
    expect(r.note.path).toBe("people/Sam Lee.md");
    expect((await call("harold_related", { note_or_topic: "construction loan guarantee" })).structuredContent!.found).toBe(true);
    expect((await call("harold_related", { note_or_topic: "qqqqzzzz" })).structuredContent!.found).toBe(false);
    const d2 = (await call("harold_related", { note_or_topic: "meetings/2026-12-15 Atlas kickoff.md", depth: 2 })).structuredContent!;
    expect(d2.second_degree).toBeDefined();
  });
});
