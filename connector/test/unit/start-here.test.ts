import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { AGENTS, caller, connectHarold, mapEntry, seedHarold, type Harness } from "./harold-fixtures.js";
import { buildInstructions, INSTRUCTIONS, INSTRUCTIONS_MAX_CHARS, INSTRUCTIONS_READ_TIMEOUT_MS, INSTRUCTIONS_TTL_MS, liveInstructions, playbookNote, playbookTrigger, resetInstructionsCache, STATIC_INSTRUCTIONS } from "../../src/instructions.js";
import { type Playbook, buildStartPack, describeRole, parseFrontmatterField, parseProjectMap, projectMapSection, START_TARGET_CHARS, todayInZone } from "../../src/orientation.js";
import { HaroldRepo } from "../../src/github.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  gh = new FakeGithub();
  gh.users.set("tok-owner", OWNER);
  seedHarold(gh);
  h = await connectHarold(gh);
  call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });
/** A fresh client on the same fake GitHub, without clearing the instructions cache; returns what initialize sent. */
async function connectAgain(): Promise<string | undefined> {
  const { connectHaroldKeepCache } = await import("./harold-fixtures.js");
  return (await connectHaroldKeepCache(gh)).client.getInstructions();
}

describe("server instructions", () => {
  it("say what Harold is and to call the start tool inside the first 512 characters, and stay small", () => {
    const head = STATIC_INSTRUCTIONS.slice(0, 512);
    expect(head).toMatch(/Harold/);
    expect(head).toMatch(/second brain/);
    expect(head).toMatch(/call harold_start_here/);
    expect(head).toMatch(/before anything else/);
    // the opening paragraph stands alone inside the 512
    expect(STATIC_INSTRUCTIONS.indexOf("\n\n")).toBeLessThan(512);
    expect(STATIC_INSTRUCTIONS).toMatch(/again after a long gap or a compaction, and never answer from memory/);
    expect(STATIC_INSTRUCTIONS).toMatch(/before anything else in every conversation, even for a quick or personal request/);
    expect(STATIC_INSTRUCTIONS.length).toBeLessThan(2_500);
    expect(INSTRUCTIONS).toBe(STATIC_INSTRUCTIONS);
  });
  it("name every tool and every error code", () => {
    for (const t of ["harold_start_here", "file_list", "file_read", "file_read_many", "file_write", "file_remove"]) expect(STATIC_INSTRUCTIONS).toContain(t);
    for (const c of ["conflict", "not_found", "forbidden", "invalid", "secret", "too_large", "binary", "filing"]) expect(STATIC_INSTRUCTIONS).toContain(c);
  });
  it("at initialize carry the live playbook list, one line each with when to use it", async () => {
    const text = h.client.getInstructions()!;
    expect(text.startsWith("This is Harold: Jordan's second brain")).toBe(true); // the name from the About Me page
    expect(text).toContain("Playbooks (name: when to use it; file_read playbooks/<name>/SKILL.md and follow it exactly):");
    expect(text).toContain("\n- meeting-prep: when a meeting is coming up");
    expect(text).toContain("\n- morning-brief: at the start of the day or when they ask what is going on");
    expect(text).not.toContain("Prepare them for a meeting"); // the purpose sentence is left out; the trigger stays
    expect(text.length).toBeLessThanOrEqual(INSTRUCTIONS_MAX_CHARS);
  });
  it("pick up a new playbook at the next initialize once the cache (about a minute) has passed", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-17T14:00:00Z") });
    resetInstructionsCache();
    await connectAgain();
    gh.files.set("playbooks/log-it/SKILL.md", "---\nname: log-it\ndescription: Save a decision. Use when they state one.\n---\n# Playbook: Log It\n");
    expect(await connectAgain()).not.toContain("- log-it:"); // still cached
    vi.setSystemTime(new Date(Date.now() + INSTRUCTIONS_TTL_MS + 1));
    expect(await connectAgain()).toContain("\n- log-it: when they state one");
  });
  it("read the repository only for the handshake, never for tool listing or tool calls", async () => {
    await h.client.listTools();
    await call("file_read", { path: "AGENTS.md" });
    expect(h.branches).toEqual(["main"]); // the file_read alone
  });
  it("fall back to the static text when the playbooks can't be read, and don't cache the failure", async () => {
    for (const k of [...gh.files.keys()]) if (k.startsWith("playbooks/")) gh.files.delete(k);
    resetInstructionsCache();
    expect(await connectAgain()).toBe(STATIC_INSTRUCTIONS);
    const failing = { repo: "x/y", branch: "main", get: async () => { throw new Error("GitHub down"); } } as unknown as HaroldRepo;
    expect(await liveInstructions(failing)).toBe(STATIC_INSTRUCTIONS);
    seedHarold(gh);
    expect(await connectAgain()).toContain("- morning-brief:");
  });
  it("go out static rather than hold up the handshake when GitHub is slow", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const hanging = { repo: "slow/repo", branch: "main", get: () => new Promise(() => {}) } as unknown as HaroldRepo;
    const p = liveInstructions(hanging);
    await vi.advanceTimersByTimeAsync(INSTRUCTIONS_READ_TIMEOUT_MS + 1);
    expect(await p).toBe(STATIC_INSTRUCTIONS);
  });
});

