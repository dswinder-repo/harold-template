// The desk's mail tools: memo_send (the desk's only way to write a memo) and waiting_mail (what is waiting for a recipient).

import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { personalize } from "./owner.js";
import { sendMemo, waitingMail, MEMO_BODY_MAX, MEMO_TITLE_MAX } from "./mail.js";
import { READ, WRITE, guard, refField, refOf } from "./toolkit.js";
import type { ToolDeps } from "./tools.js";

export const MAIL_TOOL_NAMES = ["memo_send", "waiting_mail"] as const;

export function registerMailTools(server: McpServer, deps: ToolDeps) {
  const repoAt = (ctx: ServerContext, ref?: string) => deps.repoFor(ctx).withBranch(refOf(ref));

  server.registerTool("memo_send", {
    title: "Send a memo",
    description: personalize("Send a memo from the owner's desk to one inbox, as one commit: it creates office/memos/<to>/<YYYY-MM-DD HHmm> <title>.md with the memo frontmatter (type, to, from, sent in UTC, thinking, about) and the text. to is chief-of-staff or a project's slug from the project map; anything else is refused. It only ever creates a file inside office/memos/ and never replaces one: when the name is taken it adds \" 2\", \" 3\". The title is cleaned for a file name and cut to 80 characters; text that looks like a secret is refused. Returns {path, sha}. Writes to the repository."),
    inputSchema: z.object({
      to: z.string().min(1).max(100).describe("chief-of-staff, or a project's slug from the project map (lowercase, hyphens)"),
      title: z.string().min(1).max(300).describe(`A short title; cleaned for a file name and cut to ${MEMO_TITLE_MAX} characters`),
      body: z.string().min(1).max(MEMO_BODY_MAX).describe("The memo's text"),
      thinking: z.boolean().optional().describe("true when the memo thinks aloud rather than asks for something (default false)"),
      about: z.string().max(200).optional().describe("The task (H-12) or record ([[Atlas]]) the memo is about"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ to, title, body, thinking, about, ref }, ctx) => guard(async () => ({ ...await sendMemo(repoAt(ctx, ref), { to, title, body, thinking, about }) })));

  server.registerTool("waiting_mail", {
    title: "What is waiting for a recipient",
    description: personalize("What is waiting for each recipient (chief-of-staff and each project's inbox), or for one: memos still in office/memos/<recipient>/ ({path, sent}, oldest first), and desk-question cards whose answer is newer than what the manager last saw (answered_at after answer_seen, or no answer_seen) ({path, id, answered_at, answer_seen}). A card's recipient is its project's slug, or chief-of-staff when it has no project in the map. No memo or card text: read the file. After reading an answer, the manager sets answer_seen on the card (file_write). Read-only; one snapshot of the repository."),
    inputSchema: z.object({
      recipient: z.string().max(100).optional().describe("chief-of-staff or a project's slug; omit for every recipient with something waiting"),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ recipient, ref }, ctx) => guard(async () => waitingMail(repoAt(ctx, ref), recipient)));
}
