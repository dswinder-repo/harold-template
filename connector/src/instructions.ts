// Server instructions: what the client's model is told at `initialize`, and kept in its context on every turn (Claude
// Code keeps them through compaction, while tool descriptions can be deferred out of context). So they carry the one
// thing that must be noticed on every turn: the live list of playbooks, each with when to use it.
//
// The first 512 characters stand on their own (some clients show only that much): what Harold is, and to call the
// start tool first. The base text is short because the tool descriptions carry the detail of each tool; the
// playbooks block is built per `initialize` from the repository (see playbookNote), and the whole stays under
// INSTRUCTIONS_MAX_CHARS. If the repository can't be read, the base text goes out alone (STATIC_INSTRUCTIONS).

import type { HaroldRepo } from "./github.js";
import { readPlaybooks, type Playbook } from "./orientation.js";
import { personalize, repoSettings } from "./owner.js";
import { parseSettings, type Settings } from "./cards.js";

export const START_TOOL = "harold_start_here";

/** Hard ceiling for the whole text, base plus playbooks. Claude Code keeps only about the first 4,096 characters of a
 *  server's instructions and cuts the rest (measured 17 Dec 2026), so the whole text stays under that with room to spare. */
export const INSTRUCTIONS_MAX_CHARS = 4_000;
/** What a playbook's line may run to, before the whole-text ceiling squeezes it further. */
export const PLAYBOOK_LINE_MAX = 190;

/** Written about "the owner"; buildInstructions puts the owner's name in when office/settings or the About Me page gives it. */
const BASE = `This is Harold: the owner's second brain and chief of staff, a private repository of their people, companies, tasks, projects, research and notes, with the roles and playbooks that say how their work is done. At the start of every conversation, before anything else, call harold_start_here: it loads who the owner is, their projects and how they work. Check Harold before answering anything about their work, and save every decision, promise and outcome before you finish.

How to work with it:
- Call harold_start_here before anything else in every conversation, even for a quick or personal request: it holds who the owner is (family included), the project map and how they work. Call it again after a long gap or a compaction, and never answer from memory.
- On every request, check the Playbooks below. When one fits, even if the owner did not name it, file_read playbooks/<name>/SKILL.md and follow it exactly. Roles are in roles/<name>.md. A project's page is named in the map; read it before working on the project.
- Tell the owner in one plain line what you saved, as a chief of staff texts the person they work for: short, plain, no file paths or machinery.
- Last step of a turn: harold_check, then fix what it lists.

Tools (each description has the detail): file_list, file_read, file_read_many, file_write, file_remove; harold_search, harold_related, harold_where, harold_status, task_list, task_create, task_update, log_contact, harold_check, desk_snapshot; memo_send, waiting_mail; record_edit, file_download, file_upload, file_promote. Every one takes an optional ref (branch).

Writing: pass the sha from file_read to file_write; omit it to create. A write is checked against Harold's filing rules (formats/) and refused with code "filing" and a numbered fix list; nothing is saved, so fix and write again. On "conflict", re-read, re-apply and retry once. Writes are limited to the folders tasks, people, companies, projects, meetings, office, research, daily, roles, playbooks, formats and archive, and the file AGENTS.md. Error codes: conflict, not_found, forbidden, invalid, secret, too_large, binary, filing.`;

/** The base text with no playbook list: what goes out when the repository can't be read. */
export const STATIC_INSTRUCTIONS = BASE;
/** Kept for callers that want the static text. */
export const INSTRUCTIONS = STATIC_INSTRUCTIONS;

const PLAYBOOKS_HEAD = "\n\nPlaybooks (name: when to use it; file_read playbooks/<name>/SKILL.md and follow it exactly):";

