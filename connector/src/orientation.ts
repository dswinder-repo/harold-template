// The orientation pack behind harold_start_here: who Harold is for, how it works, which projects, roles and playbooks
// exist, and today's date. Everything is read live from the repository, so Harold stays the single source.

import { listMemos, memosBlock, MEMOS_DIR, resolveInbox } from "./memos.js";
import { GithubError, type HaroldRepo, type RepoFile } from "./github.js";
import { computeAlerts, peopleCards, taskCards, type Files } from "./cards.js";
import { alertCounts } from "./status.js";
import { personalize, rememberSettings, withAboutMe, zoneOf } from "./owner.js";
import { parseSettings, type Settings } from "./cards.js";
import { deploymentMode } from "./appstore.js";

/** Clients truncate long tool results (Claude Code warns above 10,000 tokens, about 40,000 characters); stay well under it. */
export const START_TARGET_CHARS = 30_000;

/** The zone a date helper uses when it is given none; callers pass the owner's zone (owner.ts zoneOf). */
const TZ = "UTC";

/** Today's date in `tz` (HAROLD_TZ, else UTC; see owner.ts zoneOf). */
export function todayInZone(now: Date, tz: string = TZ): { iso: string; weekday: string; long: string } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "long" })
    .formatToParts(now).map(p => [p.type, p.value]));
  const long = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(now);
  return { iso: `${parts.year}-${parts.month}-${parts.day}`, weekday: String(parts.weekday), long };
}

/** "Thursday, December 17, 2026, 9:42 AM EST": the local date and time in the owner's time zone, with the zone's own abbreviation. */
export function nowInZone(now: Date, tz: string = TZ): string {
  const d = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(now);
  const t = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" }).format(now);
  return `${d}, ${t}`;
}

/** The instant the zone's calendar day began for the day `now` falls in (handles daylight-saving changes). */
export function startOfDayInZone(now: Date, tz: string = TZ): Date {
  const offset = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(d).map(x => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, p.hour === "24" ? 0 : +p.hour, +p.minute, +p.second) - d.getTime(); };
  const [y, m, d] = todayInZone(now, tz).iso.split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d);
  let g = wall - offset(new Date(wall));
  g = wall - offset(new Date(g));
  return new Date(g);
}

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

async function readText(repo: HaroldRepo, path: string): Promise<string | null> {
  try {
    const f = await repo.get(path);
    return f && f.kind === "file" ? f.text : null;
  } catch (e) {
    if (e instanceof GithubError && e.status === 404) return null;
    throw e;
  }
}

// ───────────── project map ─────────────

export interface MapEntry { name: string; fields: Record<string, string> }

