// Harold's cards as data: frontmatter, task cards, people cards, the project map, settings, and the derived views
// (alerts, gone cold, project resolution) that bin/harold computed from the working tree. Everything here is pure: it
// takes a Files map (repo path -> text) and a "today" ISO date, so the same code serves a full snapshot and the small
// partial reads the start pack makes. Ported from bin/harold; the behaviour is the program's, not new.

export type Files = Map<string, string>;

// ───────────── dates ─────────────

export const dateOf = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const daysBetween = (a: string, b: string) => Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 86400000);
export const addDays = (iso: string, n: number) => new Date(dateOf(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
export const validDue = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const cardDate = (s: unknown) => String(s ?? "").trim().slice(0, 10);

// ───────────── frontmatter ─────────────

function fmValue(v0: string): string {
  const v = String(v0 ?? "").trim();
  const dq = v.match(/^"((?:[^"\\]|\\.)*)"(?:\s+#.*)?$/); if (dq) return dq[1].replace(/\\(.)/g, "$1");
  const sq = v.match(/^'((?:[^']|'')*)'(?:\s+#.*)?$/); if (sq) return sq[1].replace(/''/g, "'");
  const q = v.match(/^(["'])(.*?)\1(?:\s+#.*)?$/); if (q) return q[2];
  if (v.startsWith("#")) return "";
  return v.replace(/\s+#(?:\s.*)?$/, "").trim().replace(/^["']|["']$/g, "");
}
export function fm(text: string): Record<string, string> {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out: Record<string, string> = {};
  for (const l of m[1].split("\n")) { const k = l.match(/^([A-Za-z_][\w-]*):\s*(.*)$/); if (k) out[k[1]] = fmValue(k[2].replace(/\r$/, "")); }
  return out;
}
const fmSplit = (text: string) => { const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/); return m ? { head: m[1], end: m[0].length } : null; };

/** A value written so any YAML reader takes it as plain text. */
export function yamlText(v: unknown): string {
  const s = String(v).replace(/\s*\r?\n\s*/g, " ");
  return /: |:$| #|^[\s\-?:,\[\]{}#&*!|>'"%@`]|\s$/.test(s) ? `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : s;
}
export function yamlLink(name: string): string {
  const n = String(name).replace(/\s*\r?\n\s*/g, " ").trim();
  return /[,\[\]{}#"'`]|: |:$/.test(n) ? `"[[${n.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}]]"` : `[[${n}]]`;
}
export function yamlList(items: string[]): string {
  return `[${items.map(x => { const t = yamlText(x); return t === x && /[,\[\]{}]/.test(x) ? `"${x.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : t; }).join(", ")}]`;
}
/** Change one frontmatter line and leave the rest of the card as it is. { raw } passes a value already built as YAML. */
export function fmSet(text: string, key: string, val: string | { raw: string } | null | undefined): string {
  const sp = fmSplit(text);
  if (!sp) throw new Error("card has no frontmatter");
  const enc = val === "" || val === null || val === undefined ? "" : typeof val === "object" ? val.raw : yamlText(val);
  const line = `${key}:${enc === "" ? "" : " " + enc}`;
  const re = new RegExp(`^${key}:.*$`, "m");
  const before = key === "blocked_by" && /^created:/m.test(sp.head) ? /^created:/m : null;
  const head = re.test(sp.head) ? sp.head.replace(re, () => line) : before ? sp.head.replace(before, m => `${line}\n${m}`) : `${sp.head}\n${line}`;
  return `---\n${head}\n---${text.slice(sp.end)}`;
}
export const stripLinks = (s: unknown) => String(s ?? "").replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, "$1").trim();
export const linkList = (s: unknown) => (String(s ?? "").match(/\[\[[^\]]+\]\]/g) ?? []).map(x => stripLinks(x));
export const normName = (s: unknown) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
/** The one naming rule for every file name Harold makes (contact cards, task cards, daily notes). */
export function fileName(s: unknown): string {
  let n = String(s ?? "").normalize("NFC").replace(/\s*:\s+/g, " - ").replace(/[<>:"/\\|?*#[\]^\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().replace(/^[. ]+|[. ]+$/g, "");
  if (WIN_RESERVED.test(n)) n = n.replace(/^([^.]*)/, "$1_");
  return n;
}
export function slugTitle(t: string): string {
  let s = fileName(t);
  if (s.length > 60) { s = s.slice(0, 60); const i = s.lastIndexOf(" "); if (i > 30) s = s.slice(0, i); s = fileName(s); }
  return s || "task";
}

// ───────────── settings (office/settings, the committed non-secret ones) ─────────────

export type Settings = Record<string, string>;
export function parseSettings(text: string | null | undefined): Settings {
  const out: Settings = {};
  for (const l of (text ?? "").split("\n")) {
    const m = l.match(/^([A-Z][A-Z0-9_]*)=(?:"([^"]*)"|'([^']*)'|(\S*))/);
    if (m) out[m[1]] = (m[2] ?? m[3] ?? m[4] ?? "").trim();
  }
  return out;
}
export const num = (s: Settings, k: string, d: number) => { const v = Number(s[k]); return Number.isFinite(v) && v > 0 ? v : d; };

// ───────────── tasks ─────────────

export const PRIORITIES = ["high", "medium", "low"];
export const TASK_OPEN = ["open", "in progress"];
/** The task statuses Harold writes and advertises (American spelling). */
export const TASK_STATUSES = ["open", "in progress", "done", "canceled"] as const;
/** A task status as written on a card or given by a caller, normalized: lower case, spaces for underscores, and the
 *  British "cancelled" read as "canceled", so cards written before the spelling change stay closed. */
export const normTaskStatus = (s: unknown) => { const v = String(s ?? "").toLowerCase().replace(/_/g, " ").trim(); return v === "cancelled" ? "canceled" : v; };
export const TASK_GROUPS = ["Overdue", "Due today", "Due this week", "In progress", "Later or undated"] as const;
const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export interface TaskCard {
  file: string; ref: string; title: string; project: string; due: string; priority: string; status: string;
  contact: string; created: string; completed: string; blockedBy: string; text: string;
}
export const normRef = (ref: unknown): string | null => { const m = String(ref ?? "").trim().match(/^(?:H-?)?(\d+)$/i); return m ? `H-${Number(m[1])}` : null; };

export function readTaskCard(file: string, text: string): TaskCard | null {
  const f = fm(text);
  if (!/^H-\d+$/i.test(f.id || "")) return null;
  const h1 = (text.match(/^# (.+)$/m) || [])[1] || "";
  return {
    file, ref: f.id.toUpperCase(), title: f.title || h1 || file.replace(/^.*\//, "").replace(/\.md$/, ""), project: stripLinks(f.project), due: cardDate(f.due),
    priority: (f.urgency || f.priority || "medium").toLowerCase(), status: normTaskStatus(f.status || "open"),
    contact: linkList(f.people).join(", "), created: cardDate(f.created), completed: cardDate(f.completed), blockedBy: normRef(f.blocked_by) || "", text,
  };
}
/** The .md files directly inside `dir`. */
export function inDir(files: Files, dir: string): [string, string][] {
  const prefix = dir ? `${dir}/` : "";
  return [...files].filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes("/") && p.endsWith(".md"));
}
export const taskCards = (files: Files, dir = "tasks") => inDir(files, dir).map(([p, t]) => readTaskCard(p, t)).filter((x): x is TaskCard => !!x);
export const archivedTaskCards = (files: Files) => taskCards(files, "archive/tasks");
export const openTasks = (cards: TaskCard[]) => cards.filter(t => TASK_OPEN.includes(t.status));
export const isDeskQuestion = (t: { title: string }) => /^\[desk-question\]/i.test(t.title.trim());
export const isBlockerTask = (t: { title: string }) => /^blocker:/i.test(t.title.trim());

export function nextTaskNumber(live: TaskCard[], archived: TaskCard[]): number {
  let max = 0;
  for (const t of [...live, ...archived]) max = Math.max(max, Number(t.ref.slice(2)));
  return max + 1;
}
export function duplicateTaskIds(live: TaskCard[], archived: TaskCard[]): Record<string, TaskCard[]> {
  const by: Record<string, TaskCard[]> = {};
  for (const t of [...live, ...archived]) (by[t.ref] ||= []).push(t);
  return Object.fromEntries(Object.entries(by).filter(([, v]) => v.length > 1));
}

export function taskGroup(t: TaskCard, today: string): (typeof TASK_GROUPS)[number] {
  if (t.due && t.due < today) return "Overdue";
  if (t.due === today) return "Due today";
  if (t.due && t.due <= addDays(today, 7)) return "Due this week";
  if (t.status === "in progress") return "In progress";
  return "Later or undated";
}
const refNum = (r: string) => Number(r.slice(2));
export function groupTasks(tasks: TaskCard[], today: string): Record<string, TaskCard[]> {
  const g: Record<string, TaskCard[]> = Object.fromEntries(TASK_GROUPS.map(n => [n, []]));
  for (const t of tasks) g[taskGroup(t, today)].push(t);
  for (const n of TASK_GROUPS) g[n].sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1) || refNum(a.ref) - refNum(b.ref));
  return g;
}
export const taskView = (t: TaskCard) => ({
  ref: t.ref, title: t.title, project: t.project, contact: t.contact, status: t.status, due: t.due, priority: t.priority, file: t.file,
  ...(t.blockedBy ? { blocked_by: t.blockedBy } : {}), ...(t.completed ? { completed: t.completed } : {}),
});

/** blocked_by names an open task other than itself. */
export function checkBlockedBy(live: TaskCard[], raw: unknown, selfRef?: string): { ref: string } | { error: string } {
  const ref = normRef(raw);
  if (!ref) return { error: `"${raw}" is not a task ref (H-<n>)` };
  if (selfRef && normRef(selfRef) === ref) return { error: "a task cannot be blocked by itself" };
  const t = live.find(x => x.ref === ref);
  if (!t) return { error: `no task ${ref} in tasks/` };
  if (!TASK_OPEN.includes(t.status)) return { error: `${ref} is ${t.status}: a closed task blocks nothing` };
  return { ref };
}
export function blockedByConsistency(live: TaskCard[]): string[] {
  const out: string[] = [], by = Object.fromEntries(live.map(t => [t.ref, t]));
  for (const t of live) {
    if (!t.blockedBy || !TASK_OPEN.includes(t.status)) continue;
    const b = by[t.blockedBy];
    if (!b) out.push(`${t.ref} says blocked_by ${t.blockedBy}, which is not a task card`);
    else if (!TASK_OPEN.includes(b.status)) out.push(`${t.ref} says blocked_by ${b.ref}, which is ${b.status}: clear blocked_by on the task`);
  }
  return out;
}

// ───────────── the project map ─────────────

export interface Project {
  name: string; aliasList: string[]; keywordList: string[]; aliasesTodo: boolean;
  folder?: string; card?: string; type?: string; status?: string; aliases?: string; keywords?: string; routes?: string;
  people?: string; notes?: string; parent?: string; repo?: string; [k: string]: string | string[] | boolean | undefined;
}
export function loadProjects(files: Files): Project[] {
  const text = files.get("office/projects.md");
  if (text === undefined) return [];
  const out: Project[] = []; let cur: Project | null = null;
  for (const line of text.split("\n")) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { cur = { name: h[1].trim(), aliasList: [], keywordList: [], aliasesTodo: false }; out.push(cur); continue; }
    const kv = cur && line.match(/^-\s+([a-z_]+):\s*(.*)$/);
    if (cur && kv) cur[kv[1]] = kv[2].trim();
  }
  const split = (s?: string) => (s || "").replace(/—\s*ALIASES:\s*TODO/i, "").split(",").map(x => x.trim()).filter(Boolean);
  for (const p of out) { p.aliasList = split(p.aliases); p.keywordList = split(p.keywords); p.aliasesTodo = /ALIASES:\s*TODO/i.test(p.aliases || ""); }
  return out;
}
const base = (p: string) => p.replace(/\/+$/, "").split("/").pop() || "";

export function rankProjects(projects: Project[], query: string): { p: Project; s: number }[] {
  const q = query.toLowerCase();
  const score = (p: Project) => {
    let s = 0; const name = p.name.toLowerCase();
    if (name === q || p.aliasList.some(a => a.toLowerCase() === q)) s += 100;
    if (name.includes(q) || q.includes(name)) s += 40;
    for (const a of p.aliasList) { const al = a.toLowerCase(); if (al && (q.includes(al) || al.includes(q))) s += 30; }
    for (const k of p.keywordList) { const kl = k.toLowerCase(); if (kl && (q.includes(kl) || kl.includes(q))) s += 10; }
    const f = (p.folder || "").toLowerCase(); if (f && (f.includes(q.replace(/\s+/g, "_")) || f.includes(q.replace(/\s+/g, "-")))) s += 25;
    if ((p.status || "").toLowerCase().startsWith("archived")) s -= 15;
    return s;
  };
  return projects.map(p => ({ p, s: score(p) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
}

/** A task needs a real project: a name or alias match (score 30 or more) that is not a tie. */
export function resolveTaskProject(projects: Project[], raw: string): { name: string } | { error: string } {
  const q = String(raw || "").trim();
  if (q.toLowerCase() === "global") return { name: "global" };
  const ranked = rankProjects(projects, q);
  const top = ranked[0];
  const exact = ranked.filter(x => x.p.name.toLowerCase() === q.toLowerCase());
  if (exact.length === 1) return { name: exact[0].p.name };
  if (top && top.s >= 30 && !(ranked[1] && ranked[1].s === top.s)) return { name: top.p.name };
  let close = ranked.slice(0, 5).map(x => x.p.name);
  if (!close.length) { const words = q.toLowerCase().split(/\W+/).filter(w => w.length >= 4); close = projects.filter(p => words.some(w => p.name.toLowerCase().includes(w))).slice(0, 5).map(p => p.name); }
  return { error: `no project matches "${q}"${top && top.s >= 30 ? " (more than one fits equally)" : ""}.${close.length ? ` Close matches: ${close.join("; ")}.` : " Projects are listed in office/projects.md."} A new project goes through the project-intake playbook first.` };
}

const WHERE_MARGIN = 60;
export function whereClear(ranked: { p: Project; s: number }[], q: string): { p: Project; s: number } | null {
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const whole = (t: string) => !!t && new RegExp(`(^|[^\\p{L}\\p{N}])${esc(t.toLowerCase())}($|[^\\p{L}\\p{N}])`, "u").test(q);
  const named = ranked.filter(x => [x.p.name, ...x.p.aliasList].some(whole));
  if (named.length) {
    const best = Math.max(...named.map(x => x.s));
    const tops = named.filter(x => x.s === best);
    return tops.length === 1 ? tops[0] : null;
  }
  const top = ranked[0], next = ranked[1];
  return top && top.s >= 40 && (!next || top.s - next.s >= WHERE_MARGIN) ? top : null;
}

export const projectNames = (p: Project) => [p.name, p.folder, base(p.folder || ""), base(p.card || "").replace(/\.md$/, ""), ...p.aliasList].map(x => String(x || "").trim().toLowerCase()).filter(Boolean);

/** The project's page path: its map `card`, else <folder>/<last folder part>.md, when the file exists. */
export function projectPagePath(files: Files, p: Project): string | null {
  for (const c of [p.card, p.folder && `${p.folder.replace(/\/+$/, "")}/${base(p.folder)}.md`]) if (c && files.has(c)) return c;
  return null;
}

/** A project's records: meetings and research notes name their projects in frontmatter (`project:`, `projects:`). */
export function projectRecords(files: Files, p: Project): Record<string, string[]> {
  const ids = new Set(projectNames(p));
  const out: Record<string, string[]> = {};
  for (const [label, dir] of [["meetings", "meetings"], ["research", "research"]] as const) {
    out[label] = inDir(files, dir).filter(([f, t]) => {
      if (/README\.md$/.test(f)) return false;
      const head = (t.match(/^---\n([\s\S]*?)\n---/) || [])[1] || "";
      const vals = ["project", "projects"].flatMap(k => ((head.match(new RegExp(`^${k}:[ \\t]*(.*)$`, "m")) || [])[1] || "").split(","));
      return vals.some(v => ids.has(v.replace(/[[\]]/g, "").trim().toLowerCase()));
    }).map(([f]) => f).sort().reverse();
  }
  return out;
}

// ───────────── people, companies, cold, alerts ─────────────

export const peopleCards = (files: Files) => inDir(files, "people").filter(([p]) => !/README\.md$/i.test(p));
const nameOf = (path: string) => path.replace(/^.*\//, "").replace(/\.md$/, "");

const COLD_DEFAULT: Record<string, number> = { hot: 14, warm: 30, lukewarm: 60, cold: 90 };
const COLD_ENV: Record<string, string> = { hot: "HAROLD_COLD_DAYS_HOT", warm: "HAROLD_COLD_DAYS_WARM", lukewarm: "HAROLD_COLD_DAYS_LUKEWARM", cold: "HAROLD_COLD_DAYS" };
const WARM_RANK: Record<string, number> = { hot: 0, warm: 1, lukewarm: 2, cold: 3 };
export const coldThreshold = (s: Settings, warmth: string) => { const w = warmth.toLowerCase().trim(); const k = COLD_DEFAULT[w] ? w : "cold"; return num(s, COLD_ENV[k], COLD_DEFAULT[k]); };

export interface ColdPerson { name: string; file: string; warmth: string; status: string; last_contact: string; days: number; limit: number; over: number; next_followup?: string }
export function goneCold(files: Files, today: string, s: Settings = {}): { cold: ColdPerson[]; undated: number; thresholds: Record<string, number> } {
  const cold: ColdPerson[] = []; let undated = 0;
  for (const [f, text] of peopleCards(files)) {
    const c = fm(text);
    const st = (c.status || "").toLowerCase().split(/[\s—-]/)[0];
    if (st !== "active" && st !== "pending") continue;
    if (!COLD_DEFAULT[(c.warmth || "").toLowerCase().trim()]) continue;
    const lc = cardDate(c.last_contact);
    if (!validDue(lc)) { undated++; continue; }
    const days = daysBetween(lc, today), limit = coldThreshold(s, c.warmth);
    if (days > limit) cold.push({ name: nameOf(f), file: f, warmth: c.warmth || "", status: st, last_contact: lc, days, limit, over: days - limit, ...(cardDate(c.next_followup) ? { next_followup: cardDate(c.next_followup) } : {}) });
  }
  cold.sort((a, b) => (WARM_RANK[a.warmth.toLowerCase()] ?? 9) - (WARM_RANK[b.warmth.toLowerCase()] ?? 9) || b.over - a.over);
  return { cold, undated, thresholds: Object.fromEntries(Object.keys(COLD_DEFAULT).map(k => [k, coldThreshold(s, k)])) };
}

export type Alert =
  | { kind: "decision"; ref: string; title: string; project: string; due: string | null; source: string }
  | { kind: "task"; ref: string; title: string; project: string; due: string; state: "overdue" | "due today" | "due soon"; days: number; source: string }
  | { kind: "follow-up"; name: string; due: string; days: number; source: string }
  | { kind: "blocker"; ref: string; title: string; project: string; waiting_on: string; since: string | null; days: number; source: string };

export const ALERT_SOON_DAYS = 2, ALERT_BLOCKER_DAYS = 7;
const blockerWaitingOn = (title: string) => (title.match(/^blocker:\s*waiting on\s+(.+?)(?:\s+for\s+.+)?$/i) || [])[1]?.trim() || "";

/** Worked out from the cards each time, never saved: desk questions, tasks overdue or due within 2 days, follow-ups past their date, blocker tasks open over 7 days. */
export function computeAlerts(live: TaskCard[], people: [string, string][], today: string): Alert[] {
  const soon = addDays(today, ALERT_SOON_DAYS), alerts: Alert[] = [], open = openTasks(live);
  const byDue = (a: TaskCard, b: TaskCard) => (a.due || "9999").localeCompare(b.due || "9999") || refNum(a.ref) - refNum(b.ref);
  for (const x of open.filter(isDeskQuestion).sort(byDue)) alerts.push({ kind: "decision", ref: x.ref, title: x.title.replace(/^\[desk-question\]\s*/i, ""), project: x.project, due: x.due || null, source: x.file });
  for (const x of open.filter(x => !isDeskQuestion(x) && x.due && x.due <= soon).sort(byDue)) {
    const d = daysBetween(x.due, today);
    alerts.push({ kind: "task", ref: x.ref, title: x.title, project: x.project, due: x.due, state: d > 0 ? "overdue" : d === 0 ? "due today" : "due soon", days: d, source: x.file });
  }
  const fups: Alert[] = [];
  for (const [f, text] of people) {
    const c = fm(text), nf = cardDate(c.next_followup);
    if (!validDue(nf) || nf >= today || /^archived/i.test(c.status || "")) continue;
    fups.push({ kind: "follow-up", name: nameOf(f), due: nf, days: daysBetween(nf, today), source: f });
  }
  fups.sort((a, b) => (a as { due: string }).due.localeCompare((b as { due: string }).due) || (a as { name: string }).name.localeCompare((b as { name: string }).name));
  alerts.push(...fups);
  const blockers = open.filter(isBlockerTask).map(b => ({ b, age: validDue(b.created) ? daysBetween(b.created, today) : null })).filter(x => x.age !== null && x.age > ALERT_BLOCKER_DAYS)
    .sort((a, c) => (c.age ?? -1) - (a.age ?? -1) || refNum(a.b.ref) - refNum(c.b.ref));
  for (const { b, age } of blockers) alerts.push({ kind: "blocker", ref: b.ref, title: b.title, project: b.project, waiting_on: blockerWaitingOn(b.title) || "?", since: b.created || null, days: age as number, source: b.file });
  return alerts;
}

// ───────────── contact cards ─────────────

export interface CardRef { path: string; kind: "person" | "company"; name: string }
/** The card for a contact: named exactly so (any case), or listing the name among its aliases. Never a partial match. */
export function findCard(files: Files, name: string, kind?: "person" | "company"): CardRef | { error: string } {
  const q = normName(stripLinks(name));
  if (!q) return { error: "no contact name given" };
  const kinds: ("person" | "company")[] = kind ? [kind] : ["person", "company"];
  const all: CardRef[] = kinds.flatMap(k => inDir(files, k === "person" ? "people" : "companies").filter(([p]) => !/README\.md$/i.test(p)).map(([p]) => ({ path: p, kind: k, name: nameOf(p) })));
  const qf = normName(fileName(stripLinks(name)));
  let m = all.filter(c => normName(c.name) === q || normName(c.name) === qf);
  if (!m.length) m = all.filter(c => ((fm(files.get(c.path) ?? "").aliases || "").match(/[^,[\]"']+/g) || []).some(a => normName(a) === q));
  if (m.length > 1) return { error: `${m.length} cards are named "${name}": ${m.map(c => c.path).join("; ")}` };
  if (!m.length) {
    const near = all.filter(c => { const n = normName(c.name); return n.includes(q) || (n.length > 2 && q.includes(n)); }).map(c => c.name);
    return { error: `no person or company card for "${name}"${near.length ? ` (near matches, not used: ${near.slice(0, 5).join("; ")}; give the full name, or add "${stripLinks(name).trim()}" to that card's aliases)` : ""} (create one with log_contact action upsert_contact)` };
  }
  return m[0];
}

/** Put a Timeline line into a card, newest first by date. */
export function addTimelineLine(text: string, line: string, when: string): string {
  const h = text.match(/^## Timeline[^\n]*\n/m);
  if (h) {
    const start = (h.index as number) + h[0].length;
    const next = text.slice(start).search(/^## /m);
    const end = next < 0 ? text.length : start + next;
    const lines = text.slice(start, end).split("\n");
    let at = lines.findIndex(l => { const d = l.match(/^- \*\*(\d{4}-\d{2}-\d{2})/); return !!d && d[1] <= when; });
    if (at < 0) { const last = lines.map(l => /^- /.test(l)).lastIndexOf(true); at = last < 0 ? (lines[0] === "" ? 1 : 0) : last + 1; }
    lines.splice(at, 0, line);
    if (at === 1 && lines[0] === "" && lines[2] !== undefined && lines[2] !== "" && !/^- /.test(lines[2])) lines.splice(2, 0, "");
    let body = lines.join("\n");
    if (next >= 0 && !body.endsWith("\n\n")) body = body.replace(/\n*$/, "\n\n");
    return text.slice(0, start) + body + text.slice(end);
  }
  const r = text.match(/^## Related/m);
  if (r) return text.slice(0, r.index) + `## Timeline\n\n${line}\n\n` + text.slice(r.index);
  return text.replace(/\n*$/, "\n") + `\n## Timeline\n\n${line}\n`;
}

/** A card shows the day when last_contact is that day, or its Timeline holds a line dated that day. */
export function cardReflectsDay(text: string, iso: string): boolean {
  if (cardDate(fm(text).last_contact) === iso) return true;
  const t = text.match(/^## Timeline[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  return !!t && t[1].split("\n").some(l => l.includes(iso));
}

/** Names under "Contacts touched" in daily notes: a heading's bullets, or an inline "Contacts touched: A; B" line. */
export function contactsTouched(notes: string[]): string[] {
  const out = new Set<string>();
  const take = (raw: string) => {
    const links = raw.match(/\[\[[^\]]+\]\]/g);
    const names = links ? links.map(stripLinks) : raw.replace(/\([^)]*\)/g, "").split(/;|,|\band\b/).map(x => x.replace(/\s+[—–-]\s+.*$/, "").replace(/[*_`.]/g, "").trim());
    for (const n of names) if (n && n.length <= 60 && !/^(none|n\/a|nobody|no one)\.?$/i.test(n) && !/^(crm|vault)\b/i.test(n)) out.add(n);
  };
  for (const text of notes) {
    let inSec = false;
    for (const l of text.split(/\r?\n/)) {
      const h = l.match(/^#{1,6}\s+(.*)$/);
      if (h) { inSec = /^contacts touched\b/i.test(h[1].trim()); continue; }
      const inline = l.match(/^\s*[-*]?\s*\**contacts touched\**\s*:\**\s*(.*)$/i);
      if (inline) { take(inline[1].split(/\.\s+(?=[A-Z][A-Za-z ]*:)/)[0]); continue; }
      if (inSec) { const li = l.match(/^\s*[-*]\s+(.*\S)\s*$/); if (li) take(li[1].split(/\s+[—–]\s+|:\s/)[0]); }
    }
  }
  return [...out];
}

// ───────────── action items on meeting notes ─────────────

const TASK_REFS = [/\b[A-Z][A-Z0-9]{0,9}-\d+\b/, /\bT-[0-9a-f]{8}\b/, /https?:\/\/\S+/, /\(no task:\s*[^)\s][^)]*\)/i];
const hasTaskRef = (s: string) => TASK_REFS.some(re => re.test(s));
export function actionItemsWithoutTask(text: string): { line: number; text: string }[] {
  const out: { line: number; text: string; indent: number }[] = [];
  let level = 0, fence = false, items: { indent: number; line: number; text: string }[] = [];
  const flush = () => { if (!items.length) return; const top = Math.min(...items.map(i => i.indent)); for (const i of items) if (i.indent === top && !hasTaskRef(i.text)) out.push({ ...i }); items = []; };
  text.split(/\r?\n/).forEach((l, n) => {
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return; }
    if (fence) return;
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      if (level && h[1].length <= level) { flush(); level = 0; }
      if (!level && /action items/i.test(h[2])) level = h[1].length;
      return;
    }
    if (!level) return;
    const li = l.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*\S)\s*$/);
    if (li) items.push({ indent: li[1].replace(/\t/g, "    ").length, line: n + 1, text: l.trim() });
  });
  flush();
  return out.map(({ line, text }) => ({ line, text }));
}
