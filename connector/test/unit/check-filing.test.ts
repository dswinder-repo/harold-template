import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { LABELS, caller, connectHarold, projectPage, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW, putTask, person } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { startOfDayInZone, nowInZone, buildStartPack, START_TARGET_CHARS } from "../../src/orientation.js";
import { HaroldRepo } from "../../src/github.js";
import { INSTRUCTIONS } from "../../src/instructions.js";
import { MORE_TOOL_NAMES } from "../../src/tools-more.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const log = (date: string, paths: { filename: string; status: string }[], message = "work") => gh.commitLog.push({ date, message, paths: paths.map(p => p.filename), files: paths });
const added = (...f: string[]) => f.map(filename => ({ filename, status: "added" }));
const modified = (...f: string[]) => f.map(filename => ({ filename, status: "modified" }));
const check = async (args: Record<string, unknown> = {}) => (await call("harold_check", args)).structuredContent!;
const checks = (r: any) => [...r.problems, ...r.warnings].map((f: any) => f.check);

describe("harold_check (day)", () => {
  it("is read-only and says nothing is unfiled when nothing changed today", async () => {
    expect((await h.client.listTools()).tools.find(t => t.name === "harold_check")!.annotations).toMatchObject({ readOnlyHint: true });
    const r = await check();
    expect(r.ok).toBe(true);
    expect(r.summary).toBe("Nothing unfiled: every check passed.");
    expect(r.since).toBe("2026-12-17T05:00:00.000Z");
  });
  it("asks for the daily note when knowledge changed and none was written today; satisfied once one is updated", async () => {
    log("2026-12-17T13:00:00Z", modified("people/Jane Doe.md"));
    let r = await check();
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatchObject({ check: "daily_note" });
    expect(r.problems[0].message).toMatch(/there is no daily note for 2026-12-17/);
    gh.files.set("daily/2026-12-17 Harold - Chief of Staff.md", "---\ntags: [daily]\ndate: 2026-12-17\n---\n# d\n\n## What Was Done\n\n- x\n\n## Contacts Touched\n\n- none\n\n## Files Changed\n\n- none\n\n## Next\n\n- none\n");
    log("2026-12-17T13:30:00Z", added("daily/2026-12-17 Harold - Chief of Staff.md")); gh.bump();
    r = await check();
    expect(checks(r)).not.toContain("daily_note");
  });
  it("flags an existing daily note that was not touched in the window", async () => {
    gh.files.set("daily/2026-12-17 Early.md", "---\ntags: [daily]\ndate: 2026-12-17\n---\n# d\n"); gh.bump();
    log("2026-12-17T13:00:00Z", modified("people/Jane Doe.md"));
    expect((await check()).problems[0].message).toMatch(/no daily note for 2026-12-17 was updated/);
  });
  it("checks every contact named under Contacts Touched has their card filed for the day", async () => {
    gh.files.set("daily/2026-12-17 S.md", "---\ntags: [daily]\ndate: 2026-12-17\n---\n# d\n\n## What Was Done\n\n- x\n\n## Contacts Touched\n\n- [[Sam Lee]] — call\n- [[Jane Doe]] — email\n- Nobody Known — met\n\n## Files Changed\n\n- none\n\n## Next\n\n- none\n");
    gh.files.set("people/Jane Doe.md", person({ warmth: "Warm", last_contact: "2026-12-17" }));
    gh.bump();
    const r = await check();
    const msgs = r.problems.map((p: any) => p.message).join("\n");
    expect(msgs).toMatch(/contact touched but not filed: Sam Lee/);
    expect(msgs).toMatch(/contact touched but no card: Nobody Known/);
    expect(msgs).not.toMatch(/Jane Doe/);
  });
  it("finds action items without a task in changed meeting notes only", async () => {
    log("2026-12-17T13:00:00Z", modified("meetings/2026-12-15 Atlas kickoff.md"));
    const r = await check();
    const p = r.problems.find((x: any) => x.check === "action_items");
    expect(p.message).toMatch(/Call the lender about the guarantee/);
    expect(p.message.split("Items: ")[1]).not.toMatch(/Send the revised deck/);
    expect((await check({ since: "2026-12-17T13:30:00Z" })).problems.find((x: any) => x.check === "action_items")).toBeUndefined();
  });
  it("finds open tasks with no project or one outside the map, and duplicate ids", async () => {
    putTask(gh, { id: "H-20", title: "Orphan", project: "" });
    putTask(gh, { id: "H-21", title: "Stray", project: "Moon Base" });
    putTask(gh, { id: "H-1", title: "Twin of one", project: "Atlas" });
    gh.bump();
    const r = await check();
    const m = r.problems.map((p: any) => p.message).join("\n");
    expect(m).toMatch(/Tasks with no project[^\n]*H-20/);
    expect(m).toMatch(/not in the project map[^\n]*H-21 \(Moon Base\)/);
    expect(m).toMatch(/duplicate task id H-1/);
  });
  it("wants new research and meeting notes to name a project that resolves", async () => {
    gh.files.set("research/No project.md", "---\ntags: [intel]\n---\n# No project\n");
    gh.files.set("research/Bad project.md", "---\ntags: [intel]\nproject: Moon Base\n---\n# Bad\n");
    gh.files.set("research/Global.md", "---\ntags: [intel]\nproject: global\n---\n# Global\n");
    gh.files.set("research/Alias.md", "---\ntags: [intel]\nproject: the game\n---\n# Alias\n");
    gh.bump();
    log("2026-12-17T13:00:00Z", added("research/No project.md", "research/Bad project.md", "research/Global.md", "research/Alias.md"));
    const p = (await check()).problems.find((x: any) => x.check === "note_project");
    expect(p.message).toMatch(/No project\.md/); expect(p.message).toMatch(/Bad project\.md/);
    expect(p.message).not.toMatch(/Global\.md|Alias\.md/);
  });
  it("checks 'Waiting on Jordan' items and format of changed records, with the check's own message", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", projectPage({ waiting: "the vendor choice (H-5, asked 15 Dec)" }));
    gh.files.set("people/Bad Card.md", "---\ntags: [person]\n---\n# Bad\n\n## Who They Are\n\nx\n");
    gh.bump();
    log("2026-12-17T13:00:00Z", modified("projects/Acme/Atlas/Atlas.md", "people/Bad Card.md"));
    const r = await check();
    expect(r.problems.map((p: any) => p.message).join("\n")).toMatch(/Atlas\.md: "Waiting on Jordan" without an open task/);
    expect(r.problems.map((p: any) => p.message).join("\n")).toMatch(/Bad Card\.md: sections missing: Where Things Stand, Timeline, Related/);
  });
  it("warns when a manager's page is behind the newest daily note, and when a new meeting has no debrief record", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", gh.files.get("projects/Acme/Atlas/Atlas.md")!.replace("last_updated: 2026-12-16", "last_updated: 2026-12-10").replace("_Updated 2026-12-16", "_Updated 2026-12-10"));
    gh.files.set("daily/2026-12-17 Atlas PM.md", "---\ntags: [daily]\ndate: 2026-12-17\nproject: Atlas\n---\n# d\n"); gh.bump();
    log("2026-12-17T13:00:00Z", added("daily/2026-12-17 Atlas PM.md", "meetings/2026-12-17 New one.md"));
    gh.files.set("meetings/2026-12-17 New one.md", "---\ntags: [meeting]\nproject: Atlas\n---\n# n\n"); gh.bump();
    const r = await check();
    expect(checks(r)).toContain("page_behind");
    expect(r.warnings.find((w: any) => w.check === "follow_through").message).toMatch(/no meeting-debrief record/);
  });
  it("rejects a since it cannot read", async () => {
    expect((await call("harold_check", { since: "last tuesday-ish" })).structuredContent!.code).toBe("invalid");
  });
  it("numbers what it lists", async () => {
    log("2026-12-17T13:00:00Z", modified("people/Jane Doe.md"));
    expect((await check()).summary).toMatch(/^1\. PROBLEM \[daily_note\]/);
  });
});

