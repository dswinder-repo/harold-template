// The desk's mail. memo_send is the only way the desk writes a memo (it never holds file_write): it creates one file in
// office/memos/<recipient>/ and nothing else. waiting_mail tells a recipient what is waiting for it: unhandled memos, and
// desk-question cards whose answer (answered_at, set by the desk through task_update) is newer than what the manager last
// saw (answer_seen, set by the manager with an ordinary file_write of the card). Both stay owner-neutral: `from` is the
// configured operator's name when one is set, else "owner".

import { fm, loadProjects, parseSettings, taskCards, type Files, type Project } from "./cards.js";
import { GithubError, type HaroldRepo } from "./github.js";
import { isDeskQuestionCard } from "./desk.js";
import { COS_INBOX, MEMOS_DIR, isMemoPath, memoFindings, memosIn, parseSent, slugOf } from "./memos.js";
import { ownerName, repoSettings } from "./owner.js";
import { getSnapshot } from "./snapshot.js";
import { secretScan } from "./text.js";
import { FileToolError } from "./toolkit.js";

export const MEMO_TITLE_MAX = 80;
export const MEMO_BODY_MAX = 20_000;

/** The ISO UTC minute form memos and desk answers use. */
export const isoMinute = (d: Date) => `${d.toISOString().slice(0, 16)}Z`;

/** A title safe for a file name: no path separators, reserved characters, control characters or leading dots; spaces
 *  collapsed; at most MEMO_TITLE_MAX characters, cut at a word where it can be. "" when nothing usable is left. */
export function memoTitle(raw: string): string {
  let t = raw.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\\/:*?"<>|#[\]^`{}]/g, " ").replace(/\s+/g, " ").trim().replace(/^[.\s-]+/, "").replace(/[.\s]+$/, "");
  if ([...t].length > MEMO_TITLE_MAX) {
    const cut = [...t].slice(0, MEMO_TITLE_MAX).join("");
    const sp = cut.lastIndexOf(" ");
    t = (sp > MEMO_TITLE_MAX / 2 ? cut.slice(0, sp) : cut).replace(/[.\s]+$/, "");
  }
  return t;
}

/** Every inbox a memo may go to: chief-of-staff and the slug of each project in the map that is not archived. */
export function inboxSlugs(projects: Project[]): Map<string, Project | null> {
  const out = new Map<string, Project | null>([[COS_INBOX, null]]);
  for (const p of projects) {
    if ((p.status || "").trim().toLowerCase().startsWith("archived")) continue;
    const slug = String(p.slug || "").trim() || slugOf(p.name);
    if (slug && !out.has(slug)) out.set(slug, p);
  }
  return out;
}

/** The recipient as an inbox slug, or refused: a path-like value is "forbidden", anything that is not chief-of-staff or a
 *  live project's slug in the map is "invalid" (with the closest slug when there is one). memo_send and file_upload share it. */
export async function checkInbox(repo: HaroldRepo, raw: string, field = "to"): Promise<string> {
  const to = raw.trim();
  if (!to || /[/\\]|\.\./.test(to)) throw new FileToolError("forbidden", `"${raw}" is not an inbox: ${field} is chief-of-staff or a project's slug from the map, never a path`);
  const mapText = await repo.getText("office/projects.md");
  const files: Files = new Map(mapText ? [["office/projects.md", mapText.text]] : []);
  const inboxes = inboxSlugs(loadProjects(files));
  if (!inboxes.has(to)) {
    const close = [...inboxes.keys()].find(s => s === slugOf(to));
    throw new FileToolError("invalid", `"${to}" is not an inbox. ${field} is chief-of-staff or a project's slug from the map${close ? ` (did you mean "${close}"?)` : ""}: ${[...inboxes.keys()].join(", ")}`);
  }
  return to;
}