describe("playbook lines", () => {
  const real = (name: string, description: string): Playbook => ({ name, path: `playbooks/${name}/SKILL.md`, description });
  it("keep the trigger: the 'Use …' sentence, not the purpose sentence before it", () => {
    expect(playbookTrigger("Brief Jordan on their day. Use at the start of the day or when they ask.")).toBe("at the start of the day or when they ask");
    expect(playbookTrigger("No trigger sentence here")).toBe("No trigger sentence here");
    expect(playbookTrigger("")).toBe("(no description)");
  });
  it("when a trigger is long, drop long asides and plain clauses first, and keep what Jordan says", () => {
    const d = "Prepare for meetings. Use when an event is less than 10 days out with its prep task open or missing, a meeting is under 24 hours away with no prep, another playbook hands over an upcoming meeting (a long aside that explains how the handover works), or Jordan says 'prep me for [event]'.";
    const t = playbookTrigger(d, 150);
    expect(t.length).toBeLessThanOrEqual(150);
    expect(t).toMatch(/^when an event is less than 10 days out/);
    expect(t).toContain("Jordan says 'prep me for [event]'");
    expect(t).not.toContain("long aside");
  });
  it("fit thirteen ~600-character descriptions under the ceiling, and any number of playbooks too", () => {
    const long = (i: number) => real(`playbook-${i}`, `Purpose sentence number ${i} that runs on for a while to fill space, and then some more words. Use when Jordan says 'thing ${i}', 'other thing', 'a third thing', when a related event happens on a weekday, when another playbook hands over material of type ${i}, after a restructure or migration, and on any correction to the records (an aside of reasonable length that explains more of the detail here). Always on.`);
    const thirteen = buildInstructions(Array.from({ length: 13 }, (_, i) => long(i)));
    expect(thirteen.length).toBeLessThanOrEqual(INSTRUCTIONS_MAX_CHARS);
    expect(thirteen).toContain("- playbook-12: when Jordan says 'thing 12'");
    const many = buildInstructions(Array.from({ length: 60 }, (_, i) => long(i)));
    expect(many.length).toBeLessThanOrEqual(INSTRUCTIONS_MAX_CHARS);
    expect(many.startsWith(STATIC_INSTRUCTIONS)).toBe(true);
    expect(playbookNote([])).toBe("");
  });
});

