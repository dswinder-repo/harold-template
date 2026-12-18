// harold_check: the session-level filing checks, on demand. A write-time check
// sees one file; these need the whole day or the whole repository: does today's daily note exist, were the contacts
// touched filed, did every action item become a task, does every task and new note name a project, and so on.
// Read-only. It looks at what changed since a time or commit (default: the start of today in the owner's time zone) and at the repository
// as it stands.

import {
  actionItemsWithoutTask, addDays, archivedTaskCards, blockedByConsistency, cardReflectsDay, contactsTouched, duplicateTaskIds, findCard, fm, loadProjects,
  normName, openTasks, projectNames, projectPagePath, taskCards, validDue, type Files, type Project,
} from "./cards.js";
import { DEFAULT_BUDGETS, pageMeasure, pageSizeFindings, parseRules, recordType, runFilingChecks, stampFindings, statusLabels, waitingFindings, type Finding, type RecordType, type TaskLookup } from "./filing.js";
import type { DirEntry, HaroldRepo, RepoFile } from "./github.js";
import { settingsOf } from "./status.js";
import { mapStatusFindings } from "./consistency.js";
import { isMemoPath, memoFindings, memosIn, staleMemoMessages } from "./memos.js";
import { staleParts } from "./files.js";
import type { Snapshot } from "./snapshot.js";
import { startOfDayInZone, todayInZone } from "./orientation.js";
import { personalize, waitingOnNames, zoneOf } from "./owner.js";

export interface CheckFinding { check: string; severity: "problem" | "warning"; message: string; path?: string }
const ISO = /(\d{4}-\d{2}-\d{2})/;
const KNOWLEDGE = /^(people|companies|tasks|projects|meetings|research|office|roles|playbooks|formats|archive)\//;
const shared = (s: Record<string, string>) => new Set((s.HAROLD_SHARED_HOMES || "research,meetings,archive,people,companies,daily,tasks").split(",").map(x => x.trim()).filter(Boolean));