const yamlStr = (s: string) => (/^[\w .,'()&-]*$/.test(s) && s.trim() === s && s !== "" ? s : JSON.stringify(s));

export interface MemoInput { to: string; title: string; body: string; thinking?: boolean; about?: string }

/** Create one memo. Refuses an unknown recipient, anything that would leave office/memos/<to>/, an empty or unusable
 *  title, a bad about, and content that looks like a secret. Never overwrites: a taken name gets " 2", " 3", ... */
export async function sendMemo(repo: HaroldRepo, input: MemoInput, now: Date = new Date()): Promise<{ path: string; sha: string }> {
  const [to, settings] = await Promise.all([checkInbox(repo, input.to), repoSettings(repo, parseSettings)]);
  const title = memoTitle(input.title);
  if (!title) throw new FileToolError("invalid", "the title is empty once characters that cannot go in a file name are removed");
  const body = input.body.trim();
  if (!body) throw new FileToolError("invalid", "the memo has no text");
  if (body.length > MEMO_BODY_MAX) throw new FileToolError("too_large", `the memo is over ${MEMO_BODY_MAX} characters`);
  const about = input.about?.trim();
  if (about && !/^(H-\d+|\[\[[^\]\n]+\]\])$/i.test(about)) throw new FileToolError("invalid", `about is "${about}": it must be a task ref (H-12) or a [[record]] link`);
  const hit = secretScan(`${input.title}\n${body}\n${about ?? ""}`);
  if (hit) throw new FileToolError("secret", `Refused: the memo looks like it contains a secret (pattern ${hit}). Memos are committed to git; leave credentials out.`);

  const sent = isoMinute(now);
  const from = ownerName(settings) || "owner";
  const text = `---\ntype: memo\nto: ${to}\nfrom: ${yamlStr(from)}\nsent: ${sent}\nthinking: ${input.thinking ? "true" : "false"}\n${about ? `about: ${yamlStr(about)}\n` : ""}---\n# ${title}\n\n${body}\n`;
  const inbox = `${MEMOS_DIR}/${to}`;
  const stamp = `${sent.slice(0, 10)} ${sent.slice(11, 13)}${sent.slice(14, 16)}`;
  const nameFor = (n: number) => `${inbox}/${stamp} ${title}${n > 1 ? ` ${n}` : ""}.md`;
  const bad = memoFindings(nameFor(1), text).filter(f => f.check.startsWith("format_"));
  if (bad.length) throw new FileToolError("filing", `Not written: ${bad.map((b, i) => `${i + 1}. ${b.message}`).join(" ")}`);

  const taken = new Set((await repo.listFiles(inbox)).map(f => f.path));
  for (let n = 1, tries = 0; n < 100 && tries < 3; n++) {
    const path = nameFor(n);
    if (!isMemoPath(path) || !path.startsWith(`${inbox}/`)) throw new FileToolError("forbidden", `memo_send writes only inside ${MEMOS_DIR}/`);
    if (taken.has(path)) continue;
    try {
      const r = await repo.put(path, text, `memo: to ${to}: ${title}`.slice(0, 200));
      return { path, sha: r.sha };
    } catch (e) {
      // Created by someone else between the listing and this write: never replace it, take the next name.
      if (e instanceof GithubError && (e.status === 409 || e.status === 422)) { taken.add(path); tries++; continue; }
      throw e;
    }
  }
  throw new FileToolError("conflict", `could not find a free name for the memo in ${inbox}/; try again`);
}

export interface WaitingFor { recipient: string; memos: { path: string; sent: string }[]; answers: { path: string; id: string; answered_at: string; answer_seen: string | null }[] }

/** The project's inbox for a task card's project (by name or alias), or chief-of-staff when it has none or it is not in the map. */
function inboxOfProject(project: string, projects: Project[], inboxes: Map<string, Project | null>): string {
  const q = project.trim().toLowerCase();
  if (!q || q === "global") return COS_INBOX;
  for (const [slug, p] of inboxes) if (p && [p.name, ...p.aliasList].some(n => n.trim().toLowerCase() === q)) return slug;
  const p = projects.find(x => [x.name, ...x.aliasList].some(n => n.trim().toLowerCase() === q));
  return p ? String(p.slug || "").trim() || slugOf(p.name) : COS_INBOX;
}

/** What is waiting for each recipient, from one snapshot of the repository. */
export function waitingIn(files: Files, recipient?: string): WaitingFor[] {
  const projects = loadProjects(files), inboxes = inboxSlugs(projects);
  const by = new Map<string, WaitingFor>();
  const slot = (r: string) => by.get(r) ?? by.set(r, { recipient: r, memos: [], answers: [] }).get(r)!;
  if (recipient) slot(recipient);
  for (const m of memosIn(files)) if (!recipient || m.inbox === recipient) slot(m.inbox).memos.push({ path: m.path, sent: m.sent ? isoMinute(m.sent) : m.sentText });
  for (const t of taskCards(files)) {
    if (!isDeskQuestionCard(t.text)) continue;
    const f = fm(t.text), at = parseSent(f.answered_at), seenRaw = (f.answer_seen || "").trim(), seen = parseSent(seenRaw);
    if (!at || (seen && seen.getTime() >= at.getTime())) continue;
    const r = inboxOfProject(t.project, projects, inboxes);
    if (recipient && r !== recipient) continue;
    slot(r).answers.push({ path: t.file, id: t.ref, answered_at: f.answered_at.trim(), answer_seen: seenRaw || null });
  }
  for (const w of by.values()) w.answers.sort((a, b) => a.answered_at.localeCompare(b.answered_at) || a.path.localeCompare(b.path));
  return [...by.values()].sort((a, b) => (a.recipient === COS_INBOX ? -1 : b.recipient === COS_INBOX ? 1 : a.recipient.localeCompare(b.recipient)));
}

/** waiting_mail: one snapshot read (the commit the branch is at, then the repository tarball unless this instance already
 *  holds that commit's snapshot). */
export async function waitingMail(repo: HaroldRepo, recipient?: string) {
  const snap = await getSnapshot(repo);
  let r: string | undefined;
  if (recipient?.trim()) {
    const inboxes = inboxSlugs(loadProjects(snap.files));
    const k = recipient.trim();
    r = inboxes.has(k) ? k : inboxes.has(slugOf(k)) ? slugOf(k) : undefined;
    if (!r) throw new FileToolError("invalid", `"${recipient}" is not a recipient: chief-of-staff or a project's slug from the map (${[...inboxes.keys()].join(", ")})`);
  }
  return { recipients: waitingIn(snap.files, r), as_of: snap.head.slice(0, 7) };
}
