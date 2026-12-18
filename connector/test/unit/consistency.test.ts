// Five consistency checks over rules the formats already state: (a) an open task names a project, not an organization;
// (b) an open desk question carries the lines the desks read; (c) a project page names no closed task in Current Status
// or next_step; (d) next_step matches the Current Status "Next step" bullet; (e) a map entry noted archived or deleted
// has a status line. Each fires on write (warning) and in harold_check; (b) is refused by task_create and task_update.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { LABELS, MAP, caller, connectHarold, mapEntry, projectPage, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW, taskCard } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { closedRefFindings, deskQuestionFindings, mapStatusFindings, nextStepFindings, orgTaskFindings, plainForCompare } from "../../src/consistency.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const text = (r: any): string => r.content![0].text as string;
const warningsOf = (r: any): string[] => (r.structuredContent as any)?.warnings ?? [];
const checkAll = async () => { const r = (await call("harold_check", { scope: "all" })).structuredContent as any; return [...r.problems, ...r.warnings] as { check: string; severity: string; message: string; path?: string }[]; };
const DESK_LINES = "Why now: the order goes out Friday.\nBlocks: the build.\nRecommendation: Globex, cheaper.\nOptions: Globex (recommended) || Initech\nAsked by: Atlas : PM\nAsked: 2026-12-15T10:00Z";

describe("(a) an open task names a project, not an organization", () => {
  it("warns on write and in harold_check when an open task's project is an organization", async () => {
    const r = await call("file_write", { path: "tasks/Sign the lease.md", text: taskCard({ id: "H-50", title: "Sign the lease", project: "Acme" }) });
    expect(r.isError, text(r)).toBeFalsy();
    expect(warningsOf(r)).toEqual(['the task\'s project "Acme" is an organization in office/projects.md, not a project: name the most specific project under it (formats/task.md), or, if the organization is the project itself, say "The organization is the project." in its map notes']);
    expect((await checkAll()).filter(f => f.check === "task_org_project").map(f => f.path)).toEqual(["tasks/Sign the lease.md"]);
  });

  it("says nothing for a project, a global task, a closed task, or an organization noted as the project itself", async () => {
    expect(orgTaskFindings(taskCard({ id: "H-50", title: "x", project: "Atlas" }), MAP)).toEqual([]);
    expect(orgTaskFindings(taskCard({ id: "H-50", title: "x", project: "global" }), MAP)).toEqual([]);
    expect(orgTaskFindings(taskCard({ id: "H-50", title: "x", project: "Acme", status: "done" }), MAP)).toEqual([]);
    const map = MAP.replace("card: projects/Acme/Acme.md", "card: projects/Acme/Acme.md\n- notes: A small firm. The organization is the project for now.");
    expect(orgTaskFindings(taskCard({ id: "H-50", title: "x", project: "the company" }), map)).toEqual([]);
    expect(orgTaskFindings(taskCard({ id: "H-50", title: "x", project: "the company" }), MAP)).toHaveLength(1);
  });
});

describe("(b) an open desk question carries the desk's lines", () => {
  it("task_create refuses a desk question without them, with a fix list, and writes nothing", async () => {
    const before = gh.files.size;
    const r = await call("task_create", { title: "[desk-question] Which printer?", project: "Atlas", description: "Need a printer." });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/filing/);
    expect(text(r)).toMatch(/1\. this desk question's body lacks "Why now:", "Blocks:", "Recommendation:", "Options:", "Asked by:", "Asked:"/);
    expect(gh.files.size).toBe(before);
  });

  it("task_create accepts a desk question with every line", async () => {
    const r = await call("task_create", { title: "[desk-question] Which printer?", project: "Atlas", description: DESK_LINES });
    expect(r.isError, text(r)).toBeFalsy();
  });

  it("task_update refuses to leave an open desk question without them, and lets it close", async () => {
    const r = await call("task_update", { ref: "H-3", due: "2026-12-22" });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/body lacks "Why now:"/);
    const half = await call("task_update", { ref: "H-3", description: "Why now: Friday.\nBlocks: the build." });
    expect(text(half)).toMatch(/body lacks "Recommendation:", "Options:", "Asked by:", "Asked:"/);
    const fixed = await call("task_update", { ref: "H-3", description: DESK_LINES });
    expect(fixed.isError, text(fixed)).toBeFalsy();
    gh.files.set("tasks/desk-question Which vendor.md", taskCard({ id: "H-3", title: "[desk-question] Which vendor?", project: "Atlas" }));
    const closed = await call("task_update", { ref: "H-3", status: "done", answered_at: "2026-12-17T13:00Z" });
    expect(closed.isError, text(closed)).toBeFalsy();
  });

  it("file_write and harold_check only warn", async () => {
    const r = await call("file_write", { path: "tasks/desk-question Which printer.md", text: taskCard({ id: "H-51", title: "[desk-question] Which printer?", project: "Atlas" }).replace("Notes for H-51.", "Why now: Friday.\nOptions: A || B") });
    expect(r.isError, text(r)).toBeFalsy();
    expect(warningsOf(r).join()).toMatch(/body lacks "Blocks:", "Recommendation:", "Asked by:", "Asked:"/);
    const found = (await checkAll()).filter(f => f.check === "desk_question_body");
    expect(found.every(f => f.severity === "warning")).toBe(true);
    expect(found.map(f => f.path).sort()).toEqual(["tasks/desk-question Which printer.md", "tasks/desk-question Which vendor.md"]);
  });

  it("reads the lines the way the desk parser does, and ignores closed questions and other tasks", () => {
    const q = (body: string, status = "open") => taskCard({ id: "H-52", title: "[desk-question] Which?", project: "Atlas", status }).replace("Notes for H-52.", body);
    expect(deskQuestionFindings(q(DESK_LINES))).toEqual([]);
    expect(deskQuestionFindings(q(`[desk-question]\n${DESK_LINES.toLowerCase()}`))).toEqual([]);
    expect(deskQuestionFindings(q(DESK_LINES.replace("Asked: 2026-12-15T10:00Z", "Asked:")))[0].message).toMatch(/lacks "Asked:"/);
    expect(deskQuestionFindings(q(DESK_LINES.replace("\nAsked by: Atlas : PM", "")))[0].message).toMatch(/lacks "Asked by:"$|lacks "Asked by:":/);
    expect(deskQuestionFindings(q("nothing", "done"))).toEqual([]);
    expect(deskQuestionFindings(taskCard({ id: "H-53", title: "Plain work", project: "Atlas" }))).toEqual([]);
  });
});

