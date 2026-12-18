import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW, taskCard } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { fm } from "../../src/cards.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });
const card = (ref: string) => { const e = [...gh.files].find(([, t]) => fm(t).id === ref); return e ? { path: e[0], text: e[1], fm: fm(e[1]) } : null; };

describe("tool annotations", () => {
  it("marks every reading tool read-only, the three writers as writes, and describes each plainly", async () => {
    const tools = (await h.client.listTools()).tools;
    const reads = ["harold_start_here", "file_list", "file_read", "file_read_many", "harold_search", "harold_related", "harold_where", "harold_status", "task_list", "harold_check"];
    const writes = ["file_write", "task_create", "task_update", "log_contact"];
    for (const n of reads) expect(tools.find(t => t.name === n)!.annotations, n).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    for (const n of writes) expect(tools.find(t => t.name === n)!.annotations, n).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(tools.find(t => t.name === "file_remove")!.annotations).toMatchObject({ destructiveHint: true });
    for (const t of tools) { expect(t.description!.length, t.name).toBeGreaterThan(80); expect(t.title, t.name).toBeTruthy(); }
    for (const n of ["task_create", "task_update", "log_contact"]) expect(tools.find(t => t.name === n)!.description).toMatch(/Writes to the repository/);
    for (const n of ["harold_search", "harold_related", "harold_where", "harold_status", "task_list", "harold_check"]) expect(tools.find(t => t.name === n)!.description).toMatch(/Read-only/);
  });
});

describe("task_create", () => {
  it("takes the next free number (live and archived), resolves the project, files the card in the task format, one commit", async () => {
    const r = (await call("task_create", { title: "Wire the deposit", project: "the game", due: "2026-12-30", urgency: "high", description: "Send it.", contact: "Sammy" })).structuredContent!;
    expect(r).toMatchObject({ ref: "H-10", existed: false, project: "Atlas", file: "tasks/Wire the deposit.md" });
    const c = card("H-10")!;
    expect(c.fm).toMatchObject({ id: "H-10", title: "Wire the deposit", project: "Atlas", due: "2026-12-30", urgency: "high", status: "open", people: "[[Sam Lee]]", created: "2026-12-17" });
    expect(c.text).toContain("# Wire the deposit\n\nSend it.");
    expect(gh.commits.at(-1)!.paths).toEqual(["tasks/Wire the deposit.md"]);
    expect(gh.commits.at(-1)!.message).toBe("task: create H-10 Wire the deposit");
    expect(gh.puts).toHaveLength(0);
  });
  it("gives sixteen concurrent creates sixteen different numbers, none lost", async () => {
    const rs = await Promise.all(Array.from({ length: 16 }, (_, i) => call("task_create", { title: `Parallel ${i}`, project: "Atlas" })));
    for (const r of rs) expect(r.isError, JSON.stringify(r.structuredContent)).toBeFalsy();
    const refs = rs.map(r => r.structuredContent!.ref as string);
    expect(new Set(refs).size).toBe(16);
    expect(refs.map(r => Number(r.slice(2))).sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => 10 + i));
    expect([...gh.files.keys()].filter(f => f.startsWith("tasks/Parallel"))).toHaveLength(16);
  });
  it("redoes the work when another writer lands between its read and its commit", async () => {
    gh.beforeRefUpdate = () => { gh.files.set("tasks/Sneaky.md", taskCard({ id: "H-10", title: "Sneaky", project: "Atlas" })); gh.bump(); };
    const r = (await call("task_create", { title: "After the sneak", project: "Atlas" })).structuredContent!;
    expect(r.ref).toBe("H-11");
    expect(card("H-10")!.path).toBe("tasks/Sneaky.md");
  });
  it("refuses an unknown project (no match), a bad date, urgency, blocked_by and contact; nothing is written", async () => {
    const before = gh.commits.length;
    const p = await call("task_create", { title: "x", project: "Zorp Ventures" });
    expect(p.isError).toBe(true);
    expect(p.structuredContent!.message).toMatch(/no project matches/);
    expect((await call("task_create", { title: "x", project: "Atlas", due: "2026-02-31" })).structuredContent!.message).toMatch(/real date/);
    expect((await call("task_create", { title: "x", project: "Atlas", blocked_by: "H-5" })).structuredContent!.message).toMatch(/closed task blocks nothing/);
    expect((await call("task_create", { title: "x", project: "Atlas", blocked_by: "H-99" })).structuredContent!.message).toMatch(/no task H-99/);
    expect((await call("task_create", { title: "x", project: "Atlas", contact: "Sam" })).structuredContent!.message).toMatch(/near matches/);
    expect((await call("task_create", { title: "Token ghp_" + "a".repeat(40), project: "Atlas" })).structuredContent!.code).toBe("secret");
    expect(gh.commits).toHaveLength(before);
  });
  it("accepts global, links blocked_by, and returns the existing open task for the same title and project", async () => {
    expect((await call("task_create", { title: "Housekeeping", project: "global", blocked_by: "H-1" })).structuredContent).toMatchObject({ ref: "H-10", project: "global" });
    expect(card("H-10")!.fm.blocked_by).toBe("H-1");
    const dup = (await call("task_create", { title: "call the bank", project: "Atlas" })).structuredContent!;
    expect(dup).toMatchObject({ ref: "H-1", existed: true });
    expect(card("H-11")).toBeNull();
  });
  it("names a card with the ref when another card already has the name in any letter case", async () => {
    gh.files.set("tasks/WIRE IT.md", taskCard({ id: "H-30", title: "Wire it", project: "Atlas", status: "done" }));
    const r = (await call("task_create", { title: "wire it", project: "Atlas" })).structuredContent!;
    expect(r.file).toBe("tasks/wire it (H-31).md");
  });
  it("quotes titles YAML would misread", async () => {
    await call("task_create", { title: "Draft the Q1 plan: budget & hiring", project: "global" });
    expect(card("H-10")!.fm.title).toBe("Draft the Q1 plan: budget & hiring");
  });
});

