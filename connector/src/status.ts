// The derived views: project pulse, alerts, who has gone cold, a project's own view, the
// task list, and where-a-topic-lives. All are worked out from the cards each time and never saved.
//
// Git commit history is not counted as project activity (the connector reads one snapshot, not a clone with history). A project's page "_Updated" stamp, its notes, its meetings and its tasks
// due within the window still count, and a manager on the page still makes a project active.

import { NOTHING_WORDS } from "./text.js";
import {
  addDays, computeAlerts, daysBetween, fm, goneCold, groupTasks, inDir, isDeskQuestion, loadProjects, num, openTasks, parseSettings,
  peopleCards, projectNames, projectPagePath, projectRecords, rankProjects, resolveTaskProject, taskCards, taskView, whereClear, TASK_GROUPS,
  linkList, normName, normTaskStatus, TASK_OPEN, type Alert, type Files, type Project, type Settings, type TaskCard,
} from "./cards.js";
import { prepare } from "./search.js";
import { personalize, withAboutMe } from "./owner.js";
import { deploymentMode } from "./appstore.js";

/** The original deployment's field names for the owner's open desk questions (see status()). */
export const LEGACY = { count: "waiting_on_dustyn", group: "decisions_waiting_on_dustyn" } as const;

/** office/settings, with the About Me name (owner.ts ownerName) when the snapshot holds office/about-me.md. */
export const settingsOf = (files: Files): Settings => withAboutMe(parseSettings(files.get("office/settings")), files.get("office/about-me.md"));
const TERMINAL = ["archived", "autonomous"];
const firstWord = (s?: string) => ((s || "").trim().toLowerCase().match(/^[a-z]+/) || [""])[0];
// "organisation" is the spelling in older records; both are read as an organization.
const ORG_TYPES = ["organization", "organisation"];
const isOrg = (p: Project) => ORG_TYPES.includes((p.type || "").trim().toLowerCase()) && !TERMINAL.includes(firstWord(p.status));
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

// ───────────── pulse ─────────────

