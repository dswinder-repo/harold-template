// Memos: one inbox per recipient under office/memos/. Writes are checked against the memo frontmatter, start-up lists the
// unhandled memos (all inboxes, or one), and harold_check warns about a memo left in an inbox for more than two days.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { memoFindings, parseSent, resolveInbox, slugOf } from "../../src/memos.js";
import { parseProjectMap } from "../../src/orientation.js";
import { MAP } from "./harold-fixtures.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const memo = (f: Record<string, string | undefined>, title = "Hiring plan", body = "Can we hire a second designer in January?") =>
  `---\n${Object.entries(f).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n# ${title}\n\n${body}\n`;
const VALID = { type: "memo", to: "chief-of-staff", from: "the owner's desk", sent: "2026-12-16T09:00Z", thinking: "false" };
const COS = "office/memos/chief-of-staff/2026-12-16 0900 Hiring plan.md";
const ATLAS = "office/memos/atlas/2026-12-17 1330 Loan wording.md";
const twoMemos = () => {
  gh.files.set(ATLAS, memo({ type: "memo", to: "Atlas", from: "the owner's desk", sent: "2026-12-17T13:30Z", thinking: "true", about: "H-12" }, "Loan wording", "Thinking aloud: the guarantee wording feels too strong."));
  gh.files.set(COS, memo(VALID));
};
const startHere = async (args: Record<string, unknown> = {}) => {
  const r = await call("harold_start_here", args);
  expect(r.isError).toBeFalsy();
  return r.content![0].text as string;
};
const section = (text: string) => text.match(/## Unhandled memos[^\n]*\n[\s\S]*?(?=\n## |$)/)?.[0] ?? "";

describe("memo filing check", () => {
  it("accepts a well-formed memo, with or without about", async () => {
    const r = await call("file_write", { path: COS, text: memo(VALID) });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect((r.structuredContent as any).warnings ?? []).toEqual([]);
    const a = await call("file_write", { path: ATLAS, text: memo({ ...VALID, to: "Atlas", sent: "2026-12-17T13:30:15Z", thinking: "true", about: "[[Atlas]]" }, "Loan wording") });
    expect(a.isError, a.content?.[0]?.text).toBeFalsy();
  });

  it("refuses a memo whose required fields are missing or misstated, with a numbered fix list", async () => {
    const r = await call("file_write", { path: COS, text: memo({ type: "note", sent: "2026-12-16 09:00", thinking: "yes" }) });
    expect(r.isError).toBe(true);
    const text = r.content![0].text as string;
    expect(text).toMatch(/filing/);
    expect(text).toMatch(/1\. memo frontmatter: type is "note": it must be "memo"/);
    for (const want of [/to is missing/, /from is missing/, /sent is "2026-12-16 09:00": it must be an ISO UTC time/, /thinking is "yes": it must be true or false/]) expect(text).toMatch(want);
    expect(gh.files.has(COS)).toBe(false);
  });

  it("refuses a memo with no frontmatter, no type, an impossible date or a bad about", () => {
    const checks = (t: string) => memoFindings(COS, t).filter(f => f.check === "format_memo").map(f => f.message);
    expect(checks("# Hiring plan\n\nText\n")).toHaveLength(1);
    expect(checks(memo({ ...VALID, type: undefined })).join()).toMatch(/type is missing/);
    expect(checks(memo({ ...VALID, sent: "2026-02-30T09:00Z" })).join()).toMatch(/sent is "2026-02-30T09:00Z"/);
    expect(checks(memo({ ...VALID, sent: "2026-12-16T09:00+01:00" })).join()).toMatch(/ISO UTC time/);
    expect(checks(memo({ ...VALID, thinking: undefined })).join()).toMatch(/thinking is missing/);
    expect(checks(memo({ ...VALID, about: "the loan" })).join()).toMatch(/about is "the loan"/);
    expect(checks(memo({ ...VALID, about: "H-12" }))).toEqual([]);
  });

  it("only warns about the inbox folder, the file name and the title", async () => {
    const r = await call("file_write", { path: "office/memos/Atlas Project/hiring.md", text: memo(VALID).replace(/^# .*$/m, "No title here") });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const w: string[] = (r.structuredContent as any).warnings;
    expect(w).toHaveLength(3);
    expect(w.join("\n")).toMatch(/inbox folder "Atlas Project"/);
    expect(w.join("\n")).toMatch(/file name should read/);
    expect(w.join("\n")).toMatch(/# <short title>/);
  });

  it("leaves other office files and memo READMEs alone", async () => {
    expect((await call("file_write", { path: "office/memos/README.md", text: "# Memos\n" })).isError).toBeFalsy();
    expect((await call("file_write", { path: "office/notes.md", text: "# Notes\n" })).isError).toBeFalsy();
  });

  it("reads sent times strictly", () => {
    expect(parseSent("2026-12-16T09:00Z")?.toISOString()).toBe("2026-12-16T09:00:00.000Z");
    expect(parseSent("2026-12-16T09:00:59Z")?.toISOString()).toBe("2026-12-16T09:00:59.000Z");
    for (const bad of ["2026-12-16", "2026-12-16T24:00Z", "2026-13-01T09:00Z", "2026-12-16T09:00", "16/12/2026 09:00"]) expect(parseSent(bad), bad).toBeNull();
  });
});

describe("harold_start_here: Unhandled memos", () => {
  it('says "none" when every inbox is empty, or there are no inboxes', async () => {
    expect(section(await startHere())).toBe("## Unhandled memos\n\nnone\n");
    gh.files.set("office/memos/README.md", "# Memos\n");
    expect(section(await startHere())).toBe("## Unhandled memos\n\nnone\n");
  });

  it("lists every inbox's memos, oldest first, with recipient, sent time, title, thinking flag and path", async () => {
    twoMemos();
    expect(section(await startHere())).toBe([
      "## Unhandled memos",
      "",
      `- chief-of-staff · 2026-12-16 09:00 UTC · Hiring plan · thinking: no · ${COS}`,
      `- atlas · 2026-12-17 13:30 UTC · Loan wording · thinking: yes · ${ATLAS}`,
      "",
      "The recipient handles each memo, files what belongs elsewhere, then deletes the file (file_remove).",
      "",
    ].join("\n"));
  });

  it("narrows to one inbox by chief-of-staff, or a project's name, alias or slug", async () => {
    twoMemos();
    const cos = section(await startHere({ inbox: "chief-of-staff" }));
    expect(cos).toMatch(/^## Unhandled memos \(chief-of-staff inbox\)/);
    expect(cos).toContain(COS); expect(cos).not.toContain(ATLAS);
    for (const q of ["Atlas", "the game", "atlas", "[[Atlas]]"]) {
      const s = section(await startHere({ inbox: q }));
      expect(s, q).toMatch(/^## Unhandled memos \(atlas inbox\)/);
      expect(s, q).toContain(ATLAS); expect(s, q).not.toContain(COS);
    }
  });

  it('says "none" for an empty inbox, and names an inbox it cannot resolve', async () => {
    gh.files.set(COS, memo(VALID));
    expect(section(await startHere({ inbox: "Acme" }))).toBe("## Unhandled memos (acme inbox)\n\nnone\n");
    expect(section(await startHere({ inbox: "Nowhere" }))).toBe('## Unhandled memos (Nowhere inbox)\n\nNo inbox matches "Nowhere": use chief-of-staff or a project\'s name or alias from the map.\n');
  });

  it("resolves inbox names through the map", () => {
    const entries = parseProjectMap(MAP);
    expect(resolveInbox("Chief of Staff", entries)).toBe("chief-of-staff");
    expect(resolveInbox("the company", entries)).toBe("acme");
    expect(resolveInbox("Atlas", [{ name: "Atlas", fields: { slug: "atlas-game" } }])).toBe("atlas-game");
    expect(slugOf("Café Ops & Growth")).toBe("cafe-ops-growth");
  });
});

describe("harold_check: memos left in an inbox", () => {
  it("warns about a memo more than two days old, and not about a newer one", async () => {
    twoMemos();
    gh.files.set("office/memos/atlas/2026-12-14 0800 Old question.md", memo({ ...VALID, to: "Atlas", sent: "2026-12-14T08:00Z" }, "Old question"));
    const r = (await call("harold_check", {})).structuredContent as any;
    const age = r.warnings.filter((w: any) => w.check === "memo_age");
    expect(age).toHaveLength(1);
    expect(age[0].path).toBe("office/memos/atlas/2026-12-14 0800 Old question.md");
    expect(age[0].message).toMatch(/unhandled for 3 days \(sent 2026-12-14 08:00 UTC\)/);
    expect(r.problems.filter((p: any) => /memo/.test(p.check))).toEqual([]);
  });

  it("says nothing when the inboxes are empty", async () => {
    const r = (await call("harold_check", {})).structuredContent as any;
    expect([...r.problems, ...r.warnings].filter((f: any) => /memo/.test(f.check))).toEqual([]);
  });
});
