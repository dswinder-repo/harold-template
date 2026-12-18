import { beforeEach, describe, expect, it } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { HOUSEKEEPING, LABELS, PAGE, bulletsOf, TASK, caller, connectHarold, personPage, projectPage, seedHarold, type Harness } from "./harold-fixtures.js";
import { appendedStatus, cutLines, DEFAULT_BUDGETS, parseRules, recordType, similar, stampFindings, waitingItems, yamlFailure } from "../../src/filing.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  gh = new FakeGithub();
  gh.users.set("tok-owner", OWNER);
  seedHarold(gh);
  h = await connectHarold(gh);
  call = caller(h.client);
});

const write = (path: string, text: string, extra: Record<string, unknown> = {}) => call("file_write", { path, text, ...extra });
const refused = (r: Awaited<ReturnType<typeof write>>) => (r.structuredContent!.problems as { check: string }[] | undefined)?.map(p => p.check) ?? [];

describe("a refused write", () => {
  it("is code filing, a plain numbered list of what is wrong and how to fix it, and nothing is written", async () => {
    const r = await write(PAGE, projectPage({ bullets: ["**Where it stands:** one"] }));
    expect(r.isError).toBe(true);
    expect(r.structuredContent!.code).toBe("filing");
    expect(r.content![0].text).toMatch(/^Not written: projects\/Acme\/Atlas\/Atlas\.md does not meet Harold's filing rules \(1 problem\)\. Fix it and write again; nothing was saved\.\n1\. Current Status has 1 bullets, the format names exactly 7 \(missing: Just finished, /);
    expect(r.structuredContent!.problems).toEqual([expect.objectContaining({ check: "page_status_bullets" })]);
    expect(gh.puts).toHaveLength(0);
    expect(gh.files.has(PAGE)).toBe(false);
  });
  it("lists every problem at once", async () => {
    const r = await write(PAGE, projectPage({ bullets: ["**Where it stands:** one"], details: "x".repeat(9500) }));
    expect(refused(r).sort()).toEqual(["page_details_hard", "page_status_bullets"]);
    expect(r.content![0].text).toContain("(2 problems)");
    expect(r.content![0].text).toMatch(/\n2\. /);
  });
});

describe("project pages", () => {
  it("accepts a page in the format, with no warnings", async () => {
    const r = await write(PAGE, projectPage());
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent!.warnings).toBeUndefined();
    expect(gh.files.get(PAGE)).toBe(projectPage());
  });

  it("blocks Current Status that is not exactly seven bullets, or that lacks a labelled bullet", async () => {
    expect(refused(await write(PAGE, projectPage({ bullets: [...bulletsOf(() => "x"), "**Extra:** eight"] })))).toEqual(["page_status_bullets"]);
    const swapped = LABELS.map(l => `**${l === "Paused work" ? "Spare" : l}:** x`);
    const r = await write(PAGE, projectPage({ bullets: swapped }));
    expect(r.content![0].text).toContain("Current Status bullets missing: Paused work");
  });

  it("blocks the hard size limits and only warns near them (budgets and severities come from housekeeping.json)", async () => {
    expect(refused(await write(PAGE, projectPage({ bullets: bulletsOf(() => "x".repeat(250)) })))).toEqual(["page_status_hard"]);
    expect(refused(await write(PAGE, projectPage({ details: "y".repeat(9001) })))).toEqual(["page_details_hard"]);
    const big = await write(PAGE, projectPage({ details: `${"y".repeat(8000)}\n`, extra: "## Extra\n\n" + "z".repeat(10_000) }));
    expect(refused(big)).toEqual(["page_hard"]);
    expect(gh.puts).toHaveLength(0);

    // near the limits: written, with warnings
    const near = await write(PAGE, projectPage({ bullets: bulletsOf(() => "x".repeat(130)), details: `${"d".repeat(6500)}\n` }));
    expect(near.isError).toBeFalsy();
    const w = near.structuredContent!.warnings as string[];
    expect(w.some(x => x.startsWith("Current Status is") && x.includes("over its limit of 900"))).toBe(true);
    expect(w.some(x => x.startsWith("Details is") && x.includes("budget 6,000"))).toBe(true);
    expect(gh.puts).toHaveLength(1);
  });

  it("reads the budgets and the severities from the repository, not from the code", async () => {
    const tight = structuredClone(HOUSEKEEPING);
    tight.size_budgets.project_page.details_hard_chars = 500;
    gh.files.set("tools/jobs/housekeeping.json", JSON.stringify(tight));
    expect(refused(await write(PAGE, projectPage({ details: "y".repeat(600) })))).toEqual(["page_details_hard"]);
    const lax = structuredClone(HOUSEKEEPING);
    lax.close_checks.page_status_bullets = "warn";
    gh.files.set("tools/jobs/housekeeping.json", JSON.stringify(lax));
    const r = await write(PAGE, projectPage({ bullets: ["**Where it stands:** one"] }));
    expect(r.isError).toBeFalsy();
    expect((r.structuredContent!.warnings as string[])[0]).toContain("Current Status has 1 bullets");
  });

  it("falls back to the built-in budgets, with every finding a warning, when there are no housekeeping settings", async () => {
    gh.files.delete("tools/jobs/housekeeping.json");
    const r = await write(PAGE, projectPage({ bullets: ["**Where it stands:** one"] }));
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent!.warnings).toBeDefined();
    expect(parseRules("not json").budgets).toEqual(DEFAULT_BUDGETS);
    expect(parseRules(null).closeChecks).toEqual({});
  });

  it("enforces the sections in order, the frontmatter and a clean format block, whatever the severity setting says", async () => {
    const noGoal = projectPage().replace("## Goal\n\nShip it.\n\n", "");
    expect(refused(await write(PAGE, noGoal))).toEqual(["format_sections"]);
    const swapped = projectPage().replace("## Goal", "## Tmp").replace("## Details", "## Goal").replace("## Tmp", "## Details");
    expect((await write(PAGE, swapped)).content![0].text).toContain("sections out of order");
    expect(refused(await write(PAGE, projectPage().replace(/^---[\s\S]*?---\n/, "")))).toEqual(["format_frontmatter"]);
    expect(refused(await write(PAGE, projectPage({ extra: "\n<!-- FORMAT: copied -->\n" })))).toEqual(["format_block"]);
    expect(refused(await write(PAGE, projectPage().replace("status: active", "status: on: hold")))).toEqual(["format_yaml"]);
    expect(refused(await write(PAGE, projectPage({ extra: "\n### Heartbeat 2026-12-01\n\nold\n" })))).toEqual(["format_heartbeat"]);
  });

  it("warns, and does not block, about extra sections", async () => {
    const r = await write(PAGE, projectPage({ extra: "\n## Notes\n\nmore\n" }));
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent!.warnings).toContain("extra sections: Notes");
  });

  describe("Current Status replaced, never appended to", () => {
    const seed = () => gh.files.set(PAGE, projectPage());
    const sha = () => gh.sha(projectPage());
    it("accepts a whole replacement with a fresh stamp", async () => {
      seed();
      const next = projectPage({ stamp: "_Updated 2026-12-17 09:00 UTC by the PM_", bullets: bulletsOf(l => (l === "Where it stands" ? "moving" : "short")), lastUpdated: "2026-12-17" });
      const r = await write(PAGE, next, { sha: sha() });
      expect(r.isError).toBeFalsy();
    });
    it("blocks dated progress bullets, and a second block, and a stale stamp", async () => {
      seed();
      const dated = projectPage({ stamp: "_Updated 2026-12-17 09:00 UTC by the PM_", bullets: [...bulletsOf(() => "short"), "Merged 9 Dec the loan fix"] });
      const r = await write(PAGE, dated, { sha: sha() });
      expect(refused(r).sort()).toEqual(["page_appended", "page_status_bullets"]);
      expect(r.content![0].text).toMatch(/dated progress bullets \("Merged 9 Dec the loan fix"\)/);
      const stale = projectPage({ bullets: bulletsOf(l => (l === "Next step" ? "changed" : "short")) }); // same stamp as before
      expect((await write(PAGE, stale, { sha: sha() })).content![0].text).toContain('the "_Updated" stamp was left at 2026-12-16 10:00; write a fresh one with the time');
    });
    it("is not judged when Current Status did not change, or on a new page", () => {
      const p = projectPage();
      expect(appendedStatus(p, p, DEFAULT_BUDGETS, LABELS)).toEqual([]);
      expect(appendedStatus(p, p.replace("short", "short"), DEFAULT_BUDGETS, LABELS)).toEqual([]);
    });
  });

  describe("archive before cutting", () => {
    const old = projectPage({ details: "### Financing\n\nLoans reach 75% of cost once a plant earns.\n\nThe seed is two million dollars.\n\n### Terms\n\nSigned supply contracts arrive 60 to 90 days into Act 2.\n" });
    const cutNew = projectPage({ details: "### Financing\n\nLoans reach 75% of cost once a plant earns.\n" });
    it("refuses lines cut from the page when no archive copy exists", async () => {
      gh.files.set(PAGE, old);
      const r = await write(PAGE, cutNew, { sha: gh.sha(old) });
      expect(refused(r)).toEqual(["page_archive_first"]);
      expect(r.content![0].text).toContain('lines removed with no archive copy (2)');
      expect(r.content![0].text).toContain("projects/Acme/Atlas/archive/Atlas YYYY-MM.md");
      expect(gh.files.get(PAGE)).toBe(old);
    });
    it("accepts the same write once the lines exist word for word in the project's archive folder (the archive is written first)", async () => {
      gh.files.set(PAGE, old);
      const archive = await write("projects/Acme/Atlas/archive/Atlas 2026-12.md", "# Archive\n\nThe seed is  two million\ndollars.\n\n### Terms\n\nSigned supply contracts arrive 60 to 90 days into Act 2.\n");
      expect(archive.isError).toBeFalsy(); // not a record: no format applies to archive files
      const r = await write(PAGE, cutNew, { sha: gh.sha(old) });
      expect(r.isError).toBeFalsy();
      expect(gh.files.get(PAGE)).toBe(cutNew);
    });
    it("also accepts lines that now live in the project's documents folder, in a nested folder, or in the legacy archive/projects", async () => {
      gh.files.set(PAGE, old);
      gh.files.set("projects/Acme/Atlas/documents/plans/Finance.md", "The seed is two million dollars.\n\n### Terms\n\nSigned supply contracts arrive 60 to 90 days into Act 2.\n");
      expect((await write(PAGE, cutNew, { sha: gh.sha(old) })).isError).toBeFalsy();
      gh.files.set(PAGE, old); gh.files.delete("projects/Acme/Atlas/documents/plans/Finance.md");
      gh.files.set("archive/projects/Atlas 2026-11.md", "The seed is two million dollars.\n### Terms\nSigned supply contracts arrive 60 to 90 days into Act 2.");
      expect((await write(PAGE, cutNew, { sha: gh.sha(old) })).isError).toBeFalsy();
    });
    it("does not count a line edited in place, a rewritten History day, or Current Status as cut", () => {
      const a = projectPage({ details: "### X\n\nLoans reach 75% of cost once a plant earns.\n", history: ["**16 Dec** — Filed the page."] });
      const b = projectPage({ details: "### X\n\nLoans reach 80% of cost once a plant earns and has customers.\n", history: ["**16 Dec** — Filed and reviewed the page."] });
      expect(cutLines(a, b)).toEqual([]);
      expect(cutLines(a, projectPage({ details: "### X\n", history: ["**16 Dec** — Filed the page."] }))).toEqual(["Loans reach 75% of cost once a plant earns."]);
      expect(similar("abcdef", "abcdef")).toBe(1);
      expect(similar("loans reach 75%", "totally different words")).toBeLessThan(0.6);
    });
    it("is not applied to a new page", async () => {
      expect((await write(PAGE, cutNew)).isError).toBeFalsy();
    });
  });

  describe('"Waiting on Jordan" names an open task', () => {
    beforeEach(() => {
      gh.files.set("tasks/Vendor choice.md", TASK("H-5", "open"));
      gh.files.set("tasks/Doing it.md", TASK("H-6", "in progress"));
      gh.files.set("tasks/Finished.md", TASK("H-7", "done"));
      gh.files.set("archive/tasks/Long gone.md", TASK("H-8", "done"));
    });
    it("accepts nothing, and items that name open or in-progress tasks", async () => {
      expect((await write(PAGE, projectPage({ waiting: "nothing" }))).isError).toBeFalsy();
      gh.files.delete(PAGE);
      expect((await write(PAGE, projectPage({ waiting: "the vendor choice (H-5, asked 9 Dec); the budget (H-6, due 20 Dec)" }))).isError).toBeFalsy();
    });
    it("refuses an item with no task number, or a task that does not exist, is done or is archived", async () => {
      let r = await write(PAGE, projectPage({ waiting: "the vendor choice" }));
      expect(refused(r)).toEqual(["waiting_task"]);
      expect(r.content![0].text).toContain('"the vendor choice" names no task');
      r = await write(PAGE, projectPage({ waiting: "a thing (H-99, asked 1 Dec); another (H-7); a third (H-8)" }));
      expect(r.content![0].text).toContain("H-99, which does not exist");
      expect(r.content![0].text).toContain("H-7, which is done");
      expect(r.content![0].text).toContain("H-8, which is archived");
      expect(gh.puts).toHaveLength(0);
    });
    it("does not read task cards at all when nothing is waiting", async () => {
      gh.calls.length = 0;
      await write(PAGE, projectPage({ waiting: "none" })); // a new page: no archive pool either
      expect(gh.calls.filter(c => c === "GRAPHQL")).toHaveLength(0);
    });
    it("parses the items into one per task", () => {
      expect(waitingItems(projectPage({ waiting: "A (H-1); B (H-2)" }))).toEqual(["A (H-1)", "B (H-2)"]);
      expect(waitingItems(projectPage({ waiting: "Nothing right now" }))).toBeNull();
      expect(waitingItems("no such line")).toBeNull();
    });
    it("is skipped for an archived project", async () => {
      expect((await write(PAGE, projectPage({ status: "archived", waiting: "the vendor choice" }))).isError).toBeFalsy();
    });
  });
});

