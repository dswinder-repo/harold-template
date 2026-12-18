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
