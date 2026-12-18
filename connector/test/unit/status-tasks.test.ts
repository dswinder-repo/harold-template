import { LEGACY } from "../../src/status.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW, putTask } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

describe("harold_status", () => {
  it("is read-only", async () => {
    expect((await h.client.listTools()).tools.find(t => t.name === "harold_status")!.annotations).toMatchObject({ readOnlyHint: true });
  });
  it("alerts: desk question, overdue and due-today tasks, a follow-up past its date and an old blocker, each with its source card", async () => {
    const a = (await call("harold_status", { sections: ["alerts"] })).structuredContent!.alerts;
    expect(a.counts).toEqual({ overdue_tasks: 1, due_today: 1, follow_ups_past_due: 1, waiting_on_owner: 1, old_blockers: 1, [LEGACY.count]: 1 }); // the original deployment also sends its old field names
    const tasks = a.groups.tasks_overdue_or_due_within_2_days;
    expect(tasks.map((t: any) => [t.ref, t.state, t.days])).toEqual([["H-1", "overdue", 7], ["H-2", "due today", 0]]);
    expect(tasks[0].source).toBe("tasks/Call the bank.md");
    expect(a.groups.decisions_waiting_on_owner[0]).toMatchObject({ ref: "H-3", title: "Which vendor?" });
    expect(a.groups.follow_ups_past_their_date[0]).toMatchObject({ name: "Sam Lee", due: "2026-12-10", days: 7, source: "people/Sam Lee.md" });
    expect(a.groups.blocker_tasks_open_over_7_days[0]).toMatchObject({ ref: "H-4", waiting_on: "Sam Lee", days: 16 });
  });
  it("cold: only active or pending people with a warmth past its limit", async () => {
    gh.files.set("people/No Warmth.md", "---\ntags: [person]\nstatus: active\nlast_contact: 2020-01-01\n---\n# x\n");
    gh.files.set("people/Archived Cold.md", "---\ntags: [person]\nstatus: archived\nwarmth: Hot\nlast_contact: 2020-01-01\n---\n# x\n");
    const c = (await call("harold_status", { sections: ["cold"] })).structuredContent!.cold;
    expect(c.people.map((p: any) => p.name)).toEqual(["Sam Lee"]);
    expect(c.people[0]).toMatchObject({ warmth: "Hot", days: 46, limit: 14, next_followup: "2026-12-10" });
    expect(c.thresholds_days).toEqual({ hot: 14, warm: 30, lukewarm: 60, cold: 90 });
  });
  it("pulse: a project with a manager is active; its next step is read from the page; archived ones are left out", async () => {
    const p = (await call("harold_status", { sections: ["pulse"] })).structuredContent!.pulse;
    const atlas = p.projects.find((x: any) => x.name === "Atlas");
    expect(atlas).toMatchObject({ status: "active", manager: "pm-atlas", next_step: "Close the loan", page: "projects/Acme/Atlas/Atlas.md" });
    expect(p.projects.find((x: any) => x.name === "Old Thing")).toBeUndefined();
    expect(p.projects.find((x: any) => x.name === "Acme")).toBeUndefined();
    expect(p.organizations[0]).toMatchObject({ name: "Acme", status: "active" });
    expect(p.organisations).toBeUndefined();
  });
  it("pulse: a project typed organization (American) or organisation (an older record) is an organization", async () => {
    const map = gh.files.get("office/projects.md")!;
    expect(map).toMatch(/- type: organisation/); // the fixture keeps the old spelling, as records written before the change do
    gh.files.set("office/projects.md", `${map}\n## Globex\n- folder: projects/Globex\n- type: organization\n- status: active\n`);
    gh.files.set("projects/Globex/Globex.md", gh.files.get("projects/Acme/Acme.md") ?? "---\nstatus: active\n---\n# Globex\n");
    gh.bump();
    const p = (await call("harold_status", { sections: ["pulse"] })).structuredContent!.pulse;
    expect(p.organizations.map((o: any) => o.name).sort()).toEqual(["Acme", "Globex"]);
    expect(p.projects.find((x: any) => x.name === "Globex")).toBeUndefined();
  });
  it("pulse: without a manager a project is active only on recent activity, else quiet", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", gh.files.get("projects/Acme/Atlas/Atlas.md")!.replace("manager: pm-atlas\n", "").replace("_Updated 2026-12-16 10:00 UTC by the PM_", "_Updated 2026-10-01 10:00 UTC by the PM_"));
    gh.files.delete("meetings/2026-12-15 Atlas kickoff.md"); gh.files.delete("research/Loan structures.md");
    for (const f of [...gh.files.keys()].filter(f => f.startsWith("tasks/"))) gh.files.delete(f);
    gh.files.delete("daily/2026-12-16 Harold - Chief of Staff.md");
    gh.bump();
    const p = (await call("harold_status", { sections: ["pulse"] })).structuredContent!.pulse;
    expect(p.projects.find((x: any) => x.name === "Atlas").status).toBe("quiet");
  });
  it("project view: current status, open tasks without desk questions, desk questions, and linked people gone cold", async () => {
    const v = (await call("harold_status", { project: "the game" })).structuredContent!;
    expect(v.project).toBe("Atlas");
    expect(v.current_status).toContain("## Current Status");
    expect(v.open_tasks.tasks.map((t: any) => t.ref)).toEqual(["H-1", "H-2", "H-4"]);
    expect(v.desk_questions).toEqual([{ ref: "H-3", question: "Which vendor?", due: "2026-12-20" }]);
    expect(v.contacts_gone_cold.map((c: any) => c.name)).toEqual(["Sam Lee"]);
    expect((await call("harold_status", { project: "zzzz" })).structuredContent!.code).toBe("not_found");
  });
});

