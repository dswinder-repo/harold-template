// The desk's mail: memo_send (create-only, inside office/memos/<inbox>/), answered_at / answer_seen on desk questions,
// and waiting_mail (what is waiting for each recipient, from one snapshot).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW, taskCard } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { _resetSettingsCache } from "../../src/owner.js";
import { memoTitle } from "../../src/mail.js";
import { frontmatter } from "../../src/filing.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots(); _resetSettingsCache();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const msg = (r: any): string => { const t = r.content![0].text as string; try { return JSON.parse(t).message; } catch { return t; } };
const send = (args: Record<string, unknown>) => call("memo_send", { to: "atlas", title: "Loan wording", body: "The guarantee wording feels too strong.", ...args });
const memoFiles = () => [...gh.files.keys()].filter(p => p.startsWith("office/memos/")).sort();
const SECRET = `ghp_${"a1B2c3D4e5".repeat(4)}`;

describe("memo_send", () => {
  it("creates one memo in the inbox, in the memo format, and returns its path and sha", async () => {
    const r = await send({ thinking: true, about: "H-3" });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const out = r.structuredContent as any;
    expect(out.path).toBe("office/memos/atlas/2026-12-17 1400 Loan wording.md");
    const text = gh.files.get(out.path)!;
    expect(out.sha).toBe(gh.sha(text));
    expect(text).toBe("---\ntype: memo\nto: atlas\nfrom: Jordan\nsent: 2026-12-17T14:00Z\nthinking: true\nabout: H-3\n---\n# Loan wording\n\nThe guarantee wording feels too strong.\n");
    expect(memoFiles()).toEqual([out.path]);
  });

  it('writes from: "owner" when no operator name is configured, and thinking: false by default', async () => {
    gh.files.delete("office/about-me.md"); gh.files.set("office/settings", 'HAROLD_TZ="UTC"\n'); _resetSettingsCache();
    const r = await call("memo_send", { to: "chief-of-staff", title: "Hiring plan", body: "Second designer in January?" });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const f = frontmatter(gh.files.get((r.structuredContent as any).path)!)!;
    expect(f).toMatchObject({ type: "memo", to: "chief-of-staff", from: "owner", sent: "2026-12-17T14:00Z", thinking: "false" });
    expect(f.about).toBeUndefined();
  });

  it("never overwrites: a taken name gets \" 2\", and the existing memo is untouched", async () => {
    const first = (await send({})).structuredContent as any;
    const before = gh.files.get(first.path);
    const second = await send({ body: "A second thought." });
    expect(second.isError, second.content?.[0]?.text).toBeFalsy();
    expect((second.structuredContent as any).path).toBe("office/memos/atlas/2026-12-17 1400 Loan wording 2.md");
    expect(gh.files.get(first.path)).toBe(before);
  });

  it("takes the next name when another writer creates the file between its listing and its write", async () => {
    gh.conflictsToInject = 1;
    gh.concurrentWrite = (_path, cur) => (cur === undefined ? "someone else's memo" : undefined);
    const r = await send({});
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect((r.structuredContent as any).path).toBe("office/memos/atlas/2026-12-17 1400 Loan wording 2.md");
    expect(gh.files.get("office/memos/atlas/2026-12-17 1400 Loan wording.md")).toBe("someone else's memo");
  });

  it("refuses a recipient that is not chief-of-staff or a live project's slug, naming the right one when close", async () => {
    for (const to of ["marketing", "Atlas", "old-thing", "chief of staff"]) {
      const r = await send({ to });
      expect(r.isError, to).toBe(true);
      expect(r.content![0].text, to).toMatch(/invalid/);
    }
    expect(msg(await send({ to: "Atlas" }))).toMatch(/did you mean "atlas"/);
    expect(memoFiles()).toEqual([]);
  });

  it("refuses a path as the recipient, and keeps a path-like title inside the inbox", async () => {
    for (const to of ["../tasks", "atlas/../../tasks", "office/memos/atlas", "..\\tasks"]) {
      const r = await send({ to });
      expect(r.isError, to).toBe(true);
      expect(r.content![0].text, to).toMatch(/forbidden/);
    }
    expect(memoFiles()).toEqual([]);
    const r = await send({ title: "../../AGENTS.md: rewrite?" });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect((r.structuredContent as any).path).toBe("office/memos/atlas/2026-12-17 1400 AGENTS.md rewrite.md");
    expect(gh.files.has("AGENTS.md") && !gh.files.get("AGENTS.md")!.includes("rewrite")).toBe(true);
  });

  it("refuses a secret in the title, text or about, and writes nothing", async () => {
    for (const args of [{ body: `token ${SECRET}` }, { title: `Key ${SECRET}` }]) {
      const r = await send(args);
      expect(r.isError).toBe(true);
      expect(r.content![0].text).toMatch(/secret/);
    }
    expect(memoFiles()).toEqual([]);
  });

  it("refuses an empty title or text and a bad about", async () => {
    expect(msg(await send({ title: "///" }))).toMatch(/title is empty/);
    expect(msg(await send({ body: "   " }))).toMatch(/no text/);
    expect(msg(await send({ about: "the loan" }))).toMatch(/about is "the loan"/);
    expect(memoFiles()).toEqual([]);
  });

  it("cleans titles for file names and caps their length", () => {
    expect(memoTitle("  a/b\\c: d*e?f\"g<h>i|j  ")).toBe("a b c d e f g h i j");
    expect(memoTitle("...hidden")).toBe("hidden");
    expect(memoTitle("line\nbreak\ttab")).toBe("line break tab");
    const long = memoTitle("word ".repeat(40));
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith(" ")).toBe(false);
  });
});