describe("harold_check (project-pages)", () => {
  it("measures every active project page against its budgets and lists the over-budget ones", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", projectPage({ details: "### Big\n\n" + "A long sentence goes here. ".repeat(500) }));
    gh.bump();
    const r = await check({ scope: "project-pages" });
    expect(r.pages_measured).toBe(1);
    expect(r.largest[0]).toMatchObject({ project: "Atlas", page: "projects/Acme/Atlas/Atlas.md" });
    expect(r.problems.map((p: any) => p.check)).toEqual(expect.arrayContaining(["page_details_hard"]));
    expect(r.warnings.map((p: any) => p.check)).toEqual(expect.arrayContaining(["page_size"]));
  });
});

describe("time helpers", () => {
  it("start of the zone's day, across standard and daylight time", () => {
    expect(startOfDayInZone(new Date("2026-12-17T14:00:00Z"), "America/New_York").toISOString()).toBe("2026-12-17T05:00:00.000Z");
    expect(startOfDayInZone(new Date("2026-07-04T03:00:00Z"), "America/New_York").toISOString()).toBe("2026-07-03T04:00:00.000Z");
    expect(startOfDayInZone(new Date("2026-03-08T12:00:00Z"), "America/New_York").toISOString()).toBe("2026-03-08T05:00:00.000Z");
  });
  it("states now with date, time and zone abbreviation", () => {
    expect(nowInZone(new Date("2026-12-17T14:42:00Z"), "America/New_York")).toBe("Thursday, December 17, 2026, 9:42 AM EST");
    expect(nowInZone(new Date("2026-07-04T20:05:00Z"), "America/New_York")).toBe("Saturday, July 4, 2026, 4:05 PM EDT");
  });
});