describe("harold_where", () => {
  it("resolves a name or alias confidently, with page, aliases, organization and the records that name it", async () => {
    const w = (await call("harold_where", { topic: "the game" })).structuredContent!;
    expect(w).toMatchObject({ confident: true, project: "Atlas", folder: "projects/Acme/Atlas", page: "projects/Acme/Atlas/Atlas.md", manager: "pm-atlas", organization: "Acme" });
    expect(w.aliases).toContain("Atlas");
    expect(w.records.meetings.count).toBe(1);
    expect(w.records.research.newest).toEqual(["research/Loan structures.md"]);
    expect((await h.client.listTools()).tools.find(t => t.name === "harold_where")!.annotations).toMatchObject({ readOnlyHint: true });
  });
  it("says so when nothing or nothing clear matches, and flags an archived project", async () => {
    const none = (await call("harold_where", { topic: "qqqq" })).structuredContent!;
    expect(none).toMatchObject({ confident: false, project: null, candidates: [] });
    const w = (await call("harold_where", { topic: "old" })).structuredContent!;
    expect(w.status).toBe("archived");
  });
});

describe("task_list", () => {
  it("status open means every open task, in progress included, so its overdue count matches the alerts", async () => {
    putTask(gh, { id: "H-30", title: "Overdue and under way", project: "Atlas", due: "2026-12-04", status: "in progress" });
    gh.bump();
    const all = (await call("task_list", {})).structuredContent!;
    const open = (await call("task_list", { status: "open" })).structuredContent!;
    const prog = (await call("task_list", { status: "in progress" })).structuredContent!;
    expect(open.counts).toEqual(all.counts);
    expect(open.listed).toBe(all.total_open);
    expect(open.counts.Overdue).toBe(2);
    expect(prog.listed).toBe(2);
    const alerts = (await call("harold_status", { sections: ["alerts"] })).structuredContent!;
    expect(alerts.alerts.counts.overdue_tasks).toBe(open.counts.Overdue);
  });
  it("groups open tasks by when they are due and counts them", async () => {
    const r = (await call("task_list", {})).structuredContent!;
    expect(r.total_open).toBe(5);
    expect(r.counts).toEqual({ Overdue: 1, "Due today": 1, "Due this week": 1, "In progress": 1, "Later or undated": 1 });
    expect(r.groups.Overdue[0]).toMatchObject({ ref: "H-1", due: "2026-12-10", priority: "high", project: "Atlas" });
    expect(r.groups["In progress"][0].ref).toBe("H-6");
    expect(r.closed).toBeUndefined();
    expect((await h.client.listTools()).tools.find(t => t.name === "task_list")!.annotations).toMatchObject({ readOnlyHint: true });
  });
  it("filters by project, kind and status, and lists closed tasks on request", async () => {
    expect((await call("task_list", { project: "the game", kind: "desk-question" })).structuredContent!.listed).toBe(1);
    expect((await call("task_list", { project: "Atlas", kind: "work" })).structuredContent!.listed).toBe(2);
    expect((await call("task_list", { kind: "blocker" })).structuredContent!.listed).toBe(1);
    const all = (await call("task_list", { all: true })).structuredContent!;
    expect(all.closed.map((t: any) => t.ref)).toEqual(["H-5"]);
    expect((await call("task_list", { status: "done" })).structuredContent!.closed.map((t: any) => t.ref)).toEqual(["H-5"]);
  });
  it("reads a card's old spelling cancelled as canceled: closed, and listed under canceled", async () => {
    putTask(gh, { id: "H-40", title: "Dropped long ago", project: "Atlas", status: "cancelled" });
    putTask(gh, { id: "H-41", title: "Dropped today", project: "Atlas", status: "canceled" });
    gh.bump();
    const r = (await call("task_list", {})).structuredContent!;
    expect(r.total_open).toBe(5);
    const c = (await call("task_list", { status: "canceled" })).structuredContent!;
    expect(c.closed.map((t: any) => [t.ref, t.status]).sort()).toEqual([["H-40", "canceled"], ["H-41", "canceled"]]);
  });
  it("advertises only the American status canceled", async () => {
    const tools = (await h.client.listTools()).tools;
    for (const n of ["task_list", "task_update"]) {
      const schema = JSON.stringify(tools.find(t => t.name === n)!.inputSchema);
      expect(schema).toContain('"canceled"');
      expect(schema).not.toContain("cancelled");
      expect(tools.find(t => t.name === n)!.description).not.toContain("cancelled");
    }
  });
  it("sees a task written a moment ago", async () => {
    putTask(gh, { id: "H-20", title: "New one", project: "Atlas", due: "2026-12-01" }); gh.bump();
    expect((await call("task_list", {})).structuredContent!.counts.Overdue).toBe(2);
  });
});