const lookup = (st: Record<string, string>) => async (refs: string[]) => new Map(refs.filter(r => st[r]).map(r => [r, st[r] === "archived" ? "archived" as const : { status: st[r] }]));
const page = (o: { next?: string; bullet?: string; waiting?: string }) => {
  const bullets = LABELS.map(l => `**${l}:** ${l === "Next step" ? (o.bullet ?? "short") : l === "Waiting on Jordan" ? (o.waiting ?? "nothing") : "short"}`).filter(b => o.bullet !== "" || !b.startsWith("**Next step"));
  const p = projectPage({ bullets });
  return o.next === undefined ? p : p.replace("status: active", `status: active\nnext_step: ${o.next}`);
};

describe("(c) a project page names no closed task in Current Status or next_step", () => {
  it("warns about a done, canceled or archived task named there", async () => {
    const f = await closedRefFindings(page({ next: "Chase H-5", bullet: "Chase H-5", waiting: "the bank (H-7, asked 1 Dec)" }), lookup({ "H-5": "done", "H-7": "canceled", "H-1": "open" }));
    expect(f.map(x => x.message)).toEqual(["the page's Current Status or next_step names closed tasks H-5 (done; in Current Status and next_step), H-7 (canceled; in Current Status): say what is next now, and leave finished work to the History line"]);
    expect((await closedRefFindings(page({ waiting: "old (H-9)" }), lookup({ "H-9": "archived" })))[0].message).toMatch(/H-9 \(archived; in Current Status\)/);
  });

  it("says nothing when every task named is open, or none is named", async () => {
    expect(await closedRefFindings(page({ next: "Chase H-1", bullet: "Chase H-1" }), lookup({ "H-1": "open" }))).toEqual([]);
    expect(await closedRefFindings(page({}), lookup({}))).toEqual([]);
  });

  it("fires in harold_check over the project page", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", page({ waiting: "the bank (H-5, asked 1 Dec)" }));
    expect((await checkAll()).filter(f => f.check === "closed_task_named").map(f => f.path)).toEqual(["projects/Acme/Atlas/Atlas.md"]);
  });
});

describe("(d) next_step matches the Current Status Next step bullet", () => {
  it("warns when they differ", async () => {
    expect(nextStepFindings(page({ next: "Close the loan", bullet: "Sign the lease" })).map(f => f.message)).toEqual(['next_step in the frontmatter ("Close the loan") differs from the Current Status "Next step" bullet ("Sign the lease"): make them say the same thing']);
    expect((await checkAll()).filter(f => f.check === "next_step_mismatch").map(f => f.path)).toEqual(["projects/Acme/Atlas/Atlas.md"]); // the seeded page: "Close the loan" vs "short"
  });

  it("ignores case, Markdown and punctuation, and skips a page missing either", () => {
    expect(nextStepFindings(page({ next: "Close the loan with [[Sam Lee]] (H-1).", bullet: "**close** the loan, with Sam Lee — H-1" }))).toEqual([]);
    expect(nextStepFindings(page({ bullet: "Sign the lease" }))).toEqual([]);
    expect(nextStepFindings(page({ next: "Close the loan", bullet: "" }))).toEqual([]);
    expect(plainForCompare("[the deck](https://x.example) — *now*!")).toBe("the deck now");
  });
});

describe("(e) a map entry noted archived or deleted has a status line", () => {
  const map = (notes: string, status?: string) => `# Map\n\n${mapEntry("Old Shop", { folder: "projects/Old Shop", ...(status ? { status } : {}), type: "workstream", notes })}`;

  it("warns on write and in harold_check", async () => {
    expect(mapStatusFindings(map("Deleted on 3 Dec; nothing left.")).map(f => f.message)).toEqual(['office/projects.md: "Old Shop"\'s notes say deleted but the entry has no status line: add "- status: archived" if it has ended, or reword the notes']);
    const cur = (await call("file_read", { path: "office/projects.md" })).structuredContent as any;
    const r = await call("file_write", { path: "office/projects.md", sha: cur.sha, text: `${MAP}\n${mapEntry("Old Shop", { folder: "projects/Acme", type: "workstream", notes: "ARCHIVED in November." })}` });
    expect(r.isError, text(r)).toBeFalsy();
    expect(warningsOf(r).join()).toMatch(/"Old Shop"'s notes say archived/);
    expect((await checkAll()).filter(f => f.check === "map_status_missing")).toHaveLength(1);
  });

  it("says nothing when the entry has a status, or its notes say neither word", () => {
    expect(mapStatusFindings(map("Deleted on 3 Dec.", "archived"))).toEqual([]);
    expect(mapStatusFindings(map("Still running; archive folder holds old drafts."))).toEqual([]);
    expect(mapStatusFindings(MAP)).toEqual([]);
  });
});
