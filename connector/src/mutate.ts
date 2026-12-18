// The three tools that write cards: task create and update, and contact logging.
// Each write is ONE commit made with a compare-and-swap on the branch (see HaroldRepo.commitAtHead): the commit is built on
// the exact head that was read, and GitHub refuses the branch update if anything else landed meanwhile, so the work is
// redone from the new head. That is what makes the next H-number safe under concurrent calls: two sessions can never both
// take H-n, because only one commit can follow a given head.

import {
  PRIORITIES, TASK_OPEN, TASK_STATUSES, normTaskStatus, addTimelineLine, cardDate, checkBlockedBy, findCard, fileName, fm, fmSet, inDir, loadProjects, nextTaskNumber, normName, normRef,
  readTaskCard, resolveTaskProject, slugTitle, stripLinks, validDue, yamlLink, yamlList, yamlText, archivedTaskCards, taskCards, linkList,
  type Files, type TaskCard,
} from "./cards.js";
import { runFilingChecks } from "./filing.js";
import { GithubError, type HaroldRepo } from "./github.js";
import { secretScan } from "./text.js";
import { isDeskQuestionCard } from "./desk.js";
import { parseSent } from "./memos.js";

export class Refused extends Error {
  constructor(public code: "invalid" | "not_found" | "secret" | "filing" | "conflict", message: string, public details?: Record<string, unknown>) { super(message); }
}

async function readDirs(repo: HaroldRepo, dirs: string[]): Promise<Files> {
  const files: Files = new Map();
  await Promise.all(dirs.map(async d => { for (const f of (await repo.folderTexts(d)) ?? []) if (f.text !== null) files.set(`${d}/${f.name}`, f.text); }));
  return files;
}
async function readOne(repo: HaroldRepo, files: Files, path: string) {
  const f = await repo.get(path).catch(() => null);
  if (f && f.kind === "file") files.set(path, f.text);
}
const notFastForward = (e: unknown) => e instanceof GithubError && (e.status === 409 || e.status === 422);
const MAX_TRIES = 6;
const pause = (n: number) => new Promise(r => setTimeout(r, Math.min(400, 25 * n * n) * (0.5 + Math.random())));

/** Run `attempt` against the branch head until its commit lands (a concurrent write sends it round again). */
async function atHead<T>(repo: HaroldRepo, what: string, attempt: (head: string, at: HaroldRepo) => Promise<T | "retry">): Promise<T> {
  for (let n = 1; n <= MAX_TRIES; n++) {
    const head = await repo.headSha();
    try {
      const r = await attempt(head, repo.withBranch(head));
      if (r !== "retry") return r;
    } catch (e) { if (!notFastForward(e)) throw e; }
    await pause(n);
  }
  throw new Refused("conflict", `${what}: the repository kept changing under this write after ${MAX_TRIES} tries; nothing was saved, call again`);
}

async function checkCard(repo: HaroldRepo, path: string, text: string, message: string) {
  const r = await runFilingChecks(repo, { path, text, message }, { strictDesk: true });
  if (r.blocks.length) throw new Refused("filing", `Not written: ${path} does not meet Harold's filing rules (${r.blocks.length}). ${r.blocks.map((b, i) => `${i + 1}. ${b.message}`).join(" ")}`, { problems: r.blocks.map(b => ({ check: b.check, message: b.message })) });
  return r.warnings.map(w => w.message);
}

// ───────────── tasks ─────────────

export interface NewTask { title: string; project: string; due?: string; urgency?: string; blocked_by?: string; description?: string; contact?: string; source?: string }

function taskPath(taken: Set<string>, title: string, ref: string, own?: string): string {
  const name = slugTitle(title);
  const clash = [...taken].some(f => f !== own && f.toLowerCase() === `${name}.md`.toLowerCase());
  return `tasks/${clash ? `${name} (${ref})` : name}.md`;
}

