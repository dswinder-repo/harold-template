// Memos: the desk's notes to one recipient, one inbox each, stored in Harold until the recipient handles them.
// A memo is office/memos/<recipient>/<YYYY-MM-DD HHmm> <short title>.md, where <recipient> is chief-of-staff or a
// project's slug from the map (lowercase, hyphens). Its frontmatter carries type: memo, to, from, sent (an ISO UTC time),
// thinking (true or false) and, optionally, about (an H-n or a [[record]]); its body is "# <short title>" and the memo.
// The recipient files what belongs elsewhere and deletes the file, so whatever is in an inbox is unhandled.

import type { Finding } from "./filing.js";
import { frontmatter } from "./filing.js";
import type { HaroldRepo } from "./github.js";
import type { MapEntry } from "./orientation.js";

export const MEMOS_DIR = "office/memos";
export const COS_INBOX = "chief-of-staff";
/** How long a memo may sit in an inbox before harold_check warns about it. */
export const MEMO_MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000;

const SENT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?Z$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** office/memos/<inbox>/<file>.md, not a README. */
export function isMemoPath(path: string): boolean {
  return /^office\/memos\/[^/]+\/[^/]+\.md$/.test(path) && !/\/README\.md$/i.test(path);
}

/** The time in `sent`, or null when it is not an ISO UTC time (YYYY-MM-DDTHH:MMZ, seconds allowed) that exists. */
export function parseSent(v: string | undefined): Date | null {
  const m = (v ?? "").trim().match(SENT);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[4] < 24 && +m[5] < 60 && +(m[6] ?? 0) < 60 ? d : null;
}