describe("writes to roles, playbooks, formats and AGENTS.md", () => {
  const role = (extra = "") => `# Role: Analyst\n\n## Who This Role Is\n\nAn analyst.\n\n## What It Owns\n\n- Notes.\n\n## Steps\n\n### 1. Read\n\n1. Read.\n\n## Rules That Apply Throughout\n\n- Be brief.\n\n## Completion Checklist\n\n- [ ] Read (step 1)\n${extra}`;
  const playbook = (name = "x-playbook", fmExtra = "") => `---\nname: ${name}\ndescription: "Do the thing. Use when they say do the thing."${fmExtra}\n---\n# Playbook: X\n\n## Steps\n\n1. **Do.** Do it.\n\n## Rules That Apply Throughout\n\n- **If data is missing:** say so.\n\n## What Done Looks Like\n\nDone.\n\n## Completion Checklist\n\n- [ ] Did it (step 1)\n`;
  it("accepts a role and a playbook in their formats, with no frontmatter needed on a role", async () => {
    expect((await call("file_write", { path: "roles/analyst.md", text: role() })).isError).toBeFalsy();
    expect((await call("file_write", { path: "playbooks/x-playbook/SKILL.md", text: playbook() })).isError).toBeFalsy();
    expect((await call("file_write", { path: "playbooks/x-playbook/reference.md", text: "# not a record\n" })).isError).toBeFalsy();
  });
  it("refuses a role with a section missing or out of order, and a copied FORMAT block", async () => {
    const miss = await call("file_write", { path: "roles/analyst.md", text: role().replace("## What It Owns\n\n- Notes.\n\n", "") });
    expect(miss.structuredContent!.code).toBe("filing");
    expect(miss.structuredContent!.problems[0].message).toMatch(/sections missing: What It Owns \(a role follows formats\/role\.md/);
    const order = await call("file_write", { path: "roles/analyst.md", text: role().replace("## Steps", "## Rules That Apply Throughout\n\n- a\n\n## Steps").replace(/## Rules That Apply Throughout\n\n- Be brief\.\n\n/, "") });
    expect(order.structuredContent!.problems[0].message).toMatch(/out of order/);
    expect((await call("file_write", { path: "roles/analyst.md", text: role("\n<!-- FORMAT: role. -->") })).structuredContent!.problems[0].message).toMatch(/FORMAT block/);
  });
  it("refuses a playbook whose name is not its folder, or with no description or a section missing; warns on extras", async () => {
    const wrong = await call("file_write", { path: "playbooks/x-playbook/SKILL.md", text: playbook("other-name") });
    expect(wrong.structuredContent!.problems[0].message).toMatch(/not its folder's name "x-playbook"/);
    const nodesc = await call("file_write", { path: "playbooks/x-playbook/SKILL.md", text: playbook().replace(/description:.*\n/, "") });
    expect(nodesc.structuredContent!.problems[0].message).toMatch(/no description/);
    const miss = await call("file_write", { path: "playbooks/x-playbook/SKILL.md", text: playbook().replace("## What Done Looks Like\n\nDone.\n\n", "") });
    expect(miss.structuredContent!.problems[0].message).toMatch(/sections missing: What Done Looks Like/);
    const extra = await call("file_write", { path: "playbooks/x-playbook/SKILL.md", text: playbook() + "\n## A Table\n\nrows\n" });
    expect(extra.isError).toBeFalsy();
    expect(extra.structuredContent!.warnings.join(" ")).toMatch(/extra sections: A Table/);
  });
  it("writes AGENTS.md (the root file only) and warns past its budget; CLAUDE.md and nested AGENTS.md stay blocked", async () => {
    expect((await call("file_write", { path: "AGENTS.md", text: "# Harold\n\nShort.\n", sha: gh.sha(gh.files.get("AGENTS.md")!) })).isError).toBeFalsy();
    const big = await call("file_write", { path: "AGENTS.md", text: "# Harold\n\n" + "A long line of rules. ".repeat(800), sha: gh.sha(gh.files.get("AGENTS.md")!) });
    expect(big.isError).toBeFalsy();
    expect(big.structuredContent!.warnings.join(" ")).toMatch(/AGENTS\.md is [\d,]+ characters, over its budget of 13,000/);
    expect((await call("file_write", { path: "CLAUDE.md", text: "x" })).structuredContent!.code).toBe("forbidden");
    expect((await call("file_write", { path: "projects/Acme/AGENTS.md", text: "x" })).structuredContent!.code).toBe("forbidden");
    expect((await call("file_write", { path: "bin/harold", text: "x" })).structuredContent!.code).toBe("forbidden");
  });
  it("still refuses AI attribution in the message on these paths, and removes from archive/", async () => {
    const r = await call("file_write", { path: "roles/analyst.md", text: role(), message: "Co-Authored-By: Claude <noreply@anthropic.com>" });
    expect(r.structuredContent!.code).toBe("filing");
    await call("file_write", { path: "archive/old.md", text: "x" });
    expect((await call("file_remove", { path: "archive/old.md" })).structuredContent!.removed).toBe(true);
  });
});

describe("file_write: one id per task card", () => {
  const card = (id: string, title: string) => `---\ntags: [task]\nid: ${id}\ntitle: ${title}\nproject: Atlas\ndue:\nurgency: low\nstatus: open\npeople:\nsource:\ncreated: 2026-12-17\ncompleted:\n---\n# ${title}\n\nText.\n`;
  it("refuses a new card that reuses a live or archived id, and says what to do", async () => {
    const live = await call("file_write", { path: "tasks/Duet test, delete me.md", text: card("H-1", "Duet test, delete me") });
    expect(live.structuredContent!.code).toBe("filing");
    expect(live.structuredContent!.problems[0].message).toMatch(/task id H-1 is already used by tasks\/Call the bank\.md[\s\S]*task_create/);
    const arch = await call("file_write", { path: "tasks/Another.md", text: card("H-9", "Another") });
    expect(arch.structuredContent!.problems[0].message).toMatch(/H-9 is already used by archive\/tasks\//);
    expect(gh.files.has("tasks/Duet test, delete me.md")).toBe(false);
  });
  it("lets a card keep its own id when it is rewritten, and takes a free number", async () => {
    const own = gh.files.get("tasks/Call the bank.md")!;
    expect((await call("file_write", { path: "tasks/Call the bank.md", text: own.replace("Notes for", "Fresh notes for"), sha: gh.sha(own) })).isError).toBeFalsy();
    expect((await call("file_write", { path: "tasks/Free number.md", text: card("H-77", "Free number") })).isError).toBeFalsy();
  });
  it("is skipped for task_create, which numbers on the server", async () => {
    const r = await call("task_create", { title: "Server numbered", project: "Atlas" });
    expect(r.structuredContent!.ref).toBe("H-10");
  });
});

describe("file_write: an empty .gitkeep in a new project folder", () => {
  it("is accepted (empty text, new folder), and removable", async () => {
    const r = await call("file_write", { path: "projects/Acme/NewThing/documents/.gitkeep", text: "" });
    expect(r.isError).toBeFalsy();
    expect(gh.files.get("projects/Acme/NewThing/documents/.gitkeep")).toBe("");
    expect((await call("file_remove", { path: "projects/Acme/NewThing/documents/.gitkeep" })).isError).toBeFalsy();
  });
});

describe("start pack: now and alerts", () => {
  it("opens neutrally: AGENTS.md is the constitution, with no program or checkout named, and harold_check no longer says close-out", async () => {
    const t = (await call("harold_start_here")).content![0].text;
    const opening = t.slice(0, t.indexOf("## AGENTS.md"));
    expect(opening).toContain("the constitution (AGENTS.md: follow it)");
    expect(opening).not.toMatch(/bin\/harold|checkout|close-out/);
    expect((await h.client.listTools()).tools.find(x => x.name === "harold_check")!.description).not.toMatch(/close-out/i);
  });
  it("states now with the time, and a short alert summary from the cards", async () => {
    const t = (await call("harold_start_here")).content![0].text;
    expect(t).toContain("**Now: Thursday, December 17, 2026, 9:00 AM EST (America/New_York).**");
    expect(t).toMatch(/## Alerts\n\nOverdue tasks: \*\*1\*\* · due today: 1 · follow-ups past due: \*\*1\*\* · waiting on Jordan \(open desk questions\): \*\*1\*\* · blockers open over 7 days: 1/);
    expect(t).toContain("Most overdue: H-1 Call the bank (7d)");
    expect(t).toContain("harold_status");
  });
  it("stays under the size target with hundreds of tasks and people, and still answers when the cards cannot be read", async () => {
    for (let i = 0; i < 300; i++) putTask(gh, { id: `H-${100 + i}`, title: `Overdue number ${i} with a fairly long title to take space`, project: "Atlas", due: "2026-12-01" });
    for (let i = 0; i < 200; i++) gh.files.set(`people/P ${i}.md`, person({ next_followup: "2026-12-01" }));
    const t = (await call("harold_start_here")).content![0].text;
    expect(t.length).toBeLessThan(START_TARGET_CHARS);
    expect(t).toContain("Overdue tasks: **301**");
    const repo = new HaroldRepo("tok-owner", "owner-login/harold", "main", gh.fetch);
    const real = repo.folderTexts.bind(repo);
    repo.folderTexts = async d => { if (d === "tasks") throw new Error("boom"); return real(d); };
    const pack = await buildStartPack(repo, NOW);
    expect(pack.text).toContain("alert summary could not be read (boom)");
    expect(pack.text).toContain("# Harold: start here");
  });
});

describe("server instructions", () => {
  it("name every new tool in the body while the first 512 characters stay self-contained", () => {
    for (const t of MORE_TOOL_NAMES) expect(INSTRUCTIONS).toContain(t);
    const head = INSTRUCTIONS.slice(0, 512);
    expect(head).toMatch(/This is Harold/); expect(head).toMatch(/call harold_start_here/);
    for (const t of MORE_TOOL_NAMES) expect(head).not.toContain(t);
    expect(INSTRUCTIONS.length).toBeLessThan(4096);
    expect(INSTRUCTIONS).toMatch(/roles, playbooks, formats and archive, and the file AGENTS\.md/);
  });
});

describe("harold_check (all)", () => {
  const all = async () => check({ scope: "all" });
  const msgs = (r: any) => [...r.problems, ...r.warnings].map((f: any) => `${f.check} ${f.message}`).join("\n");
  it("checks every record even when nothing changed today, including an old page missing a bullet and its stamp's time", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", projectPage({ stamp: "_Updated 2026-11-24 by the Chief of Staff_", bullets: LABELS.filter(l => l !== "Paused work").map(l => `**${l}:** short`) }));
    gh.bump();
    const r = await all();
    expect(r.scope).toBe("all");
    expect(r.records_checked).toBeGreaterThan(5);
    expect(r.by_type).toMatchObject({ project: expect.any(Number), person: expect.any(Number), task: expect.any(Number), meeting: 1, intel: 1, daily: 1 });
    expect(msgs(r)).toMatch(/page_status_bullets projects\/Acme\/Atlas\/Atlas\.md: Current Status has 6 bullets.*missing: Paused work/);
    expect(msgs(r)).toMatch(/page_status_stamp projects\/Acme\/Atlas\/Atlas\.md: the stamp "_Updated 2026-11-24 by the Chief of Staff_" is not in the format's form/);
    expect(msgs(r)).toMatch(/action_items meetings\/2026-12-15 Atlas kickoff\.md:\d+: action item without a task: (- )?Call the lender/);
    expect(r.by_check["problem:page_status_bullets"]).toBe(1);
  });
  it("accepts a page in format, with its stamp in the format's form", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", projectPage({ stamp: "_Updated 2026-12-17 09:00 UTC by the PM_" }));
    gh.bump();
    const r = await all();
    expect(msgs(r)).not.toMatch(/Atlas\/Atlas\.md/);
  });
  it("checks the project map: duplicate entries, a folder named twice, ALIASES: TODO, a page that is missing; an archived entry may have no folder", async () => {
    const map = gh.files.get("office/projects.md")!;
    gh.files.set("office/projects.md", `${map}\n## Atlas\n- folder: projects/Acme/Atlas\n- type: venture\n- aliases: Atlas — ALIASES: TODO\n\n## Ghost\n- folder: projects/Acme/Ghost\n- type: venture\n`);
    gh.bump();
    const r = await all(), m = msgs(r);
    expect(m).toMatch(/map_duplicate office\/projects\.md: "Atlas" has two entries/);
    expect(m).toMatch(/map_aliases office\/projects\.md: "Atlas" still carries "ALIASES: TODO"/);
    expect(m).toMatch(/map_entry office\/projects\.md: "Ghost" points at projects\/Acme\/Ghost, which does not exist/);
    expect(m).not.toMatch(/"Old Thing"/);
  });
  it("flags notes that name no project in the map and task cards with frontmatter that is not valid YAML", async () => {
    gh.files.set("research/Orphan.md", "---\ntags: [intel]\nproject: nowhere\n---\n# Orphan\n\n## Summary\n\nS.\n\n## Detail\n\nD.\n\n## What It Means for Us\n\nW.\n\n## Sources\n\nS.\n\n## Related\n\nR.\n");
    gh.files.set("tasks/Colon title.md", "---\ntags: [task]\nid: H-50\ntitle: Atlas: decide the price\nproject: Atlas\nstatus: open\n---\n# Atlas: decide the price\n\nDecide.\n");
    gh.bump();
    const m = msgs(await all());
    expect(m).toMatch(/note_project research\/Orphan\.md: names no project in the map/);
    expect(m).toMatch(/format_yaml tasks\/Colon title\.md: frontmatter is not valid YAML/);
  });
});
