// Consistency checks that enforce rules the formats already state; they change no format.
//  (a) an open task's project is a project, not an organization (formats/task.md: "the most specific one"), unless the map says
//      the organization is the project itself ("The organization is the project" in its notes);
//  (b) an open desk question carries the body lines the desks read (formats/task.md, the desk-question form);
//  (c) a project page's Current Status and next_step name no closed task;
//  (d) next_step in the frontmatter says what the Current Status "Next step" bullet says;
//  (e) a project-map entry whose notes call it archived or deleted has a status line.
// All are warnings, except that task_create and task_update refuse an open desk question missing its lines.

import type { Finding, TaskLookup } from "./filing.js";
import { frontmatter, section } from "./filing.js";
import { loadProjects, normTaskStatus, type Project } from "./cards.js";

// ── (a) ──

const ORG_TYPE = /^organi[sz]ation$/i;
/** The phrase in an organization's map notes that makes it a project too. */
export const ORG_IS_PROJECT = /\bthe organi[sz]ation is (?:also )?the project\b/i;

export function orgTaskFindings(taskText: string, mapText: string | null): Finding[] {
  if (!mapText) return [];
  if (!["open", "in progress"].includes(normTaskStatus(frontmatter(taskText)?.status || "open"))) return [];
  const project = (frontmatter(taskText)?.project ?? "").replace(/^\[\[|\]\]$/g, "").trim();
  if (!project || /^global$/i.test(project)) return [];
  const q = project.toLowerCase();
  const p = loadProjects(new Map([["office/projects.md", mapText]])).find(x => [x.name, ...x.aliasList].some(n => n.trim().toLowerCase() === q));
  if (!p || !ORG_TYPE.test(String(p.type ?? "").trim()) || ORG_IS_PROJECT.test(String(p.notes ?? ""))) return [];
  return [{ check: "task_org_project", message: `the task's project "${project}" is an organization in office/projects.md, not a project: name the most specific project under it (formats/task.md), or, if the organization is the project itself, say "The organization is the project." in its map notes` }];
}

// ── (b) ──

/** The lines the desks read from a desk question's body, as the desk parser finds them ("Key: value" at a line start). */
export const DESK_LINES = ["Why now", "Blocks", "Recommendation", "Options", "Asked by", "Asked"] as const;
const DESK_TITLE = /^\[desk-question\]/i;

export function isOpenDeskQuestion(taskText: string): boolean {
  const f = frontmatter(taskText) ?? {};
  const title = (f.title || taskText.match(/^# (.+)$/m)?.[1] || "").trim();
  return DESK_TITLE.test(title) && ["open", "in progress"].includes(normTaskStatus(f.status || "open"));
}

/** The desk-question lines an open desk question's body lacks (none for a closed one, or one that is not a desk question). */
export function missingDeskLines(taskText: string): string[] {
  if (!isOpenDeskQuestion(taskText)) return [];
  const body = taskText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  return DESK_LINES.filter(k => !new RegExp(`^${k}:[ \\t]*\\S`, "im").test(body));
}

export function deskQuestionFindings(taskText: string): Finding[] {
  const missing = missingDeskLines(taskText);
  if (!missing.length) return [];
  return [{ check: "desk_question_body", message: `this desk question's body lacks ${missing.map(m => `"${m}:"`).join(", ")}: the desks read these lines (formats/task.md, the desk-question form): Why now, Blocks, Recommendation, Options (|| between them, "(recommended)" on one), Asked by, Asked (an ISO UTC time), one per line` }];
}

// ── (c), (d) ──

const NEXT_BULLET = /^\s*[-*+]\s+(?:\*\*|__)?Next steps?:?(?:\*\*|__)?:?[ \t]*(.*)$/im;

/** Text compared without case, Markdown or punctuation: [[a|b]] → b, [t](u) → t, emphasis and code marks dropped. */
export function plainForCompare(s: string): string {
  return s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

export async function closedRefFindings(pageText: string, lookup: TaskLookup): Promise<Finding[]> {
  const status = section(pageText, "Current Status") ?? "";
  const next = frontmatter(pageText)?.next_step ?? "";
  const where = new Map<string, string[]>();
  for (const [place, text] of [["Current Status", status], ["next_step", next]] as const)
    for (const m of text.matchAll(/\bH-(\d+)\b/g)) { const ref = `H-${Number(m[1])}`; const w = where.get(ref) ?? []; if (!w.includes(place)) w.push(place); where.set(ref, w); }
  if (!where.size) return [];
  const found = await lookup([...where.keys()]);
  const closed = [...where].sort((a, b) => Number(a[0].slice(2)) - Number(b[0].slice(2))).map(([ref, places]) => {
    const t = found.get(ref);
    const st = t === "archived" ? "archived" : t && ["done", "canceled"].includes(t.status) ? t.status : null;
    return st ? `${ref} (${st}; in ${places.join(" and ")})` : null;
  }).filter((x): x is string => !!x);
  if (!closed.length) return [];
  return [{ check: "closed_task_named", message: `the page's Current Status or next_step names closed task${closed.length > 1 ? "s" : ""} ${closed.join(", ")}: say what is next now, and leave finished work to the History line` }];
}

export function nextStepFindings(pageText: string): Finding[] {
  const fmNext = (frontmatter(pageText)?.next_step ?? "").trim();
  const bullet = (section(pageText, "Current Status") ?? "").match(NEXT_BULLET)?.[1]?.trim() ?? "";
  if (!fmNext || !bullet) return [];
  if (plainForCompare(fmNext) === plainForCompare(bullet)) return [];
  const clip = (s: string) => (s.length > 120 ? `${s.slice(0, 117)}...` : s);
  return [{ check: "next_step_mismatch", message: `next_step in the frontmatter ("${clip(fmNext)}") differs from the Current Status "Next step" bullet ("${clip(bullet)}"): make them say the same thing` }];
}

// ── (e) ──

export function mapStatusFindings(mapText: string): Finding[] {
  const out: Finding[] = [];
  for (const p of loadProjects(new Map([["office/projects.md", mapText]])) as Project[]) {
    const notes = String(p.notes ?? "");
    const word = notes.match(/\b(archived|deleted)\b/i)?.[1];
    if (word && !String(p.status ?? "").trim()) out.push({ check: "map_status_missing", message: `office/projects.md: "${p.name}"'s notes say ${word.toLowerCase()} but the entry has no status line: add "- status: archived" if it has ended, or reword the notes` });
  }
  return out;
}