/** A project's inbox name: its map `slug:` when given, else its name in lowercase with hyphens, accents dropped. */
export function slugOf(name: string): string {
  return name.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** The write-time checks. Frontmatter problems refuse the write (check names start "format_"); the path and title only warn. */
export function memoFindings(path: string, text: string): Finding[] {
  const out: Finding[] = [];
  const f = frontmatter(text);
  const fix = (field: string, want: string) => out.push({ check: "format_memo", message: `memo frontmatter: ${field} ${want} (office/memos: type, to, from, sent, thinking; about optional)` });
  if (!f) {
    out.push({ check: "format_memo", message: "a memo starts with frontmatter between --- lines: type: memo, to, from, sent (YYYY-MM-DDTHH:MMZ), thinking (true or false), and about (an H-n or a [[record]]) when it is about one" });
    return out;
  }
  if (!("type" in f) || !f.type.trim()) fix("type", 'is missing: write "type: memo"');
  else if (f.type.trim() !== "memo") fix("type", `is "${f.type.trim()}": it must be "memo"`);
  if (!f.to?.trim()) fix("to", "is missing: who the memo is for (chief-of-staff or the project)");
  if (!f.from?.trim()) fix("from", "is missing: who sent it");
  if (!f.sent?.trim()) fix("sent", "is missing: when it was sent, as an ISO UTC time such as 2026-12-18T09:30Z");
  else if (!parseSent(f.sent)) fix("sent", `is "${f.sent.trim()}": it must be an ISO UTC time such as 2026-12-18T09:30Z`);
  if (!("thinking" in f) || !f.thinking.trim()) fix("thinking", "is missing: true when the memo is thinking aloud, false when it asks for something");
  else if (!/^(true|false)$/.test(f.thinking.trim())) fix("thinking", `is "${f.thinking.trim()}": it must be true or false`);
  if (f.about?.trim() && !/^(H-\d+|\[\[[^\]]+\]\])$/i.test(f.about.trim())) fix("about", `is "${f.about.trim()}": it must be a task ref (H-12) or a [[record]] link`);

  const [, , inbox, file] = path.split("/");
  if (!SLUG.test(inbox)) out.push({ check: "memo_path", message: `the inbox folder "${inbox}" should be ${COS_INBOX} or a project's slug (lowercase, hyphens)` });
  if (!/^\d{4}-\d{2}-\d{2} \d{4} \S.*\.md$/.test(file)) out.push({ check: "memo_path", message: `the file name should read "<YYYY-MM-DD HHmm> <short title>.md", not "${file}"` });
  if (!/^# \S/m.test(text.replace(/^---\n[\s\S]*?\n---\n?/, ""))) out.push({ check: "memo_title", message: 'the body should start with "# <short title>"' });
  return out;
}

export interface Memo { inbox: string; path: string; title: string; sent: Date | null; sentText: string; thinking: boolean | null; from: string }

/** One memo's listing fields, from its path and text. */
export function readMemo(path: string, text: string | null): Memo {
  const [, , inbox, file] = path.split("/");
  const f = (text && frontmatter(text)) || {};
  const body = (text ?? "").replace(/^---\n[\s\S]*?\n---\n?/, "");
  const title = body.match(/^# (.+?)\s*$/m)?.[1] ?? file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2} \d{4} /, "");
  const named = file.match(/^(\d{4}-\d{2}-\d{2}) (\d{2})(\d{2}) /);
  const sent = parseSent(f.sent) ?? (named ? parseSent(`${named[1]}T${named[2]}:${named[3]}Z`) : null);
  const t = (f.thinking ?? "").trim();
  return { inbox, path, title, sent, sentText: (f.sent ?? "").trim(), thinking: t === "true" ? true : t === "false" ? false : null, from: (f.from ?? "").trim() };
}

/** Oldest first; a memo with no readable time goes last. */
export function sortMemos(ms: Memo[]): Memo[] {
  return [...ms].sort((a, b) => (a.sent?.getTime() ?? Infinity) - (b.sent?.getTime() ?? Infinity) || a.path.localeCompare(b.path));
}

/** Every memo in a set of files (a snapshot), oldest first. */
export function memosIn(files: Map<string, string>): Memo[] {
  return sortMemos([...files].filter(([p]) => isMemoPath(p)).map(([p, t]) => readMemo(p, t)));
}

/** Every memo in the repository, or in one inbox: office/memos lists the inboxes, and each inbox is read in one call. */
export async function listMemos(repo: HaroldRepo, inbox?: string): Promise<Memo[]> {
  let boxes: string[];
  if (inbox) boxes = [inbox];
  else {
    const dir = await repo.get(MEMOS_DIR);
    boxes = dir && dir.kind === "dir" ? dir.entries.filter(e => e.type === "dir").map(e => e.name) : [];
  }
  const lists = await Promise.all(boxes.map(async b => ((await repo.folderTexts(`${MEMOS_DIR}/${b}`)) ?? []).map(f => ({ path: `${MEMOS_DIR}/${b}/${f.name}`, text: f.text }))));
  return sortMemos(lists.flat().filter(f => isMemoPath(f.path)).map(f => readMemo(f.path, f.text)));
}

/** The inbox a name means: chief-of-staff, or a project from the map by its name, slug, alias or folder. Null when none matches. */
export function resolveInbox(q: string, entries: MapEntry[]): string | null {
  const k = slugOf(q.trim().replace(/^\[\[|\]\]$/g, ""));
  if (!k) return null;
  if (k === COS_INBOX || k === "cos") return COS_INBOX;
  for (const e of entries) {
    const slug = e.fields.slug?.trim() || slugOf(e.name);
    const names = [slug, slugOf(e.name), ...(e.fields.aliases ?? "").split(",").map(slugOf), slugOf((e.fields.folder ?? "").replace(/\/+$/, "").split("/").pop() ?? "")].filter(Boolean);
    if (names.includes(k)) return slug;
  }
  return null;
}

const MAX_LINES = 20;
const when = (m: Memo) => (m.sent ? `${m.sent.toISOString().slice(0, 16).replace("T", " ")} UTC` : m.sentText ? `sent "${m.sentText}"` : "no sent time");
const thinkingWord = (m: Memo) => (m.thinking === true ? "thinking: yes" : m.thinking === false ? "thinking: no" : "thinking: not set");

/** The start-up section: one line per memo, oldest first, or "none". `inbox` narrows it to one inbox. */
export function memosBlock(memos: Memo[], inbox?: { asked: string; resolved: string | null }): string {
  const head = inbox ? `## Unhandled memos (${inbox.resolved ?? inbox.asked} inbox)` : "## Unhandled memos";
  if (inbox && !inbox.resolved) return `${head}\n\nNo inbox matches "${inbox.asked}": use ${COS_INBOX} or a project's name or alias from the map.\n`;
  if (!memos.length) return `${head}\n\nnone\n`;
  const lines = memos.slice(0, MAX_LINES).map(m => `- ${m.inbox} · ${when(m)} · ${m.title} · ${thinkingWord(m)} · ${m.path}`);
  if (memos.length > MAX_LINES) lines.push(`- and ${memos.length - MAX_LINES} more: file_list ${MEMOS_DIR}/<inbox>`);
  return `${head}\n\n${lines.join("\n")}\n\nThe recipient handles each memo, files what belongs elsewhere, then deletes the file (file_remove).\n`;
}

/** Memos that have sat in an inbox for more than two days, as harold_check warnings. */
export function staleMemoMessages(memos: Memo[], now: Date): { message: string; path: string }[] {
  return memos.filter(m => m.sent && now.getTime() - m.sent.getTime() > MEMO_MAX_AGE_MS).map(m => {
    const days = Math.floor((now.getTime() - m.sent!.getTime()) / 86_400_000);
    return { path: m.path, message: `${m.path}: memo to ${m.inbox} unhandled for ${days} days (sent ${when(m)}): handle it, file what belongs elsewhere, then delete it` };
  });
}