describe("other records", () => {
  it("checks a person against formats/person.md: sections in order, and frontmatter", async () => {
    expect((await write("people/Jane Doe.md", personPage())).isError).toBeFalsy();
    expect((await write("people/Jane Two.md", personPage({ headings: ["Who They Are", "Timeline"] }))).content![0].text).toContain("sections missing: Where Things Stand, Related");
    expect((await write("people/Jane Three.md", personPage({ headings: ["Who They Are", "Timeline", "Where Things Stand", "Related"] }))).content![0].text).toContain("sections out of order");
    expect(refused(await write("people/Jane Four.md", personPage({ head: "" })))).toEqual(["format_frontmatter"]);
    expect(gh.files.has("people/Jane Four.md")).toBe(false);
  });
  it("reads the headings from the repository's own template", async () => {
    gh.files.set("formats/person.md", "---\ntags: [person]\n---\n# {{Name}}\n\n## Who They Are\n\n## Brand New Section\n\n<!-- FORMAT: x -->");
    expect((await write("people/Jane Doe.md", personPage())).content![0].text).toContain("sections missing: Brand New Section");
  });
  it("checks companies and research (intel) the same way", async () => {
    expect(refused(await write("companies/Acme Ltd.md", "---\ntags: [company]\n---\n# Acme\n\n## Facts\n"))).toEqual(["format_sections"]);
    expect(refused(await write("research/Topic.md", "---\ntags: [intel]\n---\n# T\n\n## Summary\n"))).toEqual(["format_sections"]);
  });
  it("lets meetings be filed (meetings/ is writable) and checks them against formats/meeting.md, Prep allowed and uncounted", async () => {
    const m = (extra = "") => `---\ntags: [meeting]\ndate: 2026-12-17\n---\n# Call\n\n## Summary\n\nx\n\n## Action Items\n\nx\n\n## Key Points\n\nx\n\n## Related\n\nx\n${extra}`;
    expect((await write("meetings/2026-12-17 Call.md", m())).isError).toBeFalsy();
    expect(gh.files.has("meetings/2026-12-17 Call.md")).toBe(true);
    const prep = await write("meetings/2026-12-18 Prep.md", m(`\n## Prep\n\n${"line\n".repeat(200)}`));
    expect(prep.isError).toBeFalsy();
    expect(prep.structuredContent!.warnings).toBeUndefined();
    const bad = await write("meetings/2026-12-19 Bad.md", "---\ntags: [meeting]\n---\n# C\n\n## Summary\n");
    expect(refused(bad)).toEqual(["format_sections"]);
    expect(gh.files.has("meetings/2026-12-19 Bad.md")).toBe(false);
    expect((await call("file_remove", { path: "meetings/2026-12-17 Call.md" })).isError).toBeFalsy();
  });
  it("checks only frontmatter on task cards and daily notes", async () => {
    expect((await write("tasks/New task.md", TASK("H-20"))).isError).toBeFalsy();
    expect(refused(await write("tasks/Bad.md", "hello"))).toEqual(["format_frontmatter"]);
    expect(refused(await write("daily/2026-12-17 Harold.md", "# Notes\n"))).toEqual(["format_frontmatter"]);
    expect((await write("daily/2026-12-17 Harold.md", "---\ntags: [daily]\n---\n# Notes\n")).isError).toBeFalsy();
    expect(refused(await write("tasks/Yaml.md", "---\ntitle: Why: because\n---\nx"))).toEqual(["format_yaml"]);
  });
  it("leaves non-records alone: office files, documents, assets, archive, non-Markdown", async () => {
    gh.files.delete("office/settings"); // the seed has one; write a new one
    for (const p of ["office/new-note.md", "office/settings", "projects/Acme/Atlas/documents/Plan.md", "projects/Acme/Atlas/assets/data.json", "projects/Acme/Atlas/archive/Atlas 2026-12.md", "projects/Acme/Atlas/notes.md"]) {
      const r = await write(p, "no frontmatter at all");
      expect(r.isError, p).toBeFalsy();
    }
  });
  it("types paths by folder", () => {
    expect(recordType("projects/Acme/Atlas/Atlas.md")).toBe("project");
    expect(recordType("projects/Acme/Atlas/documents/Atlas.md")).toBeNull();
    expect(recordType("projects/Atlas/Atlas.md")).toBe("project");
    expect(recordType("projects/Acme/Atlas/Other.md")).toBeNull();
    expect(recordType("people/README.md")).toBeNull();
    expect(recordType("people/a.txt")).toBeNull();
  });
});

