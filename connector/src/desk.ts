// Desk-question cards and their answer times. The desk stamps answered_at (task_update) on every answer, change or
// take-back; the manager stamps answer_seen (file_write of the card) when it has read the answer. Both are ISO UTC times.

import { fm } from "./cards.js";
import type { Finding } from "./filing.js";
import { frontmatter } from "./filing.js";
import { parseSent } from "./memos.js";

export const DESK_ANSWER_FIELDS = ["answered_at", "answer_seen"] as const;

/** A desk question: frontmatter kind: desk-question, or a title starting [desk-question] (the older form). */
export function isDeskQuestionCard(text: string): boolean {
  const f = fm(text);
  if ((f.kind || "").trim().toLowerCase() === "desk-question") return true;
  const title = f.title || (text.match(/^# (.+)$/m) || [])[1] || "";
  return /^\[desk-question\]/i.test(title.trim());
}

/** answered_at and answer_seen, when present, are ISO UTC times (YYYY-MM-DDTHH:MMZ, seconds allowed). On a card that is
 *  not a desk question they are only warned about. */
export function deskAnswerFindings(text: string): Finding[] {
  const f = frontmatter(text) ?? {}, out: Finding[] = [];
  const desk = isDeskQuestionCard(text);
  for (const k of ["answered_at", "answer_seen"]) {
    const v = (f[k] ?? "").trim();
    if (!v) continue;
    if (!desk) { out.push({ check: "desk_answer_field", message: `${k} belongs on desk-question cards only` }); continue; }
    if (!parseSent(v)) out.push({ check: "format_desk_answer", message: `${k} is "${v}": it must be an ISO UTC time such as 2026-12-18T09:30Z` });
  }
  return out;
}

/** A desk question's body lines as the desks read them ("Key: value" at a line start; formats/task.md, the desk-question form).
 *  Options are split on "||"; the one marked "(recommended)" is named by its index, with the mark removed. */
export interface DeskQuestionLines { why: string; blocks: string; recommendation: string; options: string[]; recommended: number | null; urgent: boolean; asked_by: string; asked: string }
export function deskQuestionLines(text: string): DeskQuestionLines {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const line = (k: string) => (body.match(new RegExp(`^${k}:[ \\t]*(.*)$`, "im"))?.[1] ?? "").trim();
  let recommended: number | null = null;
  const options = line("Options").split("||").map(s => s.trim()).filter(Boolean).map((o, i) => {
    if (!/\(recommended\)/i.test(o)) return o;
    if (recommended === null) recommended = i;
    return o.replace(/\s*\(recommended\)\s*/i, " ").trim();
  });
  return { why: line("Why now"), blocks: line("Blocks"), recommendation: line("Recommendation"), options, recommended, urgent: /^(yes|true|y)\b/i.test(line("Urgent")), asked_by: line("Asked by"), asked: line("Asked") };
}