/** office/projects.md: one `## ` heading per project, `- key: value` bullets directly under it. */
export function parseProjectMap(text: string): MapEntry[] {
  const out: MapEntry[] = [];
  let cur: MapEntry | null = null;
  for (const line of text.split("\n")) {
    const h = line.match(/^## (.+?)\s*$/);
    if (h) { cur = { name: h[1], fields: {} }; out.push(cur); continue; }
    const f = cur && line.match(/^- ([a-z_]+):[ \t]*(.*)$/);
    if (cur && f) cur.fields[f[1]] = f[2].trim();
    else if (cur && line.startsWith("---")) cur = null;
  }
  return out;
}

/** The map, trimmed. tier 0 keeps type, folder, status and aliases; 1 shortens aliases; 2 is names and types only. */
export function projectMapSection(entries: MapEntry[], tier: 0 | 1 | 2): string {
  const rows = entries.map(e => {
    const f = e.fields;
    const type = f.type ? ` (${f.type}${f.status ? `, ${f.status}` : ""})` : f.status ? ` (${f.status})` : "";
    if (tier === 2) return `- **${e.name}**${type}`;
    const bits: string[] = [];
    if (f.folder) bits.push(f.folder);
    if (f.card && f.folder && f.card !== `${f.folder}/${f.folder.split("/").pop()}.md`) bits.push(`page: ${f.card}`);
    if (f.aliases) {
      const list = f.aliases.split(",").map(a => a.trim()).filter(Boolean);
      bits.push(`aka ${tier === 0 ? clip(list.join(", "), 80) : list.slice(0, 3).join(", ")}`);
    }
    return `- **${e.name}**${type}${bits.length ? ` — ${bits.join("; ")}` : ""}`;
  });
  return rows.join("\n");
}

// ───────────── roles and playbooks ─────────────

export function parseFrontmatterField(text: string, key: string): string {
  const fm = text.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return "";
  const m = fm[1].match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"));
  if (!m) return "";
  let v = m[1].trim();
  const q = v.match(/^(["'])([\s\S]*)\1(?:\s+#.*)?$/);
  if (q) v = q[1] === '"' ? q[2].replace(/\\(.)/g, "$1") : q[2].replace(/''/g, "'");
  else v = v.replace(/\s+#.*$/, "");
  return v.trim();
}

/** A role has no frontmatter: its title is `# Role: <Name>` and `## Who This Role Is` opens with what it is. */
export function describeRole(text: string): { title: string; summary: string } {
  const t = text.match(/^# (?:Role: )?(.+?)\s*$/m);
  const who = text.match(/^## Who This Role Is[ \t]*\n+([\s\S]*?)(?=\n\s*\n|\n## |$)/m);
  const first = who ? who[1] : (text.split(/\n\s*\n/).find(p => p.trim() && !p.trim().startsWith("#")) || "");
  const sentence = first.replace(/\s+/g, " ").trim();
  const cut = sentence.match(/^(.{60,}?[.!?])(\s|$)/);
  return { title: t ? t[1] : "", summary: clip(cut && cut[1].length <= 320 ? cut[1] : sentence, 320) };
}

export interface Listed { name: string; path: string; text: string }

async function listRoles(repo: HaroldRepo): Promise<{ rows: string[]; problems: string[] }> {
  const dir = await repo.get("roles").catch(() => null);
  if (!dir || dir.kind !== "dir") return { rows: [], problems: ["roles/ not found"] };
  const files = dir.entries.filter(e => e.type === "file" && e.name.endsWith(".md") && e.name.toLowerCase() !== "readme.md");
  const texts = await Promise.all(files.map(async e => ({ e, text: await readText(repo, e.path) })));
  return {
    rows: texts.filter(x => x.text !== null).map(({ e, text }) => {
      const d = describeRole(text!);
      return `- **${e.name.replace(/\.md$/, "")}** (\`${e.path}\`) — ${d.summary}`;
    }),
    problems: [],
  };
}

export interface Playbook { name: string; path: string; description: string }

/** Every playbook in playbooks/<folder>/SKILL.md, by name, with the description from its frontmatter. Read live. */
export async function readPlaybooks(repo: HaroldRepo): Promise<{ playbooks: Playbook[]; problems: string[] }> {
  const dir = await repo.get("playbooks").catch(() => null);
  if (!dir || dir.kind !== "dir") return { playbooks: [], problems: ["playbooks/ not found"] };
  const folders = dir.entries.filter(e => e.type === "dir").sort((a, b) => a.name.localeCompare(b.name));
  const texts = await Promise.all(folders.map(async e => ({ e, text: await readText(repo, `${e.path}/SKILL.md`) })));
  return {
    playbooks: texts.filter(x => x.text !== null).map(({ e, text }) => ({
      name: parseFrontmatterField(text!, "name") || e.name, path: `${e.path}/SKILL.md`, description: parseFrontmatterField(text!, "description"),
    })),
    problems: [],
  };
}

// ───────────── the pack ─────────────

export interface StartPack {
  text: string;
  characters: number;
  date: string;
  sections: Record<string, number>;
  problems: string[];
  mapTier: 0 | 1 | 2;
  /** True when Harold has no About Me or no projects yet: the pack then opens by offering setup. */
  needsSetup: boolean;
}

const PREFACE = (now: string, zone: { tz: string; fallback: boolean }, settings: Settings) => personalize(`# Harold: start here

You are connected to **Harold**, the owner's second brain and the office their agents work in. This pack holds who the owner is and how to work with them (About Me), the constitution (AGENTS.md: follow it), the active projects, and the roles and playbooks. Check Harold before answering anything about their work, people, projects or commitments, and file every decision, promise and outcome before you finish.

**Now: ${now} (${zone.tz}).** This is the current local date and time; use it, never a date inferred from files or memory.${zone.fallback ? " The time zone is not set (HAROLD_TZ in office/settings), so this is UTC: ask the person's time zone and set it there." : ""}

**Where things are:** a project's page is \`<folder>/<last folder name>.md\` unless the map gives a \`page:\`. Roles are in \`roles/<name>.md\` and playbooks in \`playbooks/<name>/SKILL.md\`; when a request matches one, file_read it and follow it exactly. Record formats are in \`formats/\`.
`, settings);

/** Overdue tasks, follow-ups past due and the waiting-on-the-owner count, from the task and people cards as they are right now. */
export async function alertSummary(repo: HaroldRepo, todayIso: string, settings: Settings = {}): Promise<{ block: string; counts: ReturnType<typeof alertCounts> }> {
  const files: Files = new Map();
  await Promise.all(["tasks", "people"].map(async d => { for (const f of (await repo.folderTexts(d)) ?? []) if (f.text !== null) files.set(`${d}/${f.name}`, f.text); }));
  const alerts = computeAlerts(taskCards(files), peopleCards(files), todayIso);
  const c = alertCounts(alerts);
  const overdue = alerts.filter(a => a.kind === "task" && a.state === "overdue").slice(0, 3).map(a => (a.kind === "task" ? `${a.ref} ${clip(a.title, 70)} (${a.days}d)` : ""));
  const lines = [
    personalize(`Overdue tasks: **${c.overdue_tasks}** · due today: ${c.due_today} · follow-ups past due: **${c.follow_ups_past_due}** · waiting on the owner (open desk questions): **${c.waiting_on_owner}**${c.old_blockers ? ` · blockers open over 7 days: ${c.old_blockers}` : ""}`, settings),
    ...(overdue.length ? [`Most overdue: ${overdue.join("; ")}`] : []),
    "Worked out from the cards just now. The full list, with the card behind each item, is harold_status (sections: alerts).",
  ];
  return { block: `## Alerts\n\n${lines.join("\n")}\n`, counts: c };
}

// ───────────── an empty Harold ─────────────

/** Written by the starter into a page that is still a template; setup replaces the page and the marker with it. */
export const PLACEHOLDER_MARKER = "<!-- harold:placeholder -->";

/** About Me is missing, still carries the starter's placeholder marker, or holds next to nothing beyond headings and notes. */
export function aboutMeIsEmpty(text: string | null): boolean {
  if (!text || !text.trim()) return true;
  if (text.includes(PLACEHOLDER_MARKER)) return true;
  const body = text
    .replace(/^---\n[\s\S]*?\n---\n?/, "")          // frontmatter
    .replace(/<!--[\s\S]*?-->/g, "")                   // comments
    .split("\n")
    .filter(l => !/^\s*#/.test(l) && !/^\s*_[^_].*_\s*$/.test(l) && !/^\s*\*[^*].*\*\s*$/.test(l)) // headings, italic notes
    .map(l => l.replace(/^\s*[-*]\s*(\*\*[^*]*\*\*:?)?\s*/, "").trim())   // bare bullets and their labels
    .join(" ").replace(/\s+/g, " ").trim();
  return body.length < 20;
}

/** The projects that count: not archived, and not the starter's example. */
export function realProjects(entries: MapEntry[]): MapEntry[] {
  return entries.filter(e => !/archived/i.test(e.fields.status || "") && e.name !== "Example Project" && e.fields.folder !== "projects/Example Project");
}

export function setupBlock(noAboutMe: boolean, noProjects: boolean): string {
  const missing = noAboutMe && noProjects ? "no About Me page and no projects" : noAboutMe ? "no About Me page" : "no projects";
  return `## First: Harold Is Not Set Up Yet

This Harold has ${missing} yet. Before anything else, offer to set it up, in one short line (for example: "Harold isn't set up yet. Shall we do that now? It takes about 15 minutes."). On yes, or when the person says "Set up Harold", file_read \`playbooks/setup/SKILL.md\` and follow it exactly. If they say "not now" or have something urgent, help with that first and don't press. Offer again at the start of the next conversation, until setup is done.
`;
}

export async function buildStartPack(repo: HaroldRepo, now: Date = new Date(), opts: { inbox?: string } = {}): Promise<StartPack> {
  const [settingsText, aboutMe] = await Promise.all([readText(repo, "office/settings").catch(() => null), readText(repo, "office/about-me.md")]);
  const settings = rememberSettings(withAboutMe(parseSettings(settingsText), aboutMe));
  const zone = zoneOf(settings);
  const day = todayInZone(now, zone.tz);
  const [agents, projectsMd, roles, playbooks, alerts, memos] = await Promise.all([
    readText(repo, "AGENTS.md"), readText(repo, "office/projects.md"), listRoles(repo), readPlaybooks(repo),
    alertSummary(repo, day.iso, settings).catch((e: unknown) => ({ block: "", counts: null, error: e instanceof Error ? e.message : String(e) })),
    listMemos(repo).catch((e: unknown) => (e instanceof Error ? e.message : String(e))),
  ]);
  const problems = [...roles.problems, ...playbooks.problems];
  if (agents === null) problems.push("AGENTS.md not found");
  if (projectsMd === null) problems.push("office/projects.md not found");
  if ("error" in alerts) problems.push(`alert summary could not be read (${alerts.error}); call harold_status`);
  if (typeof memos === "string") problems.push(`memos could not be read (${memos}); file_list ${MEMOS_DIR}/<inbox>`);
  // Archived projects stay in office/projects.md for search and routing, but are left out of the pack: start-up carries live work only.
  const isArchived = (e: MapEntry) => /archived/i.test(e.fields.status || "") || /(^|\/)archive\//.test(e.fields.folder || "");
  const entries = projectsMd ? parseProjectMap(projectsMd).filter(e => !isArchived(e)) : [];

  const asked = opts.inbox?.trim();
  const inbox = asked ? { asked, resolved: resolveInbox(asked, projectsMd ? parseProjectMap(projectsMd) : []) } : undefined;
  const memosText = typeof memos === "string" ? "" : memosBlock(inbox ? memos.filter(m => m.inbox === inbox.resolved) : memos, inbox);
  const noAboutMe = aboutMeIsEmpty(aboutMe), noProjects = realProjects(entries).length === 0;
  const setupFirst = noAboutMe || noProjects ? setupBlock(noAboutMe, noProjects) : "";
  const head = PREFACE(nowInZone(now, zone.tz), zone, settings);
  const aboutBlock = aboutMe && aboutMe.trim() && !noAboutMe ? `## About Me (office/about-me.md): who you work for and how to work with them\n\n${aboutMe.trim()}\n` : "";
  const agentsBlock = `## AGENTS.md (the constitution)\n\n${(agents ?? "(AGENTS.md could not be read)").trim()}\n`;
  const rolesBlock = `## Roles (file_read the one that fits)\n\n${roles.rows.join("\n") || "(none found)"}\n`;
  // One line of names: what each playbook is for, and when to use it, is in the connector's server instructions (src/instructions.ts),
  // which the client keeps in context on every turn and through compaction. Listing them here too would only repeat it.
  const playbooksBlock = `## Playbooks\n\n${playbooks.playbooks.map(p => p.name).join(", ") || "(none found)"}. When and why to use each is in the Harold connector's instructions; when one fits the request, file_read \`playbooks/<name>/SKILL.md\` and follow it exactly.\n`;
  const mapBlock = (tier: 0 | 1 | 2) => `## Project map (office/projects.md, trimmed: ${entries.length} active projects; read the file for archived ones, routes, keywords and people)\n\n${projectMapSection(entries, tier) || "(none found)"}\n`;

  let tier: 0 | 1 | 2 = 0;
  const assemble = () => [setupFirst, head, aboutBlock, alerts.block, memosText, agentsBlock, mapBlock(tier), rolesBlock, playbooksBlock, problems.length ? `## Not found\n\n${problems.map(p => `- ${p}`).join("\n")}\n` : ""].filter(Boolean).join("\n");
  let text = assemble();
  while (text.length > START_TARGET_CHARS && tier < 2) { tier = (tier + 1) as 1 | 2; text = assemble(); }

  return {
    text, characters: text.length, date: day.iso, problems, mapTier: tier, needsSetup: !!setupFirst,
    sections: { setup: setupFirst.length, preface: head.length, aboutMe: aboutBlock.length, alerts: alerts.block.length, memos: memosText.length, agents: agentsBlock.length, projects: mapBlock(tier).length, roles: rolesBlock.length, playbooks: playbooksBlock.length },
  };
}

export type { RepoFile };
