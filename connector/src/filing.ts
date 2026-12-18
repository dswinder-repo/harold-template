// Filing checks that run on file_write, before anything is committed. The checks that make sense
// for one file written on its own. The rules are read from the
// repository at run time (formats/<type>.md, tools/jobs/housekeeping.json), so Harold stays the single source; only the
// fallback budgets below are built in, for a repository that has no housekeeping settings.
//
// Findings are blocks (the write is refused with code "filing", nothing is written) or warnings (returned with the write).
// A structural failure (sections, frontmatter, a copied FORMAT block) always blocks. A project-page finding blocks when
// close_checks.<finding> is "block" in housekeeping.json, and warns otherwise.
//
// Left out on purpose: the checks that only make sense across a session (daily note exists, unpushed commits, lost links
// against an old original, starter leak) and the keyword guess for a "Waiting on the owner" item with no task number.

import { NOTHING_WORDS } from "./text.js";
import { isMemoPath, memoFindings } from "./memos.js";
import { deskAnswerFindings } from "./desk.js";
import { closedRefFindings, deskQuestionFindings, mapStatusFindings, nextStepFindings, orgTaskFindings } from "./consistency.js";
import { normTaskStatus, parseSettings } from "./cards.js";
import { GithubError, type HaroldRepo } from "./github.js";
import { repoSettings, waitingOnNames } from "./owner.js";

export interface Finding { check: string; message: string }
export interface FilingResult { blocks: Finding[]; warnings: Finding[] }

// ───────────── rules, read from the repository ─────────────

export interface PageBudgets {
  lines: number; status_chars: number; status_warn_chars: number; status_bullets: number; details_chars: number; page_chars: number;
  status_hard_chars: number; details_hard_chars: number; page_hard_chars: number;
}
export const DEFAULT_BUDGETS: PageBudgets = {
  lines: 120, status_chars: 700, status_warn_chars: 900, status_bullets: 7, details_chars: 6000, page_chars: 12000,
  status_hard_chars: 1400, details_hard_chars: 9000, page_hard_chars: 18000,
};

export interface Rules { budgets: PageBudgets; closeChecks: Record<string, string> }

export function parseRules(json: string | null): Rules {
  const budgets = { ...DEFAULT_BUDGETS };
  let closeChecks: Record<string, string> = {};
  if (json) {
    try {
      const j = JSON.parse(json) as { size_budgets?: { project_page?: Record<string, unknown> }; close_checks?: Record<string, unknown> };
      for (const [k, v] of Object.entries(j.size_budgets?.project_page ?? {})) if (k in budgets && typeof v === "number" && v > 0) (budgets as Record<string, number>)[k] = Math.trunc(v);
      for (const [k, v] of Object.entries(j.close_checks ?? {})) if (typeof v === "string") closeChecks[k] = v.trim().toLowerCase();
    } catch { closeChecks = {}; }
  }
  return { budgets, closeChecks };
}

// ───────────── record kinds ─────────────

export type RecordType = "project" | "person" | "company" | "intel" | "meeting" | "task" | "daily" | "role" | "playbook";

const LINE_BUDGET: Partial<Record<RecordType, number>> = { person: 50, company: 60, intel: 150, meeting: 80, role: 200, playbook: 250 };
const OPTIONAL_SECTIONS: Partial<Record<RecordType, string[]>> = { meeting: ["Prep"] };
const TEMPLATE: Partial<Record<RecordType, string>> = { project: "project", person: "person", company: "company", intel: "intel", meeting: "meeting", role: "role", playbook: "playbook" };

/** Which record format a path follows, or null when it is not a record (documents, assets, archive, office, ...). */
export function recordType(path: string): RecordType | null {
  if (!path.endsWith(".md") || /(^|\/)README\.md$/i.test(path)) return null;
  const top = path.split("/")[0];
  if (top === "people") return "person";
  if (top === "companies") return "company";
  if (top === "research") return "intel";
  if (top === "meetings") return "meeting";
  if (top === "tasks") return "task";
  if (top === "daily") return "daily";
  if (top === "roles" && /^roles\/[^/]+\.md$/.test(path)) return "role";
  if (top === "playbooks" && /^playbooks\/[^/]+\/SKILL\.md$/.test(path)) return "playbook";
  // A project page is projects/<Organization>/<Project>/<Project>.md: named after its own folder, not inside documents/, assets/ or archive/.
  const m = path.match(/^projects\/(?:.+\/)?([^/]+)\/([^/]+)\.md$/);
  if (m && m[1] === m[2] && !/^(documents|assets|archive)$/.test(m[1])) return "project";
  return null;
}

// ───────────── text helpers (ports of the Python helpers) ─────────────

const cp = (s: string) => [...s].length;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stripFences = (t: string) => t.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "");