describe("harold_start_here", () => {
  it("is listed first, read-only, titled and described as the thing to call before anything else", async () => {
    const t = (await h.client.listTools()).tools.find(x => x.name === "harold_start_here")!;
    expect(t.title).toBe("Harold: start here");
    expect(t.description).toMatch(/start of every conversation, before anything else/);
    expect(t.description).toMatch(/who (the owner|Jordan) is, their projects and how they work/);
    expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect((await h.client.listTools()).tools[0].name).toBe("harold_start_here");
  });

  it("returns AGENTS.md, a trimmed project map, roles, playbooks and today's date, read live", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-17T14:00:00Z") });
    const r = await call("harold_start_here");
    expect(r.isError).toBeFalsy();
    const text = r.content![0].text;
    expect(text).toContain("# Harold: start here");
    expect(text).toContain("**Now: Thursday, December 17, 2026, 9:00 AM EST (America/New_York).**");
    expect(text).toContain(AGENTS.trim());
    // map: names, types, folders, aliases; not keywords, routes, people or notes
    expect(text).toContain("**Atlas** (venture) — projects/Acme/Atlas; aka Atlas, the game");
    expect(text).not.toContain("Old Thing"); // archived projects are left out of start-up
    expect(text).not.toMatch(/SECRETKEYWORD|ROUTESTEXT|NOTESTEXT|Sam Lee/);
    // roles: name, path and what it is, from the role file; the README is not a role
    expect(text).toContain("**chief-of-staff** (`roles/chief-of-staff.md`) — The Chief of Staff is Jordan's single point of contact");
    expect(text).toContain("**project-manager** (`roles/project-manager.md`)");
    expect(text).not.toContain("roles/README.md");
    // playbooks: one line of names; when to use each is in the server instructions, not repeated here
    expect(text).toContain("## Playbooks\n\nmeeting-prep, morning-brief. When and why to use each is in the Harold connector's instructions");
    expect(text).not.toContain("Brief Jordan on their day");
    // the pack is the text content, and nothing else: a client that prefers structured content must not hide it
    expect(r.content).toHaveLength(1);
    expect(r.structuredContent).toBeUndefined();
    expect(text.length).toBeLessThan(25_000);
  });

  it("uses the given zone's date, not UTC, around midnight", () => {
    expect(todayInZone(new Date("2026-12-17T03:30:00Z"), "America/New_York").iso).toBe("2026-12-16");
    expect(todayInZone(new Date("2026-12-17T05:30:00Z"), "America/New_York").iso).toBe("2026-12-17");
    expect(todayInZone(new Date("2026-07-04T03:59:00Z"), "America/New_York").iso).toBe("2026-07-03"); // daylight time
    expect(todayInZone(new Date("2026-07-04T04:00:00Z"), "America/New_York").weekday).toBe("Saturday");
  });

  it("reads what is in the repository now: a new playbook shows up without any code change", async () => {
    gh.files.set("playbooks/log-it/SKILL.md", "---\nname: log-it\ndescription: Save a decision. Use when they state one.\n---\n# Playbook: Log It\n");
    expect((await call("harold_start_here")).content![0].text).toContain("log-it, meeting-prep, morning-brief.");
  });

  it("includes About Me in full, right after the opening and before AGENTS.md", async () => {
    gh.files.set("office/about-me.md", "# About Me\n\nI am an investor, not an engineer. UNIQUEABOUT\n");
    const t = (await call("harold_start_here")).content![0].text;
    const heading = "## About Me (office/about-me.md): who you work for and how to work with them";
    expect(t).toContain(heading);
    expect(t).toContain("I am an investor, not an engineer. UNIQUEABOUT");
    expect(t.indexOf(heading)).toBeGreaterThan(t.indexOf("# Harold: start here"));
    expect(t.indexOf(heading)).toBeLessThan(t.indexOf("## AGENTS.md"));
    expect(t.slice(0, t.indexOf(heading))).toMatch(/who the owner is and how to work with them/); // this About Me names no one
    expect((await h.client.listTools()).tools.find(x => x.name === "harold_start_here")!.description).toMatch(/how to work with them/);
  });

  it("leaves About Me out silently when the file is missing", async () => {
    gh.files.delete("office/about-me.md");
    const r = await call("harold_start_here");
    const t = r.content![0].text;
    expect(r.isError).toBeFalsy();
    expect(t).not.toContain("## About Me");
    expect(t).not.toMatch(/about-me/);
    expect(t).toContain("## AGENTS.md");
  });

  it("honours ref, and says what it could not find rather than failing", async () => {
    await call("harold_start_here", { ref: "feature-x" });
    expect(h.branches).toContain("feature-x");
    gh.files.delete("AGENTS.md");
    gh.files.delete("office/projects.md");
    gh.files.delete("roles/chief-of-staff.md");
    gh.files.delete("roles/project-manager.md");
    gh.files.delete("roles/README.md");
    const r = await call("harold_start_here");
    expect(r.isError).toBeFalsy();
    expect(r.content![0].text).toContain("- AGENTS.md not found");
    expect(r.content![0].text).toContain("- roles/ not found");
    expect(r.content![0].text).toContain("## Not found");
    expect(r.content![0].text).toContain("meeting-prep, morning-brief.");
  });

  it("stays under the size target however long the project map is, by trimming the map in tiers", async () => {
    const repo = new HaroldRepo("tok-owner", "owner-login/harold", "main", gh.fetch);
    const long = Array.from({ length: 140 }, (_, i) => mapEntry(`Project number ${i}`, {
      folder: `projects/Org/Project number ${i}`, type: "venture", aliases: Array.from({ length: 20 }, (_, k) => `alias ${i} ${k}`).join(", "), card: `projects/Org/Project number ${i}/Other.md`,
    })).join("\n");
    gh.files.set("office/projects.md", `# Map\n\n---\n\n${long}`);
    gh.files.set("AGENTS.md", `# Harold\n\n${"A sentence of the constitution. ".repeat(250)}\n`); // about 8,000 characters
    const pack = await buildStartPack(repo, new Date("2026-12-17T14:00:00Z"));
    expect(pack.characters).toBeLessThan(START_TARGET_CHARS);
    expect(pack.mapTier).toBeGreaterThan(0);
    expect(pack.text).toContain("**Project number 139**");
  });

  it("measures a realistic pack: the real-sized constitution and map fit with room to spare", async () => {
    const repo = new HaroldRepo("tok-owner", "owner-login/harold", "main", gh.fetch);
    gh.files.set("AGENTS.md", "# Harold\n\n" + "A sentence of the constitution that runs on. ".repeat(175)); // about 7.8k
    gh.files.set("office/projects.md", `# Map\n\n---\n\n${Array.from({ length: 58 }, (_, i) => mapEntry(`Project ${i}`, { folder: `projects/Org/Project ${i}`, type: "workstream", aliases: "one, two, three, four, five", keywords: "k ".repeat(60), routes: "r ".repeat(120), notes: "n ".repeat(200), card: `projects/Org/Project ${i}/Project ${i}.md` })).join("\n")}`);
    const pack = await buildStartPack(repo, new Date("2026-12-17T14:00:00Z"));
    expect(pack.mapTier).toBe(0);
    expect(pack.characters).toBeLessThan(START_TARGET_CHARS);
    console.log("synthetic pack characters:", pack.characters, pack.sections);
  });
});

