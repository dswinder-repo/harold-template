// desk_snapshot: the desk's first screen in one call. Its counts must be the ones harold_status, task_list and the card
// rules give on the same records, and it must cost one GitHub call warm and two cold (the shared snapshot), with no
// per-page reads. harold_status's pulse and alerts are held to the same call budget.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeFileSync } from "node:fs";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, seedOffice, NOW, TODAY, person } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { _resetSettingsCache } from "../../src/owner.js";
import { deskQuestionLines } from "../../src/desk.js";
import { addDays } from "../../src/cards.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots(); _resetSettingsCache();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const sc = (r: any) => { expect(r.isError, r.content?.[0]?.text).toBeFalsy(); return r.structuredContent as any; };
/** The GitHub calls a block of work makes (the token check on /user aside). */
async function counted<T>(f: () => Promise<T>): Promise<{ r: T; calls: string[] }> {
  const before = gh.calls.length;
  const r = await f();
  return { r, calls: gh.calls.slice(before).filter(c => !c.endsWith(" /user")) };
}

describe("desk_snapshot", () => {
  beforeEach(() => seedOffice(gh));

  it("gives the counts harold_status and task_list give on the same records", async () => {
    const d = sc(await call("desk_snapshot", {}));
    const st = sc(await call("harold_status", { sections: ["pulse", "alerts"] }));
    const tl = sc(await call("task_list", {}));
    const groups = st.alerts.groups, taskAlerts = groups.tasks_overdue_or_due_within_2_days;
    expect(d.today).toBe(TODAY);
    expect(d.tz).toBe("America/New_York");
    expect(d.counts.decisions).toBe(st.alerts.counts.waiting_on_owner);
    expect(d.counts.overdue).toBe(st.alerts.counts.overdue_tasks);
    expect(d.counts.due_soon).toBe(taskAlerts.length - st.alerts.counts.overdue_tasks);
    expect(d.counts.follow_ups).toBe(st.alerts.counts.follow_ups_past_due);
    expect(d.desk_questions.map((q: any) => q.ref)).toEqual(groups.decisions_waiting_on_owner.map((a: any) => a.ref));
    // the lists are the alerts' own, in their order, at most 50 each (the counts are never cut)
    expect(d.counts.due_soon).toBeGreaterThan(50);
    expect(d.overdue.map((t: any) => t.ref)).toEqual(taskAlerts.filter((a: any) => a.state === "overdue").map((a: any) => a.ref).slice(0, 50));
    expect(d.due_soon.map((t: any) => t.ref)).toEqual(taskAlerts.filter((a: any) => a.state !== "overdue").map((a: any) => a.ref).slice(0, 50));
    // task_list's Overdue group is every open task past due, desk questions included; the desk counts the rest
    const tlOverdue = tl.groups.Overdue.map((t: any) => t.ref), qRefs = new Set(d.desk_questions.map((q: any) => q.ref));
    expect(d.counts.overdue).toBe(tlOverdue.filter((r: string) => !qRefs.has(r)).length);
    expect(d.overdue.every((t: any) => tlOverdue.includes(t.ref))).toBe(true);
    // the projects are pulse's, row for row, and each organization's rollup is pulse's plus its open work
    expect(d.projects.map((p: any) => [p.name, p.status, p.manager, p.next_step])).toEqual(st.pulse.projects.map((p: any) => [p.name, p.status, p.manager, p.next_step]));
    expect(d.organizations.map((o: any) => [o.name, o.status, o.active_projects, o.quiet_projects])).toEqual(st.pulse.organizations.map((o: any) => [o.name, o.status, o.active_projects, o.quiet_projects]));
    expect(d.projects).toHaveLength(st.pulse.projects.length);
    // follow-ups and each project's page and last activity are harold_status's own
    expect(d.follow_ups).toEqual(groups.follow_ups_past_their_date.map((a: any) => ({ name: a.name, due: a.due, days_overdue: a.days, source: a.source, ref: null })));
    expect(d.follow_ups.length).toBeGreaterThan(0);
    expect(d.projects.map((p: any) => [p.page, p.last_activity])).toEqual(st.pulse.projects.map((p: any) => [p.page, p.last ? { date: p.last.date, kind: p.last.label, title: p.last.title } : null]));
    expect(d.projects.filter((p: any) => p.last_activity).length).toBeGreaterThan(0);
    for (const p of d.projects) {
      const open = sc(await call("task_list", { project: p.name, kind: "work" })).total_open + sc(await call("task_list", { project: p.name, kind: "blocker" })).total_open;
      expect(p.open_tasks, p.name).toBe(open);
    }
    expect(d.projects.find((p: any) => p.name === "North 2").org).toBe("North");
    const north = d.organizations.find((o: any) => o.name === "North");
    expect(north.open_tasks).toBe(d.projects.filter((p: any) => p.org === "North").reduce((n: number, p: any) => n + p.open_tasks, 0));
  });

  it("lists at most 50 follow-ups, oldest date first, and never cuts the count", async () => {
    for (let n = 0; n < 60; n++) gh.files.set(`people/Late ${String(n).padStart(2, "0")}.md`, person({ warmth: "Warm", last_contact: "2026-10-01", next_followup: addDays(TODAY, -1 - (n % 20)) }));
    const d = sc(await call("desk_snapshot", {}));
    const st = sc(await call("harold_status", { sections: ["alerts"] }));
    expect(d.counts.follow_ups).toBe(st.alerts.counts.follow_ups_past_due);
    expect(d.counts.follow_ups).toBeGreaterThan(60);
    expect(d.follow_ups).toHaveLength(50);
    expect(d.follow_ups.map((f: any) => f.source)).toEqual(st.alerts.groups.follow_ups_past_their_date.slice(0, 50).map((a: any) => a.source));
    expect(JSON.stringify(d).length).toBeLessThan(30_000);
  });

  it("parses each open desk question's lines", async () => {
    const d = sc(await call("desk_snapshot", {}));
    const q = d.desk_questions.find((x: any) => x.ref === "H-69");
    expect(q).toEqual({
      path: "tasks/desk-question Pick a vendor 69.md", ref: "H-69", title: "Pick a vendor 69?", why: "the vendor holds the price until Friday (69).", blocks: "the build plan",
      recommendation: "take the cheaper one, it is good enough", options: ["Vendor A", "Vendor B", "Wait a month"], recommended: 1, urgent: true,
      asked_by: "Atlas : PM", asked: "2026-12-16T10:09Z", due: q.due, project: q.project,
    });
    expect(d.desk_questions.find((x: any) => x.ref === "H-3")).toMatchObject({ why: "", options: [], recommended: null, urgent: false });
  });

  it("finds today's brief and lists the earlier ones, newest first, skipping wrap-ups", async () => {
    let d = sc(await call("desk_snapshot", {}));
    expect(d.brief).toEqual({ today: { found: true, date: TODAY, path: `office/briefs/${TODAY}.md` }, earlier: ["2026-12-16", "2026-12-14"] });
    gh.files.delete(`office/briefs/${TODAY}.md`); gh.bump();
    d = sc(await call("desk_snapshot", {}));
    expect(d.brief.today.found).toBe(false);
  });

  it("counts the tasks finished in the last seven days and today, and shows the first eight, newest first", async () => {
    const d = sc(await call("desk_snapshot", {}));
    const tl = sc(await call("task_list", { status: "done" }));
    const week = tl.closed.filter((t: any) => t.completed >= addDays(TODAY, -7) && t.completed <= TODAY);
    expect(d.finished.count).toBe(week.length);
    expect(d.finished.recent.map((t: any) => t.ref)).toEqual(week.slice(0, 8).map((t: any) => t.ref));
    expect(d.counts.logged_today).toBe(tl.closed.filter((t: any) => t.completed === TODAY).length);
    expect(d.counts.logged_today).toBeGreaterThan(0);
  });

  it("costs two GitHub calls cold (head, then the tarball) and one warm, with no per-page reads, and stays small", async () => {
    clearSnapshots();
    const cold = await counted(() => call("desk_snapshot", {}));
    expect(cold.calls).toHaveLength(2);
    expect(cold.calls[1]).toMatch(/\/tarball\//);
    const warm = await counted(() => call("desk_snapshot", {}));
    expect(warm.calls).toHaveLength(1);
    expect(warm.calls[0]).toMatch(/\/commits\/main$/);
    // task_list after desk_snapshot reuses the same snapshot
    expect((await counted(() => call("task_list", {}))).calls).toHaveLength(1);
    const size = JSON.stringify(sc(cold.r)).length;
    expect(size).toBeLessThan(30_000);
    if (process.env.DESK_SIZE_OUT) writeFileSync(process.env.DESK_SIZE_OUT, String(size));
  });
});

describe("harold_status on the snapshot", () => {
  it("pulse and alerts cost two calls cold and one warm, with no per-page reads", async () => {
    clearSnapshots();
    const cold = await counted(() => call("harold_status", { sections: ["pulse", "alerts"] }));
    expect(cold.calls).toHaveLength(2);
    expect(cold.calls.some(c => c.includes("/contents/"))).toBe(false);
    const warm = await counted(() => call("harold_status", { sections: ["pulse", "alerts"] }));
    expect(warm.calls).toHaveLength(1);
    expect(sc(warm.r)).toEqual(sc(cold.r));
  });
});

describe("deskQuestionLines", () => {
  it("reads the lines anywhere in the body, ignores the frontmatter and keeps the first recommended option", () => {
    const text = "---\nid: H-1\ntitle: \"[desk-question] X?\"\nWhy now: not this\n---\n# X\n\n[desk-question]\nwhy now: lower case works\nOptions: A (recommended) || B (Recommended)\nUrgent: no\n";
    expect(deskQuestionLines(text)).toMatchObject({ why: "lower case works", options: ["A", "B"], recommended: 0, urgent: false, asked: "" });
  });
});