export async function createTask(repo: HaroldRepo, t: NewTask, today: string) {
  const title = (t.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) throw new Refused("invalid", "A task needs a title");
  if (secretScan(title) || secretScan(t.description ?? "")) throw new Refused("secret", "Refused: the title or description looks like it contains a key or secret. Tasks are committed to git; describe the task without credentials.");
  const urgency = (t.urgency ?? "medium").toLowerCase();
  if (!PRIORITIES.includes(urgency)) throw new Refused("invalid", `urgency must be one of ${PRIORITIES.join(", ")}`);
  if (t.due && !validDue(t.due)) throw new Refused("invalid", "due must be a real date as YYYY-MM-DD");
  if (!t.project?.trim()) throw new Refused("invalid", 'A task always belongs to a project: name one from the project map, or "global"');
  return atHead(repo, "task_create", async (head, at) => {
    const files = await readDirs(at, ["tasks", "archive/tasks", ...(t.contact ? ["people", "companies"] : [])]);
    await readOne(at, files, "office/projects.md");
    const pr = resolveTaskProject(loadProjects(files), t.project);
    if ("error" in pr) throw new Refused("invalid", pr.error);
    let contact = "";
    if (t.contact) { const c = findCard(files, t.contact); if ("error" in c) throw new Refused("invalid", `contact: ${c.error}`); contact = c.name; }
    const live = taskCards(files), archived = archivedTaskCards(files);
    let blockedBy = "";
    if (t.blocked_by) { const b = checkBlockedBy(live, t.blocked_by); if ("error" in b) throw new Refused("invalid", b.error); blockedBy = b.ref; }
    const dup = live.find(x => TASK_OPEN.includes(x.status) && x.title.toLowerCase() === title.toLowerCase() && x.project.toLowerCase() === pr.name.toLowerCase());
    if (dup) return { ref: dup.ref, existed: true, file: dup.file, title: dup.title, project: dup.project } as TaskResult;
    const ref = `H-${nextTaskNumber(live, archived)}`;
    const taken = new Set(inDir(files, "tasks").map(([p]) => p.slice(6)));
    const path = taskPath(taken, title, ref);
    const people = contact ? yamlLink(contact) : "";
    const text = `---\ntags: [task]\nid: ${ref}\ntitle: ${yamlText(title)}\nproject: ${yamlText(pr.name)}\ndue: ${t.due ?? ""}\nurgency: ${yamlText(urgency)}\nstatus: open\npeople: ${people}\nsource: ${yamlText(t.source ?? "")}\n${blockedBy ? `blocked_by: ${blockedBy}\n` : ""}created: ${today}\ncompleted:\n---\n# ${title}\n\n${(t.description ?? "").trim()}\n`;
    const message = `task: create ${ref} ${title}`.slice(0, 200);
    const warnings = await checkCard(at, path, text, message);
    const r = await repo.commitAtHead(head, [{ path, text }], message);
    return { ref, existed: false, file: path, title, project: pr.name, due: t.due || undefined, urgency, commit: r.commit, ...(warnings.length ? { warnings } : {}) } as TaskResult;
  });
}
export interface TaskResult { ref: string; existed: boolean; file: string; title: string; project: string; due?: string; urgency?: string; commit?: string; warnings?: string[] }

export interface TaskPatch { status?: string; title?: string; due?: string | null; urgency?: string; project?: string | null; blocked_by?: string | null; description?: string; answered_at?: string }
const STATUSES: readonly string[] = TASK_STATUSES;