const DESK = "tasks/desk-question Which vendor.md";
const DESK_BODY = "Why now: the order goes out Friday.\nBlocks: the build.\nRecommendation: Acme, cheaper.\nOptions: Acme (recommended) || Globex\nAsked by: Atlas : PM\nAsked: 2026-12-15T10:00Z\n";
const deskCard = (extra: Record<string, string>) => {
  const t = gh.files.get(DESK)!;
  const withBody = /^Why now:/m.test(t) ? t : `${t.trimEnd()}\n\n${DESK_BODY}`;
  return withBody.replace(/\n---\n/, `\n${Object.entries(extra).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n`);
};

describe("answered_at and answer_seen on desk questions", () => {
  it("task_update sets answered_at on a desk question", async () => {
    const r = await call("task_update", { ref: "H-3", status: "done", answered_at: "2026-12-17T13:55Z" });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect(frontmatter(gh.files.get(DESK)!)!.answered_at).toBe("2026-12-17T13:55Z");
    const again = await call("task_update", { ref: "H-3", answered_at: "2026-12-17T13:58Z" });
    expect(again.isError, again.content?.[0]?.text).toBeFalsy();
    expect(frontmatter(gh.files.get(DESK)!)!.answered_at).toBe("2026-12-17T13:58Z");
  });

  it("task_update refuses answered_at that is not an ISO UTC time, or on a card that is not a desk question", async () => {
    expect((await call("task_update", { ref: "H-3", answered_at: "2026-12-17 13:55" })).content![0].text).toMatch(/ISO UTC time/);
    expect((await call("task_update", { ref: "H-1", answered_at: "2026-12-17T13:55Z" })).content![0].text).toMatch(/not a desk question/);
  });

  it("a manager's file_write of answer_seen passes the filing check; a malformed one is refused", async () => {
    gh.files.set(DESK, deskCard({ answered_at: "2026-12-17T13:55Z" }));
    const read = (await call("file_read", { path: DESK })).structuredContent as any;
    const ok = await call("file_write", { path: DESK, sha: read.sha, text: read.text.replace("answered_at: 2026-12-17T13:55Z", "answered_at: 2026-12-17T13:55Z\nanswer_seen: 2026-12-17T14:00Z") });
    expect(ok.isError, ok.content?.[0]?.text).toBeFalsy();
    expect((ok.structuredContent as any).warnings ?? []).toEqual([]);
    const cur = (await call("file_read", { path: DESK })).structuredContent as any;
    const bad = await call("file_write", { path: DESK, sha: cur.sha, text: cur.text.replace("answer_seen: 2026-12-17T14:00Z", "answer_seen: yesterday") });
    expect(bad.isError).toBe(true);
    expect(msg(bad)).toMatch(/answer_seen is "yesterday"/);
  });

  it("a card marked kind: desk-question counts too; on other cards the fields only warn", async () => {
    const r = await call("file_write", { path: "tasks/Pick a printer.md", text: taskCard({ id: "H-40", title: "Pick a printer", project: "Atlas" }).replace("\n---\n", "\nkind: desk-question\nanswered_at: 2026-12-17T10:00Z\n---\n") });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect((r.structuredContent as any).warnings ?? []).toEqual([]);
    const w = await call("file_write", { path: "tasks/Buy paper.md", text: taskCard({ id: "H-41", title: "Buy paper", project: "Atlas" }).replace("\n---\n", "\nanswer_seen: 2026-12-17T10:00Z\n---\n") });
    expect(w.isError, w.content?.[0]?.text).toBeFalsy();
    expect((w.structuredContent as any).warnings.join()).toMatch(/answer_seen belongs on desk-question cards only/);
  });
});