describe("parsers", () => {
  it("parses the project map's headings and bullets, stopping at the divider", () => {
    const e = parseProjectMap("# Map\n\n- notakey: no\n\n---\n\n## A\n- type: venture\n- aliases: x, y\n\n## B\n- folder: f\n");
    expect(e.map(x => x.name)).toEqual(["A", "B"]);
    expect(e[0].fields).toEqual({ type: "venture", aliases: "x, y" });
    expect(projectMapSection(e, 2)).toBe("- **A** (venture)\n- **B**");
  });
  it("reads frontmatter descriptions in every quoting style", () => {
    expect(parseFrontmatterField('---\nname: a\ndescription: "Say \\"hi\\". Use now."\n---\n', "description")).toBe('Say "hi". Use now.');
    expect(parseFrontmatterField("---\ndescription: 'It''s fine'\n---\n", "description")).toBe("It's fine");
    expect(parseFrontmatterField("---\ndescription: plain words # comment\n---\n", "description")).toBe("plain words");
    expect(parseFrontmatterField("no frontmatter", "description")).toBe("");
  });
  it("describes a role by its first paragraph, cut at a sentence", () => {
    expect(describeRole("# Role: Worker\n\n## Who This Role Is\n\nA worker does one piece of work for a manager, following its brief, then reports and is archived. More.\n").summary).toMatch(/^A worker does one piece of work .* archived\.$/);
    expect(describeRole("# Role: X\n\nFirst paragraph here.\n").summary).toBe("First paragraph here.");
  });
});

describe("an empty Harold offers setup first", () => {
  const OPENING = "## First: Harold Is Not Set Up Yet";
  it("leads with the setup offer when there is no About Me, says how to run setup and that 'not now' is fine", async () => {
    gh.files.delete("office/about-me.md");
    const t = (await call("harold_start_here")).content![0].text;
    expect(t.startsWith(OPENING)).toBe(true);
    expect(t).toContain("no About Me page yet");
    expect(t).toContain("file_read `playbooks/setup/SKILL.md`");
    expect(t).toContain("\"Set up Harold\"");
    expect(t).toMatch(/not now/);
    expect(t).toMatch(/Offer again at the start of the next conversation, until setup is done/);
    expect(t.indexOf(OPENING)).toBeLessThan(t.indexOf("# Harold: start here"));
    expect(t.slice(0, t.indexOf("# Harold: start here")).length).toBeLessThan(700); // short
  });

  it("treats the starter's placeholder About Me as missing, and leaves the placeholder out", async () => {
    gh.files.set("office/about-me.md", "# About Me\n\n<!-- harold:placeholder -->\n_Setup writes this page._\n\n## Who I Am\n\n- \n");
    const t = (await call("harold_start_here")).content![0].text;
    expect(t.startsWith(OPENING)).toBe(true);
    expect(t).not.toContain("## About Me (office/about-me.md)");
  });

  it("offers setup when the only project is the starter's example", async () => {
    gh.files.set("office/about-me.md", "# About Me\n\nI teach chemistry in Ohio and like short plain answers.\n");
    gh.files.set("office/projects.md", "# Harold Project Map\n\n---\n\n## Example Project\n- folder: projects/Example Project\n- type: workstream\n");
    const t = (await call("harold_start_here")).content![0].text;
    expect(t.startsWith(OPENING)).toBe(true);
    expect(t).toContain("This Harold has no projects yet");
  });

  it("says nothing about setup once Harold has an About Me and a project", async () => {
    gh.files.set("office/about-me.md", "# About Me\n\nI teach chemistry in Ohio and like short plain answers.\n");
    const t = (await call("harold_start_here")).content![0].text;
    expect(t).not.toContain(OPENING);
    expect(t.startsWith("# Harold: start here")).toBe(true);
  });
});