describe("AI attribution in the commit message", () => {
  it("is refused on any write, nothing written", async () => {
    for (const message of ["H-1: new\n\nCo-Authored-By: Claude Sonnet <noreply@anthropic.com>", "x\n\nClaude-Session: https://claude.ai/code/session_01", "Generated with [Claude Code](https://claude.com/claude-code)", "see https://claude.ai/code/abc"]) {
      const r = await write("tasks/T.md", TASK(), { message });
      expect(r.structuredContent!.code, message).toBe("filing");
      expect(refused(r)).toEqual(["ai_attribution"]);
    }
    expect(gh.puts).toHaveLength(0);
    expect((await write("office/note.md", "x", { message: "Co-authored-by: Claude <a@b.c>" })).structuredContent!.code).toBe("filing");
  });
  it("allows ordinary messages, including ones that mention a person called Claude without attribution", async () => {
    expect((await write("tasks/T.md", TASK(), { message: "H-1: new card\n\nCo-authored-by: Jordan <d@example.com>" })).isError).toBeFalsy();
    expect((await write("tasks/U.md", TASK("H-2"), { message: "Met Claude from Acme" })).isError).toBeFalsy();
  });
});

describe("YAML frontmatter validity", () => {
  it("accepts what Harold writes and names what a YAML reader would choke on", () => {
    expect(yamlFailure("---\ntags: [task]\nid: H-1\ntitle: \"A: b\"\nstatus: open   # comment\nblocked_by:\n---\nbody")).toBeNull();
    expect(yamlFailure("---\nlabels: [a, b]\npeople: [[Jane Doe]]\n---\n")).toBeNull();
    expect(yamlFailure("---\ntitle: Why: because\n---\n")).toMatch(/an unquoted ": "/);
    expect(yamlFailure('---\ntitle: "never closed\n---\n')).toMatch(/never closed/);
    expect(yamlFailure("---\nfolder: {{path}}\n---\n")).toMatch(/{{/);
    expect(yamlFailure("---\nnot a field\n---\n")).toMatch(/not a "key: value" line/);
    expect(yamlFailure("no frontmatter")).toBeNull();
  });
});

describe("writes that pass", () => {
  it("still commit exactly as before, with the caller's message, and keep CAS conflicts", async () => {
    const r = await write("tasks/T.md", TASK(), { message: "H-1: new" });
    expect(r.isError).toBeFalsy();
    expect(gh.puts.at(-1)).toMatchObject({ path: "tasks/T.md", message: "H-1: new", branch: "main" });
    const again = await write("tasks/T.md", TASK("H-1", "done"));
    expect(again.structuredContent!.code).toBe("conflict");
  });
  it("run the checks against the branch named by ref", async () => {
    await write("people/Jane Doe.md", personPage(), { ref: "scratch" });
    expect(h.branches).toContain("scratch");
  });
  it("do not run the format rules when the secret scan or the folder rules refuse first", async () => {
    expect((await write("tasks/S.md", "key ghp_" + "a".repeat(36))).structuredContent!.code).toBe("secret");
    expect((await write("bin/harold", "x")).structuredContent!.code).toBe("forbidden");
  });
});

describe("the Current Status stamp", () => {
  it("wants exactly one stamp in the form _Updated YYYY-MM-DD HH:MM UTC by <who>_", () => {
    expect(stampFindings(projectPage({ stamp: "_Updated 2026-12-17 09:00 UTC by the PM_" }))).toEqual([]);
    expect(stampFindings(projectPage({ stamp: "_Updated 2026-12-17 09:00 by the PM_" }))[0].message).toMatch(/not in the format's form/);
    expect(stampFindings(projectPage({ stamp: "_Updated 2026-12-17 by the PM; re-sectioned 25 Nov_" }))[0].check).toBe("page_status_stamp");
    expect(stampFindings(projectPage({ stamp: "" }))[0].message).toMatch(/no "_Updated" stamp/);
    expect(stampFindings(projectPage({ stamp: "_Updated 2026-12-17 09:00 UTC by the PM_\n_Updated 2026-12-16 10:00 UTC by the PM_" }))[0].message).toMatch(/2 "_Updated" stamps/);
  });
});