/** The body of a "## <title>" section, to the next "## " heading, or null when the page has none. */
export function section(text: string, title: string): string | null {
  const m = stripFences(text).match(new RegExp(`^## ${esc(title)}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m"));
  return m ? m[1] : null;
}
const STAMP = /^_Updated\b[^\n]*_\s*$/gm;
const statusText = (body: string) => body.replace(STAMP, "").split("\n").map(l => l.trimEnd()).filter(l => l.trim()).join("\n");
const topBullets = (body: string) => [...body.matchAll(/^[-*+][ \t]+(.*)$/gm)].map(m => m[1]);
const BULLET_LABEL = /^\*\*([^*]+?):?\*\*/;
const labelOf = (b: string) => b.match(BULLET_LABEL)?.[1].trim();

export function templateHeadings(template: string): string[] {
  return [...template.split("<!-- FORMAT")[0].matchAll(/^## (.+?)\s*$/gm)].map(m => m[1]).filter(h => !h.includes("{{"));
}
export function statusLabels(projectTemplate: string): string[] {
  const body = section(projectTemplate.split("<!-- FORMAT")[0], "Current Status") ?? "";
  return topBullets(body).map(labelOf).filter((x): x is string => !!x);
}

export function frontmatter(text: string): Record<string, string> | null {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  const out: Record<string, string> = {};
  for (const [, k, v] of m[1].matchAll(/^([A-Za-z_][\w-]*):[ \t]*(.*)$/gm)) out[k] = fmValue(v);
  return out;
}
function fmValue(v0: string): string {
  const v = v0.trim();
  const dq = v.match(/^"((?:[^"\\]|\\.)*)"(?:\s+#.*)?$/);
  if (dq) return dq[1].replace(/\\(.)/g, "$1");
  const sq = v.match(/^'((?:[^']|'')*)'(?:\s+#.*)?$/);
  if (sq) return sq[1].replace(/''/g, "'");
  if (v.startsWith("#")) return "";
  return v.replace(/\s+#(?:\s.*)?$/, "").trim().replace(/^["']|["']$/g, "");
}

// ───────────── YAML frontmatter validity (no YAML package; stricter than YAML in corners Harold never writes) ─────────────

const DQ_ESC = new Set([..."0abt\tnvfre \"/\\N_LPxuU"]);
function dqEnd(v: string, i: number): number | string {
  let j = i + 1;
  while (j < v.length) {
    const c = v[j];
    if (c === "\\") {
      if (j + 1 >= v.length) return "a backslash at the end of a quoted value";
      if (!DQ_ESC.has(v[j + 1])) return `"\\${v[j + 1]}" is not a YAML escape (write \\\\ for a backslash)`;
      j += 2; continue;
    }
    if (c === '"') return j + 1;
    j++;
  }
  return "a double quote is never closed";
}
function sqEnd(v: string, i: number): number | string {
  let j = i + 1;
  while (j < v.length) {
    if (v[j] === "'") { if (v[j + 1] === "'") { j += 2; continue; } return j + 1; }
    j++;
  }
  return "a single quote is never closed";
}
const restOk = (v: string, j: number) => v.slice(j).trim() === "" || /^\s+#/.test(v.slice(j));
function flowEnd(v: string, i: number): number | string {
  const stack: string[] = [];
  let j = i;
  while (j < v.length) {
    const c = v[j];
    if (c === "[" || c === "{") stack.push(c === "[" ? "]" : "}");
    else if (c === "]" || c === "}") {
      if (!stack.length || stack.pop() !== c) return `an unmatched "${c}"`;
      if (!stack.length) return j + 1;
    } else if (c === '"' && (j === 0 || " [{,".includes(v[j - 1]))) {
      const e = dqEnd(v, j); if (typeof e === "string") return e; j = e; continue;
    } else if (c === "'" && (j === 0 || " [{,".includes(v[j - 1]))) {
      const e = sqEnd(v, j); if (typeof e === "string") return e; j = e; continue;
    } else if (c === "#" && j > 0 && v[j - 1] === " ") return 'a "#" inside brackets starts a comment';
    j++;
  }
  return "a bracket is never closed";
}
function flowItemsProblem(inner: string): string | null {
  const items: string[] = [];
  let depth = 0, cur = "", q: string | null = null;
  for (const ch of inner) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if ((ch === '"' || ch === "'") && !cur.trim()) q = ch;
    if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") depth--;
    if (ch === "," && depth === 0) { items.push(cur); cur = ""; } else cur += ch;
  }
  items.push(cur);
  for (let i = 0; i < items.length; i++) {
    const it = items[i].trim();
    if (!it && i < items.length - 1) return "an empty item inside brackets";
    if (!it || it[0] === '"' || it[0] === "'") continue;
    if (it[0] === "[" || it[0] === "{") { const p = flowItemsProblem(it.slice(1, -1)); if (p) return p; continue; }
    if ("@`|>%*!&#:".includes(it[0])) return `an item inside brackets starts with "${it[0]}" unquoted`;
  }
  return null;
}
function scalarProblem(v0: string): string | null {
  const v = v0.trim();
  if (!v || v.startsWith("#")) return null;
  const c = v[0];
  if (c === '"') { const e = dqEnd(v, 0); if (typeof e === "string") return e; return restOk(v, e) ? null : "text after a closing quote"; }
  if (c === "'") { const e = sqEnd(v, 0); if (typeof e === "string") return e; return restOk(v, e) ? null : "text after a closing quote"; }
  if (c === "[" || c === "{") {
    if (v.startsWith("{{") || v.startsWith("{[")) return 'a "{{" is read as a mapping whose key is itself a mapping or list';
    const e = flowEnd(v, 0); if (typeof e === "string") return e;
    if (!restOk(v, e)) return "text after a closing bracket";
    return flowItemsProblem(v.slice(1, e - 1));
  }
  if ("@`]},".includes(c)) return `a value cannot start with "${c}" unquoted`;
  if (c === "*") return 'a value starting with "*" is read as an alias';
  if (c === "!" && v !== "!") return 'a value starting with "!" is read as a tag';
  if (c === "&") return 'a value starting with "&" is read as an anchor';
  if (c === "|" || c === ">") return /^[|>]([-+]?[1-9]?|[1-9][-+])(\s+#.*)?$/.test(v) ? null : `text after a block indicator "${c}"`;
  if (c === "%") return 'a value cannot start with "%" unquoted';
  if (/^[-?:](\s|$)/.test(v)) return `a value cannot start with "${c} " unquoted`;
  const body = v.split(/\s#/)[0].trimEnd();
  if (body.includes("\t")) return "a tab inside an unquoted value";
  if (/:(\s|$)/.test(body)) return 'an unquoted ": " (quote the value)';
  return null;
}
export function yamlFailure(text: string): string | null {
  const m = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!m) return null;
  const probs: string[] = [];
  m[1].split("\n").forEach((line, i) => {
    const n = i + 1;
    if (!line.trim() || line.trimStart().startsWith("#")) return;
    if (line[0] === " " || line[0] === "\t") {
      if (line[0] === "\t") { probs.push(`line ${n}: a tab indents it`); return; }
      const item = line.match(/^\s+-(\s+(.*))?$/);
      if (item) { const p = scalarProblem(item[2] || ""); if (p) probs.push(`line ${n}: ${p}`); }
      return;
    }
    const km = line.match(/^([^\s#'"[\]{},&*!|>%@`?:-][^:]*?|-[^\s:][^:]*?):(?:\s+(.*)|\s*)$/);
    if (!km) { probs.push(`line ${n}: not a "key: value" line`); return; }
    const p = scalarProblem(km[2] || "");
    if (p) probs.push(`line ${n} (${km[1]}): ${p}`);
  });
  return probs.length ? `frontmatter is not valid YAML: ${probs.slice(0, 3).join("; ")}${probs.length > 3 ? " …" : ""}` : null;
}

// ───────────── project page checks ─────────────

export function pageMeasure(text: string) {
  const st = section(text, "Current Status"), de = section(text, "Details");
  return {
    chars: cp(text), lines: text.split("\n").length - 1,
    statusChars: st === null ? null : cp(statusText(st)), statusBullets: st === null ? null : topBullets(st).length,
    detailsChars: de === null ? null : cp(de.trim()),
  };
}

export function pageSizeFindings(text: string, b: PageBudgets, labels: string[]): Finding[] {
  const out: Finding[] = [];
  const m = pageMeasure(text), st = section(text, "Current Status");
  const n = (x: number) => x.toLocaleString("en-US");
  if (st !== null) {
    const fix = "replace it whole with the seven short bullets; dated progress goes to History, deeper detail to Details or a file in documents/";
    if (m.statusChars! > b.status_hard_chars) out.push({ check: "page_status_hard", message: `Current Status is ${n(m.statusChars!)} characters, over the hard limit of ${n(b.status_hard_chars)} (budget about ${n(b.status_chars)}): ${fix}` });
    else if (m.statusChars! > b.status_warn_chars) out.push({ check: "page_status_size", message: `Current Status is ${n(m.statusChars!)} characters, over its limit of ${n(b.status_warn_chars)} (budget about ${n(b.status_chars)}): ${fix}` });
    const have = topBullets(st).map(labelOf).filter((x): x is string => !!x);
    const missing = labels.filter(w => !have.includes(w));
    if (m.statusBullets !== b.status_bullets) out.push({ check: "page_status_bullets", message: `Current Status has ${m.statusBullets} bullets, the format names exactly ${b.status_bullets}${missing.length ? ` (missing: ${missing.join(", ")})` : ""}` });
    else if (missing.length) out.push({ check: "page_status_bullets", message: `Current Status bullets missing: ${missing.join(", ")}` });
  }
  if (m.detailsChars !== null) {
    const fix = "move the deeper detail to a file in the project's documents/ folder, summarised and linked from Details";
    if (m.detailsChars > b.details_hard_chars) out.push({ check: "page_details_hard", message: `Details is ${n(m.detailsChars)} characters, over the hard limit of ${n(b.details_hard_chars)} (budget ${n(b.details_chars)}): ${fix}` });
    else if (m.detailsChars > b.details_chars) out.push({ check: "page_details_size", message: `Details is ${n(m.detailsChars)} characters, budget ${n(b.details_chars)}: ${fix}` });
  }
  const fixPage = "rewrite it to the format (the old text goes word for word to the project folder's archive/, linked under History)";
  if (m.chars > b.page_hard_chars) out.push({ check: "page_hard", message: `page is ${n(m.chars)} characters, over the hard limit of ${n(b.page_hard_chars)} (budget ${n(b.page_chars)}): ${fixPage}` });
  else if (m.chars > b.page_chars) out.push({ check: "page_size", message: `page is ${n(m.chars)} characters, budget ${n(b.page_chars)}: ${fixPage}` });
  return out;
}

const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
const DATED = new RegExp(`\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2} ${MON}(?!\\w)|\\b${MON} \\d{1,2}\\b`);
const PROGRESS = /^(?:\*\*)?(?:Decided|Merged|Shipped|Released|Deployed|Launched|Agreed|Approved|Completed|Finished|Fixed|Added|Built)\b/i;

/** Current Status grown by appending instead of being replaced whole, judged against the page as it was. */
export function appendedStatus(old: string, now: string, b: PageBudgets, labels: string[]): Finding[] {
  const ns = section(now, "Current Status"), os = section(old, "Current Status");
  if (ns === null || os === null || statusText(ns) === statusText(os)) return [];
  const named = new Set(labels), why: string[] = [];
  const n = topBullets(ns).length;
  if (n > b.status_bullets) why.push(`${n} bullets, not ${b.status_bullets}`);
  const stamps = ns.match(STAMP) ?? [];
  if (stamps.length > 1 || /^#{3,} /m.test(ns) || (now.match(/^## Current Status\s*$/gm) ?? []).length > 1) why.push("a second status block");
  const dated: string[] = [];
  for (const [, x] of ns.matchAll(/^\s*[-*+][ \t]+(.*)$/gm)) {
    const lab = labelOf(x);
    if (lab && named.has(lab)) continue;
    if (DATED.test(x) || PROGRESS.test(x)) dated.push(x.trim().slice(0, 40));
  }
  if (dated.length) why.push(`dated progress bullets (${dated.slice(0, 3).map(d => `"${d}"`).join("; ")})`);
  const sd = (t: string) => t.match(/_Updated\s+(\d{4}-\d{2}-\d{2})/)?.[1];
  const sfull = (t: string) => t.match(/_Updated\s+(\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)/)?.[1];
  const newD = sd(ns), newF = sfull(ns), oldF = sfull(os);
  const lu = (frontmatter(now)?.last_updated ?? "").slice(0, 10);
  if (!stamps.length) why.push('no "_Updated" stamp');
  else if (newF && oldF && newF === oldF) why.push(`the "_Updated" stamp was left at ${newF}; write a fresh one with the time, like "_Updated 2026-12-17 14:05 UTC by <who>_", so a second update on the same day is told apart`);
  else if (newD && /^\d{4}-\d{2}-\d{2}$/.test(lu) && newD < lu) why.push(`the "_Updated" stamp (${newD}) is older than the page's last change (${lu})`);
  if (!why.length) return [];
  return [{ check: "page_appended", message: `Current Status appended to, not replaced (${why.join("; ")}): replace the section whole with the format's seven bullets and a fresh "_Updated" stamp, and move dated progress to the day's History line` }];
}

const HISTORY_DAY = /^[-*+]\s+\*\*([^*]+)\*\*/;
function bodyLines(text: string): string[] {
  let t = text.replace(/^---\n[\s\S]*?\n---\n/, "");
  t = t.replace(/^## Current Status[ \t]*\n[\s\S]*?(?=^## |(?![\s\S]))/m, "");
  return t.split("\n").map(l => l.trim());
}
const bigrams = (s: string) => { const m = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) ?? 0) + 1); } return m; };
/** Stand-in for difflib's similarity ratio (Dice coefficient on character pairs). */
export function similar(a: string, b: string): number {
  if (a === b) return 1;
  const A = bigrams(a), B = bigrams(b);
  let hit = 0, total = 0;
  for (const v of A.values()) total += v;
  for (const v of B.values()) total += v;
  for (const [g, v] of A) hit += Math.min(v, B.get(g) ?? 0);
  return total ? (2 * hit) / total : 0;
}

/** Lines cut from a project page (outside Current Status), which are not in its archive/documents. Pure part: the cut lines. */
export function cutLines(old: string, now: string): string[] {
  const nowLines = bodyLines(now), oldLines = bodyLines(old);
  const nowSet = new Set(nowLines), oldSet = new Set(oldLines);
  const days = new Set(nowLines.map(l => l.match(HISTORY_DAY)?.[1].trim()).filter((d): d is string => !!d));
  let cut = oldLines.filter(l => {
    if (l.length < 4 || nowSet.has(l) || /^(#+ .*|[-*_=|: ]+)$/.test(l)) return false;
    const day = l.match(HISTORY_DAY)?.[1].trim();
    return !(day && days.has(day));
  });
  // A line edited in place (a fact fixed, a name changed, a link added) is revised, not cut.
  const added = nowLines.filter(l => !oldSet.has(l));
  cut = cut.filter(l => !added.some(a => a.includes(l) || similar(l, a) >= 0.6));
  return [...new Set(cut)];
}

export function lostLines(cut: string[], pool: string): string[] {
  const norm = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");
  return cut.filter(l => !pool.includes(norm(l)));
}

export function archiveFinding(rel: string, lost: string[]): Finding[] {
  if (!lost.length) return [];
  const folder = rel.slice(0, rel.lastIndexOf("/")), page = rel.slice(rel.lastIndexOf("/") + 1).replace(/\.md$/, "");
  const shown = lost.slice(0, 4).map(l => `"${l.slice(0, 70)}${l.length > 70 ? "…" : ""}"`).join("; ");
  return [{ check: "page_archive_first", message: `lines removed with no archive copy (${lost.length}): ${shown}${lost.length > 4 ? ` (+${lost.length - 4} more)` : ""}: write each word for word to ${folder}/archive/${page} YYYY-MM.md first (linked under History), or into the document in ${folder}/documents/ it now belongs to, then write this page again` }];
}

/** The Current Status stamp in the format's form, "_Updated YYYY-MM-DD HH:MM UTC by <who>_", exactly once. */
const STAMP_FORM = /^_Updated \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC by \S[^_\n]*_$/;
export function stampFindings(text: string): Finding[] {
  const st = section(text, "Current Status");
  if (st === null) return [];
  const stamps = st.split("\n").map(l => l.trim()).filter(l => /^_Updated\b/.test(l));
  if (!stamps.length) return [{ check: "page_status_stamp", message: 'Current Status has no "_Updated" stamp: write one as "_Updated YYYY-MM-DD HH:MM UTC by <who>_" above the seven bullets' }];
  if (stamps.length > 1) return [{ check: "page_status_stamp", message: `Current Status has ${stamps.length} "_Updated" stamps: keep one, the newest, as "_Updated YYYY-MM-DD HH:MM UTC by <who>_"` }];
  if (!STAMP_FORM.test(stamps[0])) return [{ check: "page_status_stamp", message: `the stamp "${stamps[0].slice(0, 60)}" is not in the format's form "_Updated YYYY-MM-DD HH:MM UTC by <who>_"` }];
  return [];
}

// ───────────── "Waiting on the owner" ─────────────

export interface TaskInfo { status: string }
export type TaskLookup = (refs: string[]) => Promise<Map<string, TaskInfo | "archived">>;
const TASK_OPEN = ["open", "in progress"];

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The page's "Waiting on <who>" bullet: "Waiting on the operator" (the starter's format), "the owner" or the owner's
 *  name (owner.ts waitingOnNames). */
function waitingLine(text: string, names: string[]): { label: string; value: string } | null {
  const re = new RegExp(`^\\s*[-*]\\s+\\*\\*Waiting on (${names.map(escRe).join("|")}):?\\*\\*:?\\s*(.+)$`, "mi");
  const m = text.match(re);
  return m ? { label: `Waiting on ${m[1]}`, value: m[2] } : null;
}

export function waitingItems(text: string, names: string[] = waitingOnNames()): string[] | null {
  const line = waitingLine(text, names);
  if (!line) return null;
  const val = line.value.trim();
  if (new RegExp(`^(?:(?:${NOTHING_WORDS})(?![\\p{L}\\p{N}])|no\\b|n\\/a|—|-|\\.)`, "iu").test(val)) return null;
  return val.split(/;\s+|\s\(\d\)\s/).map(x => x.trim()).filter(x => x.length >= 3);
}

export async function waitingFindings(text: string, lookup: TaskLookup, names: string[] = waitingOnNames()): Promise<Finding[]> {
  const items = waitingItems(text, names);
  const label = waitingLine(text, names)?.label ?? `Waiting on ${names[names.length - 1] ?? "the owner"}`;
  if (!items) return [];
  const refsOf = (item: string) => [...new Set((item.match(/\bH-\d+\b/gi) ?? []).map(r => r.toUpperCase()))];
  const all = [...new Set(items.flatMap(refsOf))];
  const known = all.length ? await lookup(all) : new Map<string, TaskInfo | "archived">();
  const bad: string[] = [];
  for (const item of items) {
    const short = `"${item.slice(0, 60)}${item.length > 60 ? "…" : ""}"`;
    const refs = refsOf(item);
    if (!refs.length) { bad.push(`${short} names no task`); continue; }
    const wrong = refs.filter(r => { const t = known.get(r); return !t || t === "archived" || !TASK_OPEN.includes(t.status); });
    if (wrong.length) bad.push(`${short} names ${wrong.map(r => { const t = known.get(r); return !t ? `${r}, which does not exist` : t === "archived" ? `${r}, which is archived` : `${r}, which is ${t.status || "not open"}`; }).join(" and ")}`);
  }
  if (!bad.length) return [];
  return [{ check: "waiting_task", message: `"${label}" without an open task: ${bad.slice(0, 3).join("; ")}${bad.length > 3 ? ` (+${bad.length - 3} more)` : ""} (each item must name its open task, e.g. "the vendor choice (H-123, asked 9 Dec)"; create the task card in tasks/ first, then name it)` }];
}

// ───────────── AI attribution in the commit message ─────────────

const AI_LINE = /^\s*co-authored-by:.*\b(claude|anthropic)\b|claude\.ai\/code|generated with .*\bclaude\b|^\s*claude-session:/i;
export function attributionFindings(message: string | undefined): Finding[] {
  if (!message) return [];
  const hit = message.split("\n").find(l => AI_LINE.test(l));
  return hit ? [{ check: "ai_attribution", message: `the commit message carries AI attribution ("${hit.trim().slice(0, 60)}"): Harold never records it in commits; remove that line from the message and write again` }] : [];
}

// ───────────── the check that runs on a write ─────────────

export interface WriteInput { path: string; text: string; message?: string; type?: RecordType }

/** The same checks on a tasks/ or daily/ record (and every record type): frontmatter present and valid, no copied FORMAT block. */
function commonFindings(text: string, type?: RecordType): Finding[] {
  const out: Finding[] = [];
  if (!text.startsWith("---\n") && type !== "role") out.push({ check: "format_frontmatter", message: "no frontmatter: the record must start with a --- block of fields, as the template in formats/ shows" });
  const yf = text.startsWith("---\n") ? yamlFailure(text) : null;
  if (yf) out.push({ check: "format_yaml", message: `${yf}: quote any value that contains ": " or starts with a bracket or quote` });
  if (/^#{2,3} Heartbeat /m.test(text)) out.push({ check: "format_heartbeat", message: 'leftover "Heartbeat" section: Current Status and History replaced heartbeats; fold it into them' });
  if (text.includes("<!-- FORMAT")) out.push({ check: "format_block", message: "FORMAT block copied into the record: copy only the skeleton above the FORMAT comment, never the comment itself" });
  return out;
}

async function readOrNull(repo: HaroldRepo, path: string): Promise<string | null> {
  try { const f = await repo.get(path); return f && f.kind === "file" ? f.text : null; }
  catch (e) { if (e instanceof GithubError && e.status === 404) return null; throw e; }
}

/** Every text file under a project's archive/ and documents/ folders, plus the old archive/projects/<Name>* files, joined with whitespace collapsed. */
export async function archivePool(repo: HaroldRepo, rel: string): Promise<string> {
  const folder = rel.slice(0, rel.lastIndexOf("/")), stem = rel.slice(rel.lastIndexOf("/") + 1).replace(/\.md$/, "").toLowerCase();
  const texts: string[] = [];
  let budget = 40; // folders visited
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (budget-- <= 0) return;
    const [files, listing] = await Promise.all([repo.folderTexts(dir), depth < 3 ? repo.get(dir).catch(() => null) : Promise.resolve(null)]);
    for (const f of files ?? []) if (f.text !== null && f.text.length <= 4_000_000) texts.push(f.text);
    if (listing && listing.kind === "dir") await Promise.all(listing.entries.filter(e => e.type === "dir").map(e => walk(e.path, depth + 1)));
  };
  const keys = [stem, stem.replace(/ /g, "-"), stem.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")];
  await Promise.all([
    walk(`${folder}/documents`, 0), walk(`${folder}/archive`, 0),
    repo.folderTexts("archive/projects").then(fs => { for (const f of fs ?? []) if (f.text !== null && keys.some(k => f.name.toLowerCase().startsWith(k))) texts.push(f.text); }),
  ]);
  return texts.map(t => t.split(/\s+/).filter(Boolean).join(" ")).join(" ");
}

/** Open and archived task cards by H-ref, read from tasks/ and archive/tasks/ (one call each). */
export function taskLookup(repo: HaroldRepo): TaskLookup {
  return async refs => {
    const want = new Set(refs), found = new Map<string, TaskInfo | "archived">();
    const [live, archived] = await Promise.all([repo.folderTexts("tasks"), repo.folderTexts("archive/tasks")]);
    for (const f of live ?? []) {
      const fm = f.text ? frontmatter(f.text) : null;
      const id = (fm?.id ?? "").toUpperCase();
      if (want.has(id)) found.set(id, { status: normTaskStatus(fm?.status ?? "") });
    }
    for (const f of archived ?? []) {
      const id = ((f.text ? frontmatter(f.text)?.id : "") ?? "").toUpperCase();
      if (want.has(id) && !found.has(id)) found.set(id, "archived");
    }
    return found;
  };
}

/** A task card's id (H-n) must belong to no other card in tasks/ or archive/tasks/: a number picked by hand from a stale list
 *  would otherwise give two cards one id. Empty when the text is not a task card with an id, or the id is free. */
export async function taskIdFindings(repo: HaroldRepo, path: string, text: string): Promise<Finding[]> {
  const id = (frontmatter(text)?.id ?? "").trim().toUpperCase();
  if (!/^H-\d+$/.test(id)) return [];
  const [live, archived] = await Promise.all([repo.folderTexts("tasks"), repo.folderTexts("archive/tasks")]);
  const clash: string[] = [];
  for (const [dir, list] of [["tasks", live], ["archive/tasks", archived]] as const)
    for (const f of list ?? []) if (`${dir}/${f.name}` !== path && f.text && (frontmatter(f.text)?.id ?? "").trim().toUpperCase() === id) clash.push(`${dir}/${f.name}`);
  if (!clash.length) return [];
  return [{ check: "format_task_id", message: `task id ${id} is already used by ${clash.join(" and ")}: every task has its own number. Use task_create (the server assigns the next free number), or pick a number above the highest one in tasks/ and archive/tasks/` }];
}

/** strictDesk: an open desk question missing its body lines is refused (task_create, task_update) rather than warned about. */
export async function runFilingChecks(repo: HaroldRepo, w: WriteInput, now?: { lookup?: TaskLookup; uniqueTaskId?: boolean; strictDesk?: boolean }): Promise<FilingResult> {
  const findings: Finding[] = [...attributionFindings(w.message)];
  const type = w.type ?? recordType(w.path);
  const blocks: Finding[] = [], warnings: Finding[] = [];
  const split = (fs: Finding[], rules?: Rules) => {
    for (const f of fs) (f.check === "ai_attribution" || f.check.startsWith("format_") || rules?.closeChecks[f.check] === "block" ? blocks : warnings).push(f);
  };
  if (w.path === "AGENTS.md") {
    const settings = await readOrNull(repo, "office/settings");
    const budget = Number((settings ?? "").match(/^HAROLD_AGENTS_BUDGET="?(\d+)"?/m)?.[1]) || 13000;
    if (cp(w.text) > budget) warnings.push({ check: "agents_budget", message: `AGENTS.md is ${cp(w.text).toLocaleString("en-US")} characters, over its budget of ${budget.toLocaleString("en-US")}: move detail into the playbook or role that owns it` });
  }
  if (isMemoPath(w.path)) findings.push(...memoFindings(w.path, w.text));
  if (w.path === "office/projects.md") findings.push(...mapStatusFindings(w.text));
  if (!type) { split(findings); return { blocks, warnings }; }

  findings.push(...commonFindings(w.text, type));
  if (type === "task" && now?.uniqueTaskId) findings.push(...await taskIdFindings(repo, w.path, w.text));
  if (type === "task") {
    findings.push(...deskAnswerFindings(w.text), ...orgTaskFindings(w.text, await readOrNull(repo, "office/projects.md")));
    findings.push(...deskQuestionFindings(w.text).map(f => (now?.strictDesk ? { ...f, check: "format_desk_question" } : f)));
  }
  let rules: Rules | undefined;
  const tpl = TEMPLATE[type];
  if (tpl) {
    const [template, projectTemplate, housekeeping] = await Promise.all([
      readOrNull(repo, `formats/${tpl}.md`),
      type === "project" ? readOrNull(repo, "formats/project.md") : Promise.resolve(null),
      type === "project" ? readOrNull(repo, "tools/jobs/housekeeping.json") : Promise.resolve(null),
    ]);
    if (template) {
      const want = templateHeadings(template);
      const have = [...stripFences(w.text).matchAll(/^## (.+?)\s*$/gm)].map(m => m[1]);
      const missing = want.filter(h => !have.includes(h));
      if (missing.length) findings.push({ check: "format_sections", message: `sections missing: ${missing.join(", ")} (a ${type} follows formats/${tpl}.md, in that order)` });
      const order = have.filter(h => want.includes(h));
      if (JSON.stringify(order) !== JSON.stringify(want.filter(h => have.includes(h)))) findings.push({ check: "format_sections", message: `sections out of order: ${order.join(" / ")} (the order in formats/${tpl}.md is ${want.join(" / ")})` });
      const extra = have.filter(h => !want.includes(h) && !(OPTIONAL_SECTIONS[type] ?? []).includes(h));
      if (extra.length) warnings.push({ check: "extra_sections", message: `extra sections: ${extra.join(", ")}` });
    }
    if (type === "playbook") findings.push(...playbookFindings(w.path, w.text));
    if (type === "role" && !/^# Role: \S/m.test(w.text)) warnings.push({ check: "role_title", message: 'the title should read "# Role: <Title>" (formats/role.md)' });
    rules = parseRules(housekeeping);
    const lines = (w.text.match(/\n/g) ?? []).length;
    const budget = type === "project" ? rules.budgets.lines : LINE_BUDGET[type];
    const prep = type === "meeting" ? (w.text.match(/^## Prep\s*$[\s\S]*?(?=^## |(?![\s\S]))/m)?.[0].split("\n").length ?? 1) - 1 : 0;
    if (budget && lines - prep > budget) warnings.push({ check: "line_budget", message: `${lines - prep} lines, budget about ${budget}` });

    if (type === "project") {
      const labels = projectTemplate ? statusLabels(projectTemplate) : [];
      findings.push(...pageSizeFindings(w.text, rules.budgets, labels));
      const old = await readOrNull(repo, w.path);
      if (old !== null) {
        findings.push(...appendedStatus(old, w.text, rules.budgets, labels));
        const cut = cutLines(old, w.text);
        if (cut.length) findings.push(...archiveFinding(w.path, lostLines(cut, await archivePool(repo, w.path))));
      }
      if ((frontmatter(w.text)?.status ?? "").toLowerCase() !== "archived") {
        const lookup = now?.lookup ?? taskLookup(repo);
        findings.push(...await waitingFindings(w.text, lookup, waitingOnNames(await repoSettings(repo, parseSettings))));
        findings.push(...await closedRefFindings(w.text, lookup), ...nextStepFindings(w.text));
      }
    }
  }
  split(findings, rules);
  return { blocks, warnings };
}

/** A playbook is playbooks/<name>/SKILL.md: frontmatter `name` is the folder's name, `description` says what it does and when to use it. */
export function playbookFindings(path: string, text: string): Finding[] {
  const out: Finding[] = [], f = frontmatter(text) ?? {};
  const folder = path.split("/")[1];
  if (!f.name) out.push({ check: "format_frontmatter", message: `playbook frontmatter has no name: it must be "${folder}", the same as the playbook's folder (formats/playbook.md)` });
  else if (f.name !== folder) out.push({ check: "format_frontmatter", message: `playbook name "${f.name}" is not its folder's name "${folder}" (formats/playbook.md)` });
  if (!f.description?.trim()) out.push({ check: "format_frontmatter", message: 'playbook frontmatter has no description: one paragraph saying what it does, then "Use when ..." with the phrases that fire it (formats/playbook.md)' });
  const body = text.replace(/^---\n[\s\S]*?\n---\n?/, "");
  if (!/^# Playbook: \S/m.test(body)) out.push({ check: "playbook_title", message: 'the title should read "# Playbook: <Title>" (formats/playbook.md)' });
  if ((f.description ?? "").length > 600) out.push({ check: "playbook_description", message: `the description is ${(f.description ?? "").length} characters; keep it under about 600 so an agent can decide from it alone` });
  return out;
}

export function refusalMessage(path: string, blocks: Finding[]): string {
  return `Not written: ${path} does not meet Harold's filing rules (${blocks.length} problem${blocks.length === 1 ? "" : "s"}). Fix ${blocks.length === 1 ? "it" : "them"} and write again; nothing was saved.\n${blocks.map((b, i) => `${i + 1}. ${b.message}`).join("\n")}`;
}