export async function updateTask(repo: HaroldRepo, refIn: string, patch: TaskPatch, today: string) {
  const ref = normRef(refIn);
  if (!ref) throw new Refused("invalid", `"${refIn}" is not a task ref (H-<n>)`);
  if (!Object.values(patch).some(v => v !== undefined)) throw new Refused("invalid", "Nothing to update: give at least one of status, title, due, urgency, project, blocked_by, description, answered_at");
  const status = patch.status === undefined ? undefined : normTaskStatus(patch.status);
  if (status !== undefined && !STATUSES.includes(status)) throw new Refused("invalid", `status must be one of ${STATUSES.join(", ")}`);
  if (patch.title !== undefined && !patch.title.trim()) throw new Refused("invalid", "title cannot be empty");
  if (patch.urgency !== undefined && !PRIORITIES.includes(patch.urgency.toLowerCase())) throw new Refused("invalid", `urgency must be one of ${PRIORITIES.join(", ")}`);
  if (patch.due && !validDue(patch.due)) throw new Refused("invalid", "due must be YYYY-MM-DD, or empty to clear it");
  if (patch.answered_at !== undefined && !parseSent(patch.answered_at)) throw new Refused("invalid", `answered_at is "${patch.answered_at}": it must be an ISO UTC time such as 2026-12-18T09:30Z`);
  if (secretScan(patch.title ?? "") || secretScan(patch.description ?? "")) throw new Refused("secret", "Refused: the title or description looks like it contains a key or secret.");
  return atHead(repo, "task_update", async (head, at) => {
    const files = await readDirs(at, ["tasks"]);
    const live = taskCards(files), t = live.find(x => x.ref === ref);
    if (!t) throw new Refused("not_found", `no task ${ref} in tasks/`);
    let text = t.text;
    if (status !== undefined) { text = fmSet(text, "status", status); text = fmSet(text, "completed", status === "done" || status === "canceled" ? today : ""); }
    if (patch.title !== undefined) { const nt = patch.title.trim(); text = fmSet(text, "title", nt); text = text.replace(/^# .*$/m, () => `# ${nt}`); }
    if (patch.answered_at !== undefined) {
      if (!isDeskQuestionCard(text)) throw new Refused("invalid", `${ref} is not a desk question: answered_at goes on desk-question cards only`);
      text = fmSet(text, "answered_at", patch.answered_at.trim());
    }
    if (patch.due !== undefined) text = fmSet(text, "due", patch.due || "");
    if (patch.urgency !== undefined) text = fmSet(text, "urgency", patch.urgency.toLowerCase());
    if (patch.project !== undefined) {
      if (!patch.project) text = fmSet(text, "project", "");
      else { await readOne(at, files, "office/projects.md"); const pr = resolveTaskProject(loadProjects(files), patch.project); if ("error" in pr) throw new Refused("invalid", pr.error); text = fmSet(text, "project", pr.name); }
    }
    if (patch.blocked_by !== undefined) {
      if (!patch.blocked_by) text = fmSet(text, "blocked_by", "");
      else { const b = checkBlockedBy(live, patch.blocked_by, ref); if ("error" in b) throw new Refused("invalid", b.error); text = fmSet(text, "blocked_by", b.ref); }
    }
    if (patch.description !== undefined) {
      const m = text.match(/^---\r?\n[\s\S]*?\r?\n---/);
      const title = (text.match(/^# (.+)$/m) || [, t.title])[1];
      text = `${(m as RegExpMatchArray)[0]}\n# ${title}\n\n${patch.description.trim()}\n`;
    }
    const taken = new Set(inDir(files, "tasks").map(([p]) => p.slice(6)));
    const own = t.file.slice(6);
    const path = patch.title !== undefined ? taskPath(taken, patch.title.trim(), t.ref, own) : t.file;
    const after = readTaskCard(path, text) as TaskCard;
    const message = `task: ${status && status !== t.status ? `${ref} ${status}` : `update ${ref}`} ${after.title}`.slice(0, 200);
    const warnings = await checkCard(at, path, text, message);
    const changes: { path: string; text: string | null }[] = [{ path, text }];
    if (path !== t.file) changes.push({ path: t.file, text: null });
    const r = await repo.commitAtHead(head, changes, message);
    const stillBlocking = status === "done" || status === "canceled" ? live.filter(x => x.blockedBy === ref && TASK_OPEN.includes(x.status)).map(x => x.ref) : [];
    return {
      ref, title: after.title, status: after.status, due: after.due, urgency: after.priority, project: after.project, file: path, commit: r.commit, previous_status: t.status,
      ...(stillBlocking.length ? { still_blocked_by_this: stillBlocking, advice: `Clear blocked_by on ${stillBlocking.join(", ")} (this task no longer blocks them).` } : {}),
      ...(warnings.length ? { warnings } : {}),
    };
  });
}

// ───────────── contacts ─────────────

const INTERACTION_TYPES = ["call", "email", "meeting", "note", "linkedin", "other"];
const WARMTH = ["", "Cold", "Lukewarm", "Warm", "Hot"], CONTACT_STATUSES = ["active", "pending", "cold", "archived"], COMPANY_STATUSES = ["active", "watching", "dormant", "archived"];
const PERSON_ONLY = ["warmth", "priority", "email", "phone", "role", "region", "stage", "investor_type", "last_contact", "next_followup", "labels", "categories", "org", "company"];
const FIELD_KEYS = ["warmth", "status", "priority", "email", "phone", "location", "website", "role", "region", "stage", "investor_type", "last_contact", "next_followup"];

export type ContactPayload = Record<string, unknown>;
function newCardText(kind: "person" | "company", name: string, today: string, p: Record<string, string>): string {
  if (kind === "company") return `---\ntags: [company]\ntype: ${yamlText(p.category || p.type || "")}\nlocation: ${yamlText(p.location || "")}\nwebsite: ${yamlText(p.website || "")}\nstatus: ${yamlText(p.status || "active")}\nprojects:\nlast_updated: ${today}\n---\n# ${name}\n\n## Facts\n\n## Where Things Stand\n\n${p.notes || ""}\n\n## People\n\n## Timeline\n\n## Related\n`;
  const org = p.org || p.company, comp = org ? yamlLink(stripLinks(org)) : "";
  const who = (() => { const r = (p.role || "").trim(), loc = (p.location || "").trim(); const w = r ? `**${r}**${comp ? ` at ${comp}` : ""}` : comp ? `At ${comp}` : ""; const line = [w, loc].filter(Boolean).join(" · "); return line ? `${line}\n\n` : ""; })();
  return `---\ntags: [person]\ntype: ${yamlText(p.category || p.type || "")}\nlabels: []\ncompany: ${comp}\nrole: ${yamlText(p.role || "")}\nlocation: ${yamlText(p.location || "")}\nemail: ${yamlText(p.email || "")}\nphone: ${yamlText(p.phone || "")}\nwebsite: ${yamlText(p.website || "")}\nregion: ${yamlText(p.region || "")}\ninvestor_type: ${yamlText(p.investor_type || "")}\npriority: ${yamlText(p.priority || "")}\nwarmth: ${yamlText(p.warmth || "")}\nstatus: ${yamlText(p.status || "active")}\nlast_contact: ${cardDate(p.last_contact)}\nnext_followup: ${cardDate(p.next_followup)}\nstage: ${yamlText(p.stage || "")}\nprojects:\nlast_updated: ${today}\n---\n# ${name}\n\n${who}## Who They Are\n\n## Where Things Stand\n\n${p.notes || ""}\n\n## Timeline\n\n## Related\n`;
}

export async function logContact(repo: HaroldRepo, input: { contact: string; action?: string; kind?: "person" | "company"; payload?: ContactPayload }, today: string) {
  const action = input.action ?? "log_interaction", kind = input.kind, p = (input.payload ?? {}) as Record<string, any>;
  if (!input.contact?.trim()) throw new Refused("invalid", "A contact name is required");
  if (action === "crm_task") throw new Refused("invalid", "To make a task for a contact, use task_create with the contact field");
  if (action !== "log_interaction" && action !== "upsert_contact") throw new Refused("invalid", "action must be log_interaction or upsert_contact");
  if (secretScan(JSON.stringify(p))) throw new Refused("secret", "Refused: the payload looks like it contains a key or secret.");
  return atHead(repo, "log_contact", async (head, at) => {
    const files = await readDirs(at, ["people", "companies"]);
    const found = findCard(files, input.contact, kind);
    if (action === "log_interaction") {
      if ("error" in found) throw new Refused("not_found", found.error);
      const subject = String(p.subject ?? "").trim();
      if (!subject) throw new Refused("invalid", "log_interaction needs payload.subject");
      if (p.type !== undefined && !INTERACTION_TYPES.includes(p.type)) throw new Refused("invalid", `type "${p.type}" is not one of: ${INTERACTION_TYPES.join(", ")}`);
      const ms = p.occurred_at ? (Date.parse(p.occurred_at) || Date.parse(`${p.occurred_at}T00:00:00Z`)) : NaN;
      const when = p.occurred_at ? (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : "") : today;
      if (!validDue(when)) throw new Refused("invalid", `unreadable date "${p.occurred_at}"`);
      let text = files.get(found.path) as string;
      const line = `- **${when}** — ${subject}${p.type && p.type !== "note" ? ` (${p.type})` : ""}`;
      if (text.includes(line)) return { logged: false, card: found.path, note: `already on ${found.name}'s Timeline: ${line.slice(2)}; nothing written` };
      text = addTimelineLine(text, line, when);
      const company = found.kind === "company", cur = cardDate(fm(text).last_contact);
      if (!company && (!cur || when > cur)) text = fmSet(text, "last_contact", when);
      text = fmSet(text, "last_updated", today);
      const message = `contact: log ${found.name} ${when}`;
      const warnings = await checkCard(at, found.path, text, message).catch(() => [] as string[]);
      const r = await repo.commitAtHead(head, [{ path: found.path, text }], message);
      return { logged: true, card: found.path, timeline_line: line.slice(2), ...(company ? {} : { last_contact: cardDate(fm(text).last_contact) }), commit: r.commit, ...(warnings.length ? { warnings } : {}) };
    }
    // upsert_contact
    const q: Record<string, any> = { ...p };
    for (const [a, b] of [["company", "org"], ["type", "category"]]) if (q[a] !== undefined && q[b] === undefined) q[b] = q[a];
    if (q.warmth !== undefined && !WARMTH.includes(q.warmth)) throw new Refused("invalid", `warmth "${q.warmth}" is not one of: ${WARMTH.map(a => a || "(blank)").join(", ")}`);
    if (q.priority !== undefined && q.priority !== "" && !PRIORITIES.includes(q.priority)) throw new Refused("invalid", `priority "${q.priority}" is not one of: ${PRIORITIES.join(", ")}`);
    for (const k of ["last_contact", "next_followup"]) if (q[k] && !validDue(cardDate(q[k]))) throw new Refused("invalid", `${k} must be YYYY-MM-DD`);
    if ("error" in found && !/^no person or company card/.test(found.error)) throw new Refused("invalid", found.error);
    const isCompany = ("error" in found ? kind : found.kind) === "company";
    const statuses = isCompany ? COMPANY_STATUSES : CONTACT_STATUSES;
    if (q.status !== undefined && !statuses.includes(q.status)) throw new Refused("invalid", `status "${q.status}" is not one of: ${statuses.join(", ")}${isCompany ? " (a company card)" : ""}`);
    if (isCompany) { const bad = Object.keys(q).filter(k => q[k] !== undefined && q[k] !== "" && PERSON_ONLY.includes(k)); if (bad.length) throw new Refused("invalid", `a company card has no ${bad.join(", ")}`); }
    if ("error" in found) {
      const k = kind ?? "person", fname = fileName(input.contact);
      if (!fname) throw new Refused("invalid", `"${input.contact}" cannot be a file name`);
      const path = `${k === "person" ? "people" : "companies"}/${fname}.md`;
      const text = newCardText(k, input.contact.trim(), today, q);
      const message = `contact: create ${k} ${input.contact.trim()}`;
      const warnings = await checkCard(at, path, text, message);
      const r = await repo.commitAtHead(head, [{ path, text }], message);
      return { created: true, card: path, commit: r.commit, ...(warnings.length ? { warnings } : {}) };
    }
    let text = files.get(found.path) as string; const changed: string[] = [];
    for (const k of FIELD_KEYS) if (q[k] !== undefined) { text = fmSet(text, k, k.endsWith("_contact") || k === "next_followup" ? cardDate(q[k]) : q[k]); changed.push(k); }
    if (q.category !== undefined) { text = fmSet(text, "type", q.category); changed.push("type"); }
    if (q.org !== undefined && found.kind === "person") { text = fmSet(text, "company", q.org ? { raw: yamlLink(stripLinks(q.org)) } : ""); changed.push("company"); }
    const lab = q.categories !== undefined ? q.categories : q.labels;
    if (lab !== undefined) { text = fmSet(text, "labels", { raw: yamlList((Array.isArray(lab) ? lab : String(lab).split(",")).map((x: unknown) => String(x).trim()).filter(Boolean)) }); changed.push("labels"); }
    if (!changed.length) return { created: false, card: found.path, changed: [], note: "nothing to change" };
    text = fmSet(text, "last_updated", today);
    const message = `contact: update ${found.name}`;
    const warnings = await checkCard(at, found.path, text, message).catch(() => [] as string[]);
    const r = await repo.commitAtHead(head, [{ path: found.path, text }], message);
    return { created: false, card: found.path, changed, commit: r.commit, ...(warnings.length ? { warnings } : {}) };
  });
}
void normName; void linkList;