/** Split at top-level commas and semicolons (not inside parentheses or brackets). */
function clauses(s: string): string[] {
  const out: string[] = []; let depth = 0, cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[") depth++;
    else if ((c === ")" || c === "]") && depth > 0) depth--;
    if (depth === 0 && (c === "," || c === ";") && s[i + 1] === " ") { out.push(cur); cur = ""; i++; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
}

/** Fit `s` into `max` characters by dropping whole clauses: first those without anything the owner says (a quoted phrase),
 *  from the end, then quoted ones from the end; the first clause always stays. A dropped clause leaves "…". */
function fitClauses(s: string, max: number): string {
  if (s.length <= max) return s;
  const parts = clauses(s).map((text, i) => ({ text, i, keep: true }));
  const spoken = (t: string) => /(^|[\s(])'[^']+'|\bsays\b/.test(t);
  const render = () => {
    let out = "", gap = false;
    for (const p of parts) {
      if (!p.keep) { gap = true; continue; }
      out += out ? (gap ? ", …, " : ", ") + p.text : p.text; gap = false;
    }
    return gap ? `${out}…` : out;
  };
  const order = [...parts.slice(1).filter(p => !spoken(p.text)).reverse(), ...parts.slice(1).filter(p => spoken(p.text)).reverse()];
  for (const p of order) { if (render().length <= max) break; p.keep = false; }
  const r = render();
  return r.length <= max ? r : `${r.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

/** The "when to use it" part of a playbook description: its "Use …" sentence (the trigger), without the purpose sentence
 *  that precedes it, long asides in parentheses dropped first if it is too long, then then whole clauses dropped (spoken triggers last). */
export function playbookTrigger(description: string, max = PLAYBOOK_LINE_MAX): string {
  const d = description.replace(/\s+/g, " ").trim();
  if (!d) return "(no description)";
  const sentences = d.match(/[^.!?]+(?:[.!?]+(?=\s+[A-Z`'"(]|$)|$)/g) ?? [d];
  // A sentence that starts "Use" is the trigger; "Always on", "Not when …", "Run it …" sentences that follow it qualify it.
  const i = sentences.findIndex(s => /^\s*use\b/i.test(s));
  let t = (i >= 0 ? sentences.slice(i).join("") : sentences[0]).trim();
  if (t.length > max) t = (i >= 0 ? sentences[i] : sentences[0]).trim();
  if (t.length > max) t = t.replace(/\s*\([^()]{25,}\)/g, "");
  t = t.replace(/^Use\s+/, "").replace(/\.$/, "");
  return fitClauses(t, max);
}

/** The playbooks block: one line each, cut so the whole text stays under INSTRUCTIONS_MAX_CHARS. */
export function playbookNote(playbooks: Playbook[], base = BASE): string {
  if (!playbooks.length) return "";
  const room = INSTRUCTIONS_MAX_CHARS - base.length - PLAYBOOKS_HEAD.length - 20;
  let max = PLAYBOOK_LINE_MAX;
  const render = () => playbooks.map(p => `\n- ${p.name}: ${playbookTrigger(p.description, max)}`).join("");
  let lines = render();
  while (lines.length > room && max > 40) { max -= 10; lines = render(); }
  return `${PLAYBOOKS_HEAD}${lines}`;
}

export function buildInstructions(playbooks: Playbook[], settings: Settings = {}): string {
  const base = personalize(BASE, settings);
  const text = base + playbookNote(playbooks, base);
  return text.length <= INSTRUCTIONS_MAX_CHARS ? text : base;
}

// ───────────── live, per initialize ─────────────

/** How long a built text is reused before the playbooks are read again. */
export const INSTRUCTIONS_TTL_MS = 60_000;
/** An initialize never waits longer than this for the repository; past it the static text goes out. */
export const INSTRUCTIONS_READ_TIMEOUT_MS = 4_000;

let cache: { key: string; at: number; text: string } | null = null;
let inflight: { key: string; p: Promise<string | null> } | null = null;

/** For tests. */
export function resetInstructionsCache(): void { cache = null; inflight = null; }

/** The instructions for one `initialize`: base text plus the live playbook list, cached briefly per repository and branch.
 *  Never throws: a failed or slow read gives STATIC_INSTRUCTIONS, and a failure is not cached. */
export async function liveInstructions(repo: HaroldRepo, now: () => number = Date.now): Promise<string> {
  const key = `${repo.repo}@${repo.branch}`;
  if (cache && cache.key === key && now() - cache.at < INSTRUCTIONS_TTL_MS) return cache.text;
  if (!inflight || inflight.key !== key) {
    const p = Promise.all([readPlaybooks(repo), repoSettings(repo, parseSettings)])
      .then(([r, settings]) => (r.playbooks.length ? buildInstructions(r.playbooks, settings) : null))
      .catch(() => null)
      .then(text => { if (text) cache = { key, at: now(), text }; return text; })
      .finally(() => { if (inflight?.p === p) inflight = null; });
    inflight = { key, p };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>(res => { timer = setTimeout(() => res(null), INSTRUCTIONS_READ_TIMEOUT_MS); });
  const text = await Promise.race([inflight.p, timeout]).finally(() => clearTimeout(timer));
  return text ?? STATIC_INSTRUCTIONS;
}