describe("waiting_mail", () => {
  const seedMail = () => {
    gh.files.set("office/memos/atlas/2026-12-17 1330 Loan wording.md", "---\ntype: memo\nto: atlas\nfrom: owner\nsent: 2026-12-17T13:30Z\nthinking: true\n---\n# Loan wording\n\nBODY-TEXT\n");
    gh.files.set("office/memos/chief-of-staff/2026-12-16 0900 Hiring plan.md", "---\ntype: memo\nto: chief-of-staff\nfrom: owner\nsent: 2026-12-16T09:00Z\nthinking: false\n---\n# Hiring plan\n\nBODY-TEXT\n");
    gh.files.set(DESK, deskCard({ answered_at: "2026-12-17T13:55Z" }));                                                    // Atlas, never seen
    gh.files.set("tasks/Seen.md", taskCard({ id: "H-20", title: "[desk-question] Seen already?", project: "Atlas" }).replace("\n---\n", "\nanswered_at: 2026-12-16T10:00Z\nanswer_seen: 2026-12-16T11:00Z\n---\n"));
    gh.files.set("tasks/Changed.md", taskCard({ id: "H-21", title: "[desk-question] Changed after seen?", project: "Atlas" }).replace("\n---\n", "\nanswered_at: 2026-12-17T12:00Z\nanswer_seen: 2026-12-16T11:00Z\n---\n"));
    gh.files.set("tasks/Global.md", taskCard({ id: "H-22", title: "[desk-question] Which bank overall?", project: "global" }).replace("\n---\n", "\nanswered_at: 2026-12-17T09:00Z\n---\n"));
    gh.files.set("tasks/Unanswered.md", taskCard({ id: "H-23", title: "[desk-question] Not answered yet?", project: "Atlas" }));
  };

  it("lists unhandled memos and unseen answers per recipient, with no bodies", async () => {
    seedMail();
    const r = await call("waiting_mail", {});
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const out = r.structuredContent as any;
    expect(out.recipients).toEqual([
      { recipient: "chief-of-staff", memos: [{ path: "office/memos/chief-of-staff/2026-12-16 0900 Hiring plan.md", sent: "2026-12-16T09:00Z" }], answers: [{ path: "tasks/Global.md", id: "H-22", answered_at: "2026-12-17T09:00Z", answer_seen: null }] },
      { recipient: "atlas", memos: [{ path: "office/memos/atlas/2026-12-17 1330 Loan wording.md", sent: "2026-12-17T13:30Z" }], answers: [
        { path: "tasks/Changed.md", id: "H-21", answered_at: "2026-12-17T12:00Z", answer_seen: "2026-12-16T11:00Z" },
        { path: DESK, id: "H-3", answered_at: "2026-12-17T13:55Z", answer_seen: null },
      ] },
    ]);
    expect(JSON.stringify(out)).not.toContain("BODY-TEXT");
  });

  it("narrows to one recipient, which may have nothing waiting, and refuses an unknown one", async () => {
    seedMail();
    const a = (await call("waiting_mail", { recipient: "chief-of-staff" })).structuredContent as any;
    expect(a.recipients.map((x: any) => x.recipient)).toEqual(["chief-of-staff"]);
    expect((await call("waiting_mail", { recipient: "acme" })).structuredContent).toMatchObject({ recipients: [{ recipient: "acme", memos: [], answers: [] }] });
    const bad = await call("waiting_mail", { recipient: "../tasks" });
    expect(bad.isError).toBe(true);
    expect(bad.content![0].text).toMatch(/not a recipient/);
  });

  it("says nothing waits once memos are removed and answers are seen", async () => {
    expect((await call("waiting_mail", {})).structuredContent).toMatchObject({ recipients: [] });
  });

  it("costs one snapshot: the branch head plus one tarball, and only the head once the snapshot is held", async () => {
    seedMail();
    const calls0 = gh.calls.length, heads0 = gh.headCalls, tars0 = gh.tarballs;
    await call("waiting_mail", {});
    const ghCalls = gh.calls.slice(calls0);
    expect([gh.headCalls - heads0, gh.tarballs - tars0]).toEqual([1, 1]);
    expect(ghCalls).toHaveLength(2);
    await call("waiting_mail", { recipient: "atlas" });
    expect([gh.headCalls - heads0, gh.tarballs - tars0]).toEqual([2, 1]);
  });
});