describe("task_update", () => {
  it("changes status with the completed date, one commit, and lists tasks the closed one was blocking", async () => {
    gh.files.set("tasks/Held.md", taskCard({ id: "H-7", title: "Held", project: "Atlas", blocked_by: "H-4" }));
    const r = (await call("task_update", { ref: "H-4", status: "done" })).structuredContent!;
    expect(r).toMatchObject({ ref: "H-4", status: "done", previous_status: "open", still_blocked_by_this: ["H-7"] });
    expect(card("H-4")!.fm).toMatchObject({ status: "done", completed: "2026-12-17" });
    expect(gh.commits.at(-1)!.paths).toEqual(["tasks/Blocker waiting on Sam Lee.md"]);
    const re = (await call("task_update", { ref: "h-4", status: "open" })).structuredContent!;
    expect(re.status).toBe("open");
    expect(card("H-4")!.fm.completed).toBe("");
  });
  it("cancels with the American spelling, stamps completed and lists what it was blocking", async () => {
    gh.files.set("tasks/Held.md", taskCard({ id: "H-7", title: "Held", project: "Atlas", blocked_by: "H-4" }));
    const r = (await call("task_update", { ref: "H-4", status: "canceled" })).structuredContent!;
    expect(r).toMatchObject({ ref: "H-4", status: "canceled", still_blocked_by_this: ["H-7"] });
    expect(card("H-4")!.fm).toMatchObject({ status: "canceled", completed: "2026-12-17" });
  });
  it("refuses the British spelling cancelled as a new status (only canceled is written)", async () => {
    const n = gh.commits.length;
    const r = await call("task_update", { ref: "H-2", status: "cancelled" });
    expect(r.isError).toBe(true);
    expect(gh.commits).toHaveLength(n);
  });
  it("treats a card written as cancelled before the change as closed: it blocks nothing", async () => {
    gh.files.set("tasks/Gone.md", taskCard({ id: "H-8", title: "Gone", project: "Atlas", status: "cancelled" }));
    expect((await call("task_update", { ref: "H-2", blocked_by: "H-8" })).structuredContent!.message).toMatch(/H-8 is canceled: a closed task blocks nothing/);
  });
  it("edits due, urgency, project, blocked_by and notes; clears with empty strings; leaves the rest of the card alone", async () => {
    await call("task_update", { ref: "H-2", due: "2026-12-31", urgency: "low", project: "global", blocked_by: "H-1", description: "New notes." });
    const c = card("H-2")!;
    expect(c.fm).toMatchObject({ due: "2026-12-31", urgency: "low", project: "global", blocked_by: "H-1", id: "H-2", created: "2026-12-01" });
    expect(c.text).toContain("# Send deck\n\nNew notes.");
    await call("task_update", { ref: "H-2", due: "", blocked_by: "" });
    expect(card("H-2")!.fm).toMatchObject({ due: "", blocked_by: "" });
  });
  it("renames the card file with a new title, in one commit", async () => {
    await call("task_update", { ref: "H-2", title: "Send the new deck" });
    expect(gh.files.has("tasks/Send deck.md")).toBe(false);
    expect(card("H-2")!.path).toBe("tasks/Send the new deck.md");
    expect(card("H-2")!.text).toContain("# Send the new deck");
    expect(gh.commits.at(-1)!.paths.sort()).toEqual(["tasks/Send deck.md", "tasks/Send the new deck.md"]);
  });
  it("refuses unknown tasks, empty updates, bad values; nothing is written", async () => {
    const n = gh.commits.length;
    expect((await call("task_update", { ref: "H-404", status: "done" })).structuredContent!.code).toBe("not_found");
    expect((await call("task_update", { ref: "nonsense", status: "done" })).structuredContent!.code).toBe("invalid");
    expect((await call("task_update", { ref: "H-2" })).structuredContent!.message).toMatch(/Nothing to update/);
    expect((await call("task_update", { ref: "H-2", blocked_by: "H-2" })).structuredContent!.message).toMatch(/itself/);
    expect((await call("task_update", { ref: "H-2", project: "qqqq" })).structuredContent!.message).toMatch(/no project matches/);
    expect((await call("task_update", { ref: "H-2", due: "13/12" })).structuredContent!.code).toBe("invalid");
    expect(gh.commits).toHaveLength(n);
  });
  it("survives a concurrent write elsewhere in the repository", async () => {
    gh.beforeRefUpdate = () => { gh.files.set("people/Zed.md", "x"); gh.bump(); };
    expect((await call("task_update", { ref: "H-2", status: "in progress" })).structuredContent!.status).toBe("in progress");
  });
});