function playbookRuns(text: string): { name: string; lines: string[] }[] {
  const out: { name: string; lines: string[] }[] = []; let cur: { name: string; lines: string[] } | null = null;
  for (const line of text.split("\n")) {
    const h = line.match(/^##\s+(.*)$/);
    if (h) { const m = h[1].match(/^(?:Playbook|Skill) run:\s*(.+?)\s*$/i); cur = m ? { name: m[1].toLowerCase(), lines: [] } : null; if (cur) out.push(cur); continue; }
    cur?.lines.push(line);
  }
  return out;
}
const unreasoned = (lines: string[]) => lines.filter(l => /^\s*[-*]\s+\[ \]/.test(l) && !/skipped|not applicable|n\/a/i.test(l)).map(l => l.trim());

function lookupFrom(files: Files): TaskLookup {
  return async refs => {
    const want = new Set(refs), found = new Map<string, { status: string } | "archived">();
    for (const t of taskCards(files)) if (want.has(t.ref)) found.set(t.ref, { status: t.status });
    for (const t of archivedTaskCards(files)) if (want.has(t.ref) && !found.has(t.ref)) found.set(t.ref, "archived");
    return found;
  };
}

export async function runCheck(repoAtHead: HaroldRepo, snap: Snapshot, o: { scope?: string; since?: string; now: Date }) {
  const files = snap.files, s = settingsOf(files), zone = zoneOf(s), today = todayInZone(o.now, zone.tz).iso;
  const rules = parseRules(files.get("tools/jobs/housekeeping.json") ?? null);
  const sev = (check: string): "problem" | "warning" => (rules.closeChecks[check] === "block" ? "problem" : "warning");
  const out: CheckFinding[] = [];
  const add = (check: string, severity: "problem" | "warning", message: string, path?: string) => out.push({ check, severity, message, ...(path ? { path } : {}) });
  const projects = loadProjects(files);

  // ── page budgets (scope: project-pages) ──
  if (o.scope === "project-pages") {
    const labels = statusLabels(files.get("formats/project.md") ?? "");
    const pages = projects.filter(p => !["archived", "autonomous"].includes((p.status || "").trim().toLowerCase().split(/\W/)[0])).map(p => ({ p, page: projectPagePath(files, p) })).filter((x): x is { p: Project; page: string } => !!x.page);
    const rows = pages.map(({ p, page }) => {
      const text = files.get(page) as string, m = pageMeasure(text);
      for (const f of pageSizeFindings(text, rules.budgets || DEFAULT_BUDGETS, labels)) add(f.check, sev(f.check), `${p.name}: ${f.message}`, page);
      return { project: p.name, page, chars: m.chars, lines: m.lines, status_chars: m.statusChars, status_bullets: m.statusBullets, details_chars: m.detailsChars };
    }).sort((a, b) => b.chars - a.chars);
    return finish({ scope: "project-pages", today, budgets: rules.budgets, pages_measured: rows.length, largest: rows.slice(0, 40) }, out);
  }

  if (o.scope === "all") { const r = await checkAll(files, today); return finish(r.head, r.findings); }

  // ── what changed ──
  let sinceIso = startOfDayInZone(o.now, zone.tz).toISOString();
  if (o.since) {
    if (/^[0-9a-f]{7,40}$/i.test(o.since)) { const c = await repoAtHead.commitDate(o.since); sinceIso = c; }
    else if (!isNaN(Date.parse(o.since))) sinceIso = new Date(Date.parse(o.since)).toISOString();
    else throw new Error(`since must be a commit sha or a date-time, got "${o.since}"`);
  }
  const commits = await repoAtHead.changesSince(sinceIso, 60);
  const state = new Map<string, "added" | "modified" | "removed">();
  for (const c of [...commits].reverse()) for (const f of c.files) {
    const prev = state.get(f.path);
    state.set(f.path, f.status === "removed" ? "removed" : f.status === "added" ? (prev === "removed" ? "modified" : "added") : prev === "added" ? "added" : "modified");
  }
  const changed = [...state].filter(([p, st]) => st !== "removed" && files.has(p)).map(([p, st]) => ({ path: p, st }));
  const changedPaths = new Set(changed.map(c => c.path));

  // 1. knowledge changed → today's daily note must exist and be written or updated in the window
  const knowledge = changed.filter(c => KNOWLEDGE.test(c.path) && !c.path.startsWith("office/logs/") || c.path === "AGENTS.md");
  const todays = [...files.keys()].filter(p => p.startsWith(`daily/${today}`) && p.endsWith(".md"));
  const freshNote = todays.some(p => changedPaths.has(p));
  if (knowledge.length && !freshNote) {
    const list = knowledge.slice(0, 8).map(c => c.path).join(", ") + (knowledge.length > 8 ? ` (+${knowledge.length - 8})` : "");
    add("daily_note", "problem", `${knowledge.length} knowledge file(s) changed since ${sinceIso.slice(0, 16)}Z but ${todays.length ? "no daily note for " + today + " was updated" : "there is no daily note for " + today}. ${todays.length ? "Update" : "Write"} daily/${today} <Session Name>.md (formats/daily.md: What Was Done, Contacts Touched, Files Changed, Next). Changed: ${list}`);
  }

  // 2. contacts touched are filed
  for (const name of contactsTouched(todays.map(p => files.get(p) as string))) {
    const c = findCard(files, name);
    if ("error" in c) { add("contact_card", "problem", `contact touched but no card: ${name} — ${c.error}`); continue; }
    if (!cardReflectsDay(files.get(c.path) as string, today)) add("contact_filed", "problem", `contact touched but not filed: ${c.name} — set last_contact: ${today} and add a Timeline line dated ${today} in ${c.path} (log_contact does both)`, c.path);
  }

  // 3. action items in changed meeting notes carry a task reference
  const untasked: string[] = [];
  for (const c of changed.filter(c => c.path.startsWith("meetings/") && c.path.endsWith(".md") && !/README\.md$/.test(c.path))) {
    for (const it of actionItemsWithoutTask(files.get(c.path) as string)) untasked.push(`${c.path}:${it.line}: ${it.text.length > 120 ? `${it.text.slice(0, 117)}...` : it.text}`);
  }
  if (untasked.length) add("action_items", "problem", `action items without a task: every commitment in a meeting note becomes a task. Create each with task_create and write its ref on the item (e.g. "- Send the revised deck (H-12)"), or say why not: "(no task: <reason>)". Items: ${untasked.slice(0, 12).join(" | ")}${untasked.length > 12 ? ` (+${untasked.length - 12} more)` : ""}`);

  // 4. every open task has a project in the map (or global)
  const live = taskCards(files), open = openTasks(live);
  const names = new Set(projects.flatMap(p => [p.name, ...p.aliasList]).map(x => x.toLowerCase()));
  const untied = open.filter(t => !t.project.trim()).map(t => t.ref);
  if (untied.length) add("task_project", "problem", `Tasks with no project (set one in the card; "global" when it belongs to none): ${untied.join(", ")}`);
  const stray = projects.length ? open.filter(t => t.project && t.project.toLowerCase() !== "global" && !names.has(t.project.toLowerCase())) : [];
  if (stray.length) add("task_project", "problem", `Task cards whose project is not in the project map (fix the card's project, or run project-intake): ${stray.slice(0, 8).map(t => `${t.ref} (${t.project})`).join(", ")}${stray.length > 8 ? ` (+${stray.length - 8})` : ""}`);

  // 5. new notes name a project; a new top-level folder is a project's folder
  const resolves = (v: string) => { const q = v.trim().replace(/^\[\[|\]\]$/g, "").toLowerCase(); return !!q && (q === "global" || projects.some(p => projectNames(p).includes(q))); };
  const orphans = changed.filter(c => c.st === "added" && /^(research|meetings)\/[^/]+\.md$/.test(c.path) && !/README\.md$/.test(c.path)).filter(c => {
    const f = fm(files.get(c.path) as string); const v = f.project || f.projects || "";
    return !(v && v.split(",").every(x => resolves(x.replace(/[[\]]/g, ""))));
  });
  if (orphans.length) add("note_project", "problem", `new note(s) not tied to a project: ${orphans.map(c => c.path).join(", ")}. Add \`project: <name or folder from office/projects.md>\` (or \`project: global\`) to the frontmatter. If the project is not in the map, run project-intake first.`);
  const homes = shared(s);
  const tops = [...new Set(changed.filter(c => c.st === "added").map(c => c.path.split("/")[0]).filter(t => changed.some(c => c.path.startsWith(`${t}/`) && c.st === "added")))]
    .filter(t => !homes.has(t) && !["office", "roles", "playbooks", "formats", "daily", "projects", "tools", "bin"].includes(t) && !projects.some(p => (p.folder || "").split("/")[0] === t));
  if (tops.length) add("new_folder", "problem", `new top-level folder(s) with no project in the project map: ${tops.join(", ")}. Run project-intake or move the files under an existing project's folder.`);

  // 6. waiting-on-the-owner items name open tasks; records follow their formats
  const lookup = lookupFrom(files);
  for (const c of changed.filter(c => recordType(c.path) === "project")) {
    const text = files.get(c.path) as string;
    if ((fm(text).status || "").toLowerCase() === "archived") continue;
    for (const f of await waitingFindings(text, lookup, waitingOnNames(s))) add(f.check, sev(f.check) === "problem" || rules.closeChecks[f.check] === undefined ? "problem" : "warning", `${c.path}: ${f.message}`, c.path);
  }
  let formatRuns = 0;
  for (const c of changed.filter(c => recordType(c.path)).slice(0, 40)) {
    formatRuns++;
    const r = await runFilingChecks(repoAtHead, { path: c.path, text: files.get(c.path) as string }, { lookup });
    for (const f of r.blocks) add(f.check, "problem", `${c.path}: ${f.message}`, c.path);
    for (const f of r.warnings) add(f.check, "warning", `${c.path}: ${f.message}`, c.path);
  }

  // 7. consistency of the whole task set
  for (const [ref, cards] of Object.entries(duplicateTaskIds(live, archivedTaskCards(files)))) add("task_duplicate", "problem", `duplicate task id ${ref}: ${cards.map(t => t.file).join(" and ")} (renumber one of them in its frontmatter, and any blocked_by naming it)`);
  for (const m of blockedByConsistency(live)) add("blocked_by", "warning", m);

  // 8. a live manager's project page is current
  const stale = stalePages(files, projects);
  if (stale.length) add("page_behind", "warning", `Project page(s) behind their manager's newest daily note by more than a day; update Current Status and last_updated: ${stale.join("; ")}`);

  // 9. follow-through on new meeting notes and new contact cards
  for (const m of followThrough(files, changed, today)) add("follow_through", "warning", m);

  // 10. the project map: an entry whose notes call it archived or deleted has a status line
  if (changedPaths.has("office/projects.md")) for (const f of mapStatusFindings(files.get("office/projects.md") as string)) add(f.check, "warning", f.message, "office/projects.md");

  // 11. memos waiting in an inbox for more than two days
  for (const m of staleMemoMessages(memosIn(files), o.now)) add("memo_age", "warning", m.message, m.path);

  // 12. uploads that never finished: .part files in office/uploads/ older than a day
  for (const m of await staleParts(repoAtHead, o.now)) add("upload_parts", "warning", m.message, m.path);

  return finish({ scope: o.scope ?? "day", today, since: sinceIso, commits_in_window: commits.length, changed_files: changed.length, format_checked: formatRuns, daily_notes_today: todays }, out);
}

// ───────────── scope "all": every record, not only what changed ─────────────

/** A read-only HaroldRepo over a snapshot's files, so the write-time filing checks can run on every record without GitHub calls. */
export function filesRepo(files: Files): HaroldRepo {
  const children = (dir: string) => {
    const pre = dir ? `${dir.replace(/\/+$/, "")}/` : "", out = new Map<string, DirEntry>();
    for (const [p, t] of files) {
      if (!p.startsWith(pre)) continue;
      const rest = p.slice(pre.length), i = rest.indexOf("/");
      const name = i < 0 ? rest : rest.slice(0, i);
      if (!out.has(name)) out.set(name, { name, path: pre + name, type: i < 0 ? "file" : "dir", size: i < 0 ? t.length : 0 });
    }
    return [...out.values()];
  };
  const repo = {
    async get(path: string): Promise<RepoFile | null> {
      const t = files.get(path);
      if (t !== undefined) return { kind: "file", path, sha: "", size: t.length, text: t };
      const entries = children(path);
      return entries.length ? { kind: "dir", path, entries } : null;
    },
    async folderTexts(dir: string) {
      const entries = children(dir).filter(e => e.type === "file");
      return entries.length ? entries.map(e => ({ name: e.name, sha: "", text: files.get(e.path) ?? null })) : null;
    },
  };
  return repo as unknown as HaroldRepo;
}

/** The project map's own consistency: one entry per project and per folder, a page that exists, no "ALIASES: TODO" left. */
export function mapFindings(files: Files, projects: Project[]): CheckFinding[] {
  const out: CheckFinding[] = [], MAP = "office/projects.md";
  const seenName = new Map<string, string>(), seenFolder = new Map<string, string>();
  for (const p of projects) {
    const n = p.name.trim().toLowerCase(), f = (p.folder || "").trim().replace(/\/+$/, "");
    if (seenName.has(n)) out.push({ check: "map_duplicate", severity: "problem", message: `${MAP}: "${p.name}" has two entries: merge them into one`, path: MAP });
    seenName.set(n, p.name);
    if (!f) { out.push({ check: "map_entry", severity: "problem", message: `${MAP}: "${p.name}" has no folder`, path: MAP }); continue; }
    if (seenFolder.has(f)) out.push({ check: "map_duplicate", severity: "problem", message: `${MAP}: "${p.name}" and "${seenFolder.get(f)}" both point at ${f}: one folder, one entry`, path: MAP });
    seenFolder.set(f, p.name);
    if (!p.type) out.push({ check: "map_entry", severity: "problem", message: `${MAP}: "${p.name}" has no type`, path: MAP });
    if (p.aliasesTodo) out.push({ check: "map_aliases", severity: "problem", message: personalize(`${MAP}: "${p.name}" still carries "ALIASES: TODO": fill in what the owner calls it, or drop the tag`, settingsOf(files)), path: MAP });
    const archived = (p.status || "").trim().toLowerCase().startsWith("archived");
    if (![...files.keys()].some(k => k.startsWith(`${f}/`))) { if (!archived) out.push({ check: "map_entry", severity: "problem", message: `${MAP}: "${p.name}" points at ${f}, which does not exist`, path: MAP }); }
    else if (!projectPagePath(files, p) && !archived) out.push({ check: "map_entry", severity: "problem", message: `${MAP}: "${p.name}" has no page (${p.card || `${f}/${f.split("/").pop()}.md`} is missing)`, path: MAP });
  }
  return out;
}

/** Every record checked against its format, as harold_check's day scope checks the ones that changed: people, companies,
 *  tasks, meetings, research, daily notes, roles, playbooks, every project page (by folder name and by the map), and the map. */
export async function checkAll(files: Files, today: string) {
  const out: CheckFinding[] = [];
  const add = (check: string, severity: "problem" | "warning", message: string, path?: string) => out.push({ check, severity, message, ...(path ? { path } : {}) });
  const projects = loadProjects(files), repo = filesRepo(files), lookup = lookupFrom(files);
  const targets = new Map<string, RecordType>();
  for (const p of [...files.keys()].sort()) { const t = recordType(p); if (t) targets.set(p, t); }
  for (const p of projects) { const page = projectPagePath(files, p); if (page) targets.set(page, "project"); }
  const counts: Record<string, number> = {};
  for (const [path, type] of targets) {
    counts[type] = (counts[type] ?? 0) + 1;
    const text = files.get(path) as string;
    const r = await runFilingChecks(repo, { path, text, type }, { lookup });
    for (const f of r.blocks) add(f.check, "problem", `${path}: ${f.message}`, path);
    for (const f of r.warnings) add(f.check, "warning", `${path}: ${f.message}`, path);
    if (type === "project") for (const f of stampFindings(text)) add(f.check, "problem", `${path}: ${f.message}`, path);
  }
  out.push(...mapFindings(files, projects));
  if (files.has("office/projects.md")) for (const f of mapStatusFindings(files.get("office/projects.md") as string)) add(f.check, "warning", f.message, "office/projects.md");
  for (const [path, text] of files) if (isMemoPath(path)) for (const f of memoFindings(path, text)) add(f.check, f.check.startsWith("format_") ? "problem" : "warning", `${path}: ${f.message}`, path);

  const live = taskCards(files), open = openTasks(live);
  const names = new Set(projects.flatMap(p => [p.name, ...p.aliasList]).map(x => x.toLowerCase()));
  for (const t of open) {
    if (!t.project.trim()) add("task_project", "problem", `${t.file}: ${t.ref} names no project (set one; "global" when it belongs to none)`, t.file);
    else if (projects.length && t.project.toLowerCase() !== "global" && !names.has(t.project.toLowerCase())) add("task_project", "problem", `${t.file}: ${t.ref}'s project "${t.project}" is not in the project map`, t.file);
  }
  for (const [ref, cards] of Object.entries(duplicateTaskIds(live, archivedTaskCards(files)))) add("task_duplicate", "problem", `duplicate task id ${ref}: ${cards.map(t => t.file).join(" and ")}`);
  for (const m of blockedByConsistency(live)) add("blocked_by", "warning", m);

  const resolves = (v: string) => { const q = v.trim().replace(/^\[\[|\]\]$/g, "").toLowerCase(); return !!q && (q === "global" || projects.some(p => projectNames(p).includes(q))); };
  for (const [path, text] of files) {
    if (!/^(research|meetings)\/[^/]+\.md$/.test(path) || /README\.md$/.test(path)) continue;
    const f = fm(text), v = f.project || f.projects || "";
    if (!(v && v.split(",").every(x => resolves(x.replace(/[[\]]/g, ""))))) add("note_project", "problem", `${path}: names no project in the map (project: "${v}")`, path);
    if (path.startsWith("meetings/")) for (const it of actionItemsWithoutTask(text)) add("action_items", "problem", `${path}:${it.line}: action item without a task: ${it.text.slice(0, 120)}`, path);
  }
  return { head: { scope: "all", today, records_checked: targets.size, by_type: counts, by_check: tally(out) }, findings: out };
}
const tally = (out: CheckFinding[]) => out.reduce<Record<string, number>>((m, f) => { const k = `${f.severity}:${f.check}`; m[k] = (m[k] ?? 0) + 1; return m; }, {});

function finish(head: Record<string, unknown>, out: CheckFinding[]) {
  const problems = out.filter(f => f.severity === "problem"), warnings = out.filter(f => f.severity === "warning");
  const list = [...problems.map(f => `PROBLEM [${f.check}] ${f.message}`), ...warnings.map(f => `warning [${f.check}] ${f.message}`)];
  return {
    ...head, ok: problems.length === 0, problems, warnings,
    summary: problems.length || warnings.length ? list.map((l, i) => `${i + 1}. ${l}`).join("\n") : "Nothing unfiled: every check passed.",
  };
}

function stalePages(files: Files, projects: Project[]): string[] {
  const live = projects.map(p => ({ p, page: projectPagePath(files, p) })).filter(x => x.page && String(fm(files.get(x.page as string) ?? "").manager || "").trim());
  if (!live.length) return [];
  const newest = new Map<string, string>();
  for (const [path, text] of files) {
    if (!/^daily\/[^/]+\.md$/.test(path)) continue;
    const f = fm(text), date = /^\d{4}-\d{2}-\d{2}$/.test(f.date || "") ? f.date : (path.slice(6).match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
    if (!date) continue;
    const named = String(f.project || "").replace(/\[\[|\]\]/g, "").split(/[,[\]]/).map(x => x.trim().toLowerCase()).filter(Boolean);
    for (const { p } of live) if (named.some(n => projectNames(p).includes(n)) && (!newest.get(p.name) || date > (newest.get(p.name) as string))) newest.set(p.name, date);
  }
  const out: string[] = [];
  for (const { p, page } of live) {
    const text = files.get(page as string) as string, n = newest.get(p.name);
    const stamps = [fm(text).last_updated, (text.match(/_Updated (\d{4}-\d{2}-\d{2})/) || [])[1]].filter(d => d && validDue(d)).sort();
    if (!n || !stamps.length) continue;
    const have = stamps[stamps.length - 1];
    if (Date.parse(`${n}T00:00:00Z`) - Date.parse(`${have}T00:00:00Z`) > 86400000) out.push(`${p.name} (page ${have}, newest note ${n})`);
  }
  return out;
}

function followThrough(files: Files, changed: { path: string; st: string }[], today: string): string[] {
  const out: string[] = [];
  const dailies = [...files].filter(([p]) => /^daily\/[^/]+\.md$/.test(p));
  const runsFor = (date: string, name: string) => { const next = addDays(date, 1); const found: { lines: string[] }[] = [];
    for (const [p, t] of dailies) { const d = (p.slice(6).match(ISO) || [])[1]; if (d !== date && d !== next) continue; for (const r of playbookRuns(t)) if (r.name === name) found.push(r); }
    return found; };
  for (const c of changed.filter(c => c.st === "added" && !/README\.md$/.test(c.path))) {
    const meeting = c.path.startsWith("meetings/"), contact = /^(people|companies)\/[^/]+\.md$/.test(c.path);
    if (!meeting && !contact) continue;
    const date = (c.path.replace(/^.*\//, "").match(ISO) || [])[1] || today;
    if (meeting && date > today) continue;
    const skill = meeting ? "meeting-debrief" : "contacts", runs = runsFor(date, skill);
    if (!runs.length) { out.push(`${c.path} was filed on ${date} with no ${skill} record (## Playbook run: ${skill} in a daily note from ${date} or the next day). Finish the playbook.`); continue; }
    const open = runs.flatMap(r => unreasoned(r.lines));
    if (open.length && !runs.some(r => !unreasoned(r.lines).length)) out.push(`the ${skill} record for ${c.path} has unticked item(s) with no reason: ${open.slice(0, 3).join(" | ")}.`);
  }
  for (const c of changed.filter(c => /^daily\/[^/]+\.md$/.test(c.path))) for (const r of playbookRuns(files.get(c.path) as string)) { const open = unreasoned(r.lines); if (open.length) out.push(`${c.path} has a "Playbook run: ${r.name}" record with unticked item(s) and no reason: ${open.slice(0, 3).join(" | ")}. Tick them or mark them skipped with the reason.`); }
  void normName;
  return out.slice(0, 12);
}
export type { Finding };