function cleanStep(v: string): string {
  let s = (v || "").trim();
  if (s.startsWith("#")) return "";
  s = s.replace(/\s+#\s.*$/, "").trim().replace(/^(["'])(.*)\1$/, "$2").replace(/^(?:\*\*|__)+|(?:\*\*|__)+$/g, "").replace(/\s+/g, " ").trim();
  if (s.includes("{{")) return "";
  return s.length <= 200 ? s : `${s.slice(0, 199)}…`;
}
function nextStep(page: string): string {
  const f = cleanStep(fm(page).next_step || "");
  if (f) return f;
  const body = page.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").replace(/<!--[\s\S]*?-->/g, "");
  const cs = body.match(/^## Current Status\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m);
  for (const text of [cs?.[1] ?? "", body]) {
    const m = text.match(/^\s*(?:[-*+]\s+)?(?:\*\*|__)?Next steps?:?(?:\*\*|__)?:?\s*(.+)$/im);
    if (m) { const v = cleanStep(m[1]); if (v) return v; }
  }
  return "";
}

const NOOP = new RegExp(`^[^\\p{L}\\p{N}]*(?:${NOTHING_WORDS}|unchanged|no (?:new |recorded )?(?:work|activity|update|progress|change)s?|n\\/?a)(?![\\p{L}\\p{N}])`, "iu");
/** The date the page's Current Status was last updated, dated by the work it names when that is earlier. */
function pageHeartbeat(page: string, today: string): string | null {
  const m = page.match(/^## Current Status\s*$([\s\S]*?)(?=^## |(?![\s\S]))/im);
  if (!m) return null;
  const st = m[1].match(/_?Updated\s+(\d{4}-\d{2}-\d{2})/);
  if (!st) return null;
  const filed = st[1];
  const jf = m[1].match(/^\s*[-*]\s+(?:\*\*)?(?:just finished|finished|done):?(?:\*\*)?:?\s*(.*)$/im);
  const done = (jf?.[1] ?? "").replace(/\*\*/g, "").trim();
  if (done && NOOP.test(done)) return null;
  let dated = filed;
  if (done) {
    const named: string[] = [];
    for (const d of done.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?/gi)) {
      let iso = "";
      if (d[1]) iso = `${d[1]}-${d[2]}-${d[3]}`;
      else { const y = d[6] ? +d[6] : +filed.slice(0, 4); iso = `${y}-${String(MONTHS[d[5].toLowerCase().slice(0, 3)]).padStart(2, "0")}-${String(+d[4]).padStart(2, "0")}`; if (!d[6] && iso > filed) iso = `${y - 1}${iso.slice(4)}`; }
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && iso <= filed) named.push(iso);
    }
    if (named.length) dated = named.sort().pop() as string;
  }
  return dated > addDays(today, 1) ? null : dated;
}

export interface PulseItem {
  name: string; status: "active" | "quiet" | "archived" | "autonomous" | string; folder: string; page: string | null; manager: string | null;
  active_because: "manager" | "activity" | "both" | null; days: number | null; last: { date: string; label: string; path: string; title: string } | null; next_step: string;
}
export function pulse(files: Files, today: string, s: Settings = settingsOf(files), includeInactive = false) {
  const projects = loadProjects(files), win = Math.max(0, Math.trunc(num(s, "HAROLD_PULSE_DAYS", 14)));
  const P = prepare(files);
  const open = openTasks(taskCards(files));
  const horizon = addDays(today, win);
  const items: PulseItem[] = [];
  for (const p of projects) {
    if (isOrg(p)) continue;
    const folder = (p.folder || "").replace(/\/+$/, ""), page = projectPagePath(files, p), pageText = page ? files.get(page) ?? "" : "";
    let status = firstWord(p.status);
    if (!TERMINAL.includes(status) && firstWord(fm(pageText).status) === "archived") status = "archived";
    if (TERMINAL.includes(status) && !includeInactive) continue;
    const manager = (fm(pageText).manager || "").replace(/`/g, "").trim() || null;
    const item: PulseItem = { name: p.name, status, folder, page, manager, active_because: null, days: null, last: null, next_step: nextStep(pageText) };
    if (!TERMINAL.includes(status)) {
      let last: PulseItem["last"] = null;
      const hb = page ? pageHeartbeat(pageText, today) : null;
      if (hb) last = { date: hb, label: "page update", path: page as string, title: "Current Status" };
      else {
        const names = new Set(projectNames(p));
        const cands: { date: string; label: string; path: string; title: string }[] = [], upcoming: typeof cands = [];
        const seen = new Set<string>();
        const add = (path: string, label?: string) => {
          const d = P.graph.docs.get(path);
          if (!d || seen.has(path) || d.type === "archive" || path === page || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return;
          if (d.date > today && !(d.type === "meeting" && d.date <= horizon)) return;
          seen.add(path);
          (d.date > today ? upcoming : cands).push({ date: d.date, label: label ?? (d.date > today ? "upcoming meeting" : d.type), path, title: d.title });
        };
        if (page) for (const n of [...(P.graph.inn.get(page) ?? []), ...(P.graph.out.get(page) ?? [])]) { const t = P.graph.docs.get(n)?.type; if (t === "meeting" || t === "daily" || t === "research") add(n); }
        if (folder) for (const d of P.docs) if (d.path.startsWith(`${folder}/`)) add(d.path);
        for (const d of P.docs) if (d.type === "meeting" || d.type === "daily" || d.type === "research") {
          const f = fm(files.get(d.path) ?? "");
          const named = [f.project, f.projects].flatMap(v => String(v || "").split(",")).map(v => v.replace(/[[\]]/g, "").trim().toLowerCase()).filter(Boolean);
          if (named.some(n => names.has(n))) add(d.path);
        }
        for (const t of open) if (t.due && normName(t.project) === normName(p.name) && t.due >= addDays(today, -win) && t.due <= horizon) (t.due > today ? upcoming : cands).push({ date: t.due, label: "task due", path: t.file, title: t.title });
        cands.sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
        const best = cands[0];
        if (best && best.date >= addDays(today, -win)) last = best;
        else if (upcoming.length) last = upcoming.sort((a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path))[0];
        else last = best ?? null;
      }
      const days = last ? daysBetween(last.date, today) : null;
      const recent = last !== null && days !== null && days <= win;
      item.active_because = manager && recent ? "both" : manager ? "manager" : recent ? "activity" : null;
      item.status = item.active_because ? "active" : "quiet";
      item.days = days; item.last = last;
    }
    items.push(item);
  }
  const act = items.filter(x => x.status === "active").sort((a, b) => (a.days === null ? 1 : 0) - (b.days === null ? 1 : 0) || Math.abs(a.days ?? 0) - Math.abs(b.days ?? 0) || a.name.localeCompare(b.name));
  const quiet = items.filter(x => x.status === "quiet").sort((a, b) => a.name.localeCompare(b.name));
  const rest = items.filter(x => x.status !== "active" && x.status !== "quiet").sort((a, b) => a.name.localeCompare(b.name));
  const state = Object.fromEntries(items.map(x => [x.name, x.status]));
  const orgs = projects.filter(isOrg).map(o => {
    const of = (o.folder || "").replace(/\/+$/, "");
    const kids = projects.filter(q => q !== o && !isOrg(q) && ((q.folder || "").startsWith(`${of}/`) && of || normName((q.parent || "").replace(/\s*\(.*$/, "")) === normName(o.name)));
    const a = kids.filter(k => state[k.name] === "active").map(k => k.name), qn = kids.filter(k => state[k.name] === "quiet").length;
    return { name: o.name, status: a.length ? "active" : "quiet", active_projects: a.length, quiet_projects: qn };
  });
  return { today, pulse_days: win, active: act.length, quiet: quiet.length, managers: act.filter(x => x.manager).length, projects: [...act, ...quiet, ...rest], organizations: orgs, note: "Git commit history is not counted as activity here." };
}

// ───────────── alerts and the start-pack summary ─────────────

export function alertCounts(alerts: Alert[]) {
  return {
    overdue_tasks: alerts.filter(a => a.kind === "task" && a.state === "overdue").length,
    due_today: alerts.filter(a => a.kind === "task" && a.state === "due today").length,
    follow_ups_past_due: alerts.filter(a => a.kind === "follow-up").length,
    waiting_on_owner: alerts.filter(a => a.kind === "decision").length,
    old_blockers: alerts.filter(a => a.kind === "blocker").length,
  };
}
export function alertLine(a: Alert): string {
  if (a.kind === "decision") return `${a.ref} ${a.title}${a.project ? ` (${a.project})` : ""}${a.due ? `, due ${a.due}` : ""}`;
  if (a.kind === "task") return `${a.ref} [${a.state}${a.days > 0 ? ` ${a.days}d` : ""}, due ${a.due}] ${a.title}${a.project ? ` (${a.project})` : ""}`;
  if (a.kind === "follow-up") return `${a.name}: follow-up was due ${a.due} (${a.days}d ago)`;
  return `${a.ref} (${a.days}d open) ${a.title}`;
}

// ───────────── status ─────────────

export const STATUS_SECTIONS = ["pulse", "alerts", "cold"] as const;
export function status(files: Files, today: string, sections?: string[], project?: string) {
  const s = settingsOf(files);
  if (project) return { today, ...projectView(files, today, project, s) };
  const want = new Set(sections?.length ? sections : STATUS_SECTIONS);
  const live = taskCards(files), people = peopleCards(files);
  const out: Record<string, unknown> = { today };
  if (want.has("pulse")) out.pulse = pulse(files, today, s);
  if (want.has("alerts")) {
    const alerts = computeAlerts(live, people, today);
    const counts: Record<string, number> = alertCounts(alerts), decisions = alerts.filter(a => a.kind === "decision");
    const groups: Record<string, Alert[]> = { decisions_waiting_on_owner: decisions, tasks_overdue_or_due_within_2_days: alerts.filter(a => a.kind === "task"), follow_ups_past_their_date: alerts.filter(a => a.kind === "follow-up"), blocker_tasks_open_over_7_days: alerts.filter(a => a.kind === "blocker") };
    // The original deployment (OAuth App mode) named these fields after its owner, and readers built on it may still
    // look for them, so that mode sends them under the old names too. The new names are the ones to read.
    if (deploymentMode() !== "github-app") { counts[LEGACY.count] = counts.waiting_on_owner; groups[LEGACY.group] = decisions; }
    out.alerts = { counts, total: alerts.length, groups };
  }
  if (want.has("cold")) { const c = goneCold(files, today, s); out.cold = { count: c.cold.length, undated: c.undated, thresholds_days: c.thresholds, people: c.cold }; }
  return out;
}

export function projectView(files: Files, today: string, name: string, s: Settings = settingsOf(files)) {
  const projects = loadProjects(files);
  const r = resolveTaskProject(projects, name);
  if ("error" in r || r.name === "global") return { error: "error" in r ? r.error : `"global" is not a project: nothing to view` };
  const p = projects.find(x => x.name === r.name) as Project;
  const page = projectPagePath(files, p), pageText = page ? files.get(page) ?? "" : "";
  const body = pageText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const cs = body.match(/^## Current Status[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  let current = page ? (cs ? `## Current Status\n${cs[1].trim()}` : body.split("\n").slice(0, 40).join("\n").trim()) : "";
  if (current.length > 3200) current = `${current.slice(0, 3200).replace(/\s+\S*$/, "")} ... (the rest is on the page)`;
  const mine = openTasks(taskCards(files)).filter(t => normName(t.project) === normName(p.name));
  const desk = mine.filter(isDeskQuestion), work = mine.filter(t => !isDeskQuestion(t));
  const g = groupTasks(work, today);
  const linked = new Set([...linkList(pageText), ...mine.flatMap(t => t.contact.split(",").map(x => x.trim()).filter(Boolean))].map(normName));
  return {
    project: p.name, page, manager: fm(pageText).manager || null, current_status: current, next_step: nextStep(pageText),
    open_tasks: { count: work.length, tasks: TASK_GROUPS.flatMap(n => g[n]).slice(0, 25).map(taskView), more: Math.max(0, work.length - 25) },
    desk_questions: desk.slice(0, 10).map(t => ({ ref: t.ref, question: t.title.replace(/^\[desk-question\]\s*/i, ""), due: t.due || null })),
    contacts_gone_cold: goneCold(files, today, s).cold.filter(c => linked.has(normName(c.name))).slice(0, 8),
  };
}

// ───────────── tasks ─────────────

export function taskList(files: Files, today: string, o: { project?: string; status?: string; all?: boolean; kind?: string }) {
  const cards = taskCards(files);
  let want: string | null = null;
  if (o.project) { const r = resolveTaskProject(loadProjects(files), o.project); want = ("name" in r ? r.name : o.project).toLowerCase(); }
  const keep = (t: TaskCard) => !want || t.project.toLowerCase() === want;
  const kindOk = (t: TaskCard) => !o.kind || (o.kind === "desk-question" ? isDeskQuestion(t) : o.kind === "blocker" ? /^blocker:/i.test(t.title.trim()) : o.kind === "work" ? !isDeskQuestion(t) && !/^blocker:/i.test(t.title.trim()) : true);
  const statusNorm = o.status ? normTaskStatus(o.status) : "";
  const pool = cards.filter(t => keep(t) && kindOk(t));
  // "open" means every open task (open and in progress), as everywhere else (total_open, alerts); "in progress" narrows to those.
  const listed = !statusNorm || statusNorm === "open" ? openTasks(pool) : pool.filter(t => t.status === statusNorm);
  const groups = groupTasks(listed, today);
  const closed = o.all || (statusNorm && !TASK_OPEN.includes(statusNorm)) ? pool.filter(t => !TASK_OPEN.includes(t.status) && (!statusNorm || t.status === statusNorm)).sort((a, b) => b.completed.localeCompare(a.completed) || Number(b.ref.slice(2)) - Number(a.ref.slice(2))).slice(0, 200) : null;
  const groupsOut = statusNorm && !TASK_OPEN.includes(statusNorm) ? {} : Object.fromEntries(TASK_GROUPS.map(n => [n, groups[n].map(taskView)]));
  return {
    today, total_open: openTasks(pool).length, listed: listed.length,
    counts: Object.fromEntries(TASK_GROUPS.map(n => [n, groups[n].length])), groups: groupsOut, ...(closed ? { closed: closed.map(taskView) } : {}),
  };
}

// ───────────── where ─────────────

export function where(files: Files, topic: string) {
  const q = topic.trim().toLowerCase();
  const projects = loadProjects(files), ranked = rankProjects(projects, q);
  if (!ranked.length) return { query: q, confident: false, project: null, candidates: [] as string[], advice: "No project matches. If this is a new project, run the project-intake playbook: file it whole (its folder, the map entry, the project page, cross-links), launch its manager and create the tasks already mentioned." };
  const clear = whereClear(ranked, q), cands = ranked.slice(0, 3).map(x => x.p.name);
  if (!clear) return { query: q, confident: false, project: null, candidates: cands, advice: personalize("No clear match: ask the owner one closed question, then add their answer as an alias in office/projects.md.") };
  const top = clear.p, page = projectPagePath(files, top), pf = page ? fm(files.get(page) ?? "") : {};
  const org = projects.find(o => o !== top && isOrg(o) && o.folder && top.folder && top.folder.startsWith(`${o.folder.replace(/\/+$/, "")}/`)) ?? projects.find(o => o !== top && normName(o.name) === normName((top.parent || "").replace(/\s*\(.*$/, "")));
  const recs = projectRecords(files, top);
  const word = firstWord(top.status);
  return {
    query: q, confident: true, project: top.name, status: TERMINAL.includes(word) ? word : undefined, folder: top.folder ?? null, page, manager: pf.manager || null,
    organization: org?.name ?? null, aliases: top.aliasList, type: top.type ?? null, repo: top.repo ?? null, routes: top.routes ? top.routes.split(";").map(r => r.trim()).filter(Boolean) : [],
    people: top.people ?? null, notes: top.notes ?? null,
    records: Object.fromEntries(Object.entries(recs).map(([k, v]) => [k, { count: v.length, newest: v.slice(0, 3) }])),
    candidates: [top.name, ...ranked.filter(x => x !== clear).slice(0, 2).map(x => x.p.name)],
  };
}

export { inDir };