describe("log_contact", () => {
  it("adds a Timeline line (newest first) and moves last_contact on a person's card, matching by alias", async () => {
    const r = (await call("log_contact", { contact: "Sammy", payload: { subject: "Loan call", type: "call" } })).structuredContent!;
    expect(r).toMatchObject({ logged: true, card: "people/Sam Lee.md", timeline_line: "**2026-12-17** — Loan call (call)", last_contact: "2026-12-17" });
    const t = gh.files.get("people/Sam Lee.md")!;
    expect(t).toMatch(/## Timeline\n\n- \*\*2026-12-17\*\* — Loan call \(call\)\n- \*\*2026-11-01\*\* — Intro call \(call\)/);
    expect(fm(t)).toMatchObject({ last_contact: "2026-12-17", last_updated: "2026-12-17" });
    expect(gh.commits.at(-1)!.message).toBe("contact: log Sam Lee 2026-12-17");
  });
  it("does not move last_contact back for an older interaction, writes nothing twice, and leaves company cards without last_contact", async () => {
    await call("log_contact", { contact: "Sam Lee", payload: { subject: "Old chat", occurred_at: "2026-10-01" } });
    expect(fm(gh.files.get("people/Sam Lee.md")!).last_contact).toBe("2026-11-01");
    const n = gh.commits.length;
    expect((await call("log_contact", { contact: "Sam Lee", payload: { subject: "Old chat", occurred_at: "2026-10-01" } })).structuredContent!.logged).toBe(false);
    expect(gh.commits).toHaveLength(n);
    const c = (await call("log_contact", { contact: "Acme Corp", kind: "company", payload: { subject: "Sent terms" } })).structuredContent!;
    expect(c.logged).toBe(true);
    expect(c.last_contact).toBeUndefined();
    expect(fm(gh.files.get("companies/Acme Corp.md")!).last_contact).toBeUndefined();
  });
  it("never matches part of a name; says what is near; refuses a missing subject, bad type, bad date", async () => {
    const r = await call("log_contact", { contact: "Sam", payload: { subject: "x" } });
    expect(r.structuredContent!.code).toBe("not_found");
    expect(r.structuredContent!.message).toMatch(/near matches, not used: Sam Lee/);
    expect((await call("log_contact", { contact: "Sam Lee", payload: {} })).structuredContent!.message).toMatch(/subject/);
    expect((await call("log_contact", { contact: "Sam Lee", payload: { subject: "x", type: "fax" } })).structuredContent!.message).toMatch(/not one of/);
    expect((await call("log_contact", { contact: "Sam Lee", payload: { subject: "x", occurred_at: "yesterday-ish" } })).structuredContent!.message).toMatch(/unreadable date/);
    expect((await call("log_contact", { contact: "Sam Lee", action: "crm_task" as never, payload: {} })).isError).toBe(true);
  });
  it("upsert_contact creates a card in the person format, then changes only the fields given", async () => {
    const c = (await call("log_contact", { contact: "New Person", action: "upsert_contact", payload: { warmth: "Warm", role: "CFO", org: "Acme Corp", email: "n@example.com" } })).structuredContent!;
    expect(c).toMatchObject({ created: true, card: "people/New Person.md" });
    const t = gh.files.get("people/New Person.md")!;
    expect(fm(t)).toMatchObject({ warmth: "Warm", role: "CFO", company: "[[Acme Corp]]", status: "active" });
    expect(t).toMatch(/## Who They Are[\s\S]*## Where Things Stand[\s\S]*## Timeline[\s\S]*## Related/);
    const u = (await call("log_contact", { contact: "New Person", action: "upsert_contact", payload: { warmth: "Hot", next_followup: "2026-12-24" } })).structuredContent!;
    expect(u.changed).toEqual(["warmth", "next_followup"]);
    expect(fm(gh.files.get("people/New Person.md")!)).toMatchObject({ warmth: "Hot", next_followup: "2026-12-24", role: "CFO" });
    expect((await call("log_contact", { contact: "New Person", action: "upsert_contact", payload: { warmth: "Boiling" } })).structuredContent!.message).toMatch(/warmth/);
    expect((await call("log_contact", { contact: "Acme Corp", action: "upsert_contact", payload: { warmth: "Hot" } })).structuredContent!.message).toMatch(/company card has no warmth/);
  });
});
