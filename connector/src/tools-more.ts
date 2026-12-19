// The working tools beyond the file tools: search, related notes, where a topic lives, status, tasks, contacts and the
// day-level filing check, and the desk's first screen in one call. Ten tools in all. The seven that only read are marked
// read-only; the three that write (task_create, task_update, log_contact) each make one commit and say what they wrote.

import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { personalize, repoSettings, zoneOf } from "./owner.js";
import { parseSettings } from "./cards.js";
import type { HaroldRepo } from "./github.js";

/** Today's date where the owner is (HAROLD_TZ in office/settings, else UTC). */
const todayFor = async (repo: HaroldRepo) => todayInZone(new Date(), zoneOf(await repoSettings(repo, parseSettings)).tz).iso;
import { TASK_STATUSES } from "./cards.js";
import { runCheck } from "./check.js";
import { createTask, logContact, updateTask } from "./mutate.js";
import { todayInZone } from "./orientation.js";
import { DOC_TYPES, related, search } from "./search.js";
import { getSnapshot } from "./snapshot.js";
import { STATUS_SECTIONS, settingsOf, status, taskList, where } from "./status.js";
import { deskSnapshot } from "./desk-snapshot.js";
import { READ, WRITE, FileToolError, guard, refField, refOf } from "./toolkit.js";
import type { ToolDeps } from "./tools.js";

export const MORE_TOOL_NAMES = ["harold_search", "harold_related", "harold_where", "harold_status", "task_list", "task_create", "task_update", "log_contact", "harold_check", "desk_snapshot"] as const;

export function registerMoreTools(server: McpServer, deps: ToolDeps) {
  const repoAt = (ctx: ServerContext, ref?: string) => deps.repoFor(ctx).withBranch(refOf(ref));
  const asOf = (head: string) => head.slice(0, 7);

  server.registerTool("harold_search", {
    title: "Search Harold",
    description: personalize("Find notes by what they say. Full-text search across every record in Harold (people, companies, tasks, projects, meetings, research, daily notes, roles, playbooks, formats, archive), ranked best first. Each hit gives the path, type, title, the heading it was found under, a snippet, and the notes it links to or from. Words must all appear (add OR to match any); \"quotes\" match a phrase; a trailing * matches word starts. Use it before answering from memory, and before creating a note, to see whether one exists. Read-only; it always searches the repository as it is now."),
    inputSchema: z.object({
      query: z.string().min(1).max(500).describe('Words to find, e.g. loan guarantee, "series A", fund*'),
      types: z.array(z.enum(DOC_TYPES as [string, ...string[]])).max(14).optional().describe("Only these kinds of record"),
      limit: z.number().int().min(1).max(50).optional().describe("How many hits (default 10)"),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ query, types, limit, ref }, ctx) => guard(async () => {
    const snap = await getSnapshot(repoAt(ctx, ref));
    const r = search(snap.files, query, { types, limit });
    return { query, matched: r.mode === "any" && !/\bOR\b/.test(query) ? "any word (no note had them all)" : r.mode === "any" ? "any word" : "all words", total: r.total, shown: r.hits.length, hits: r.hits, as_of: asOf(snap.head) };
  }));

  server.registerTool("harold_related", {
    title: "Related notes",
    description: personalize("Show how a note connects to the rest of Harold: the notes it links to, the notes that link to it (backlinks), optionally their neighbours too, which of them have gone stale, and broken links on the note. Name a note by its path, its file name, its title or an alias, or give a topic and the best search hit is used. Use it to find everything around a person, company or project before working on it. Read-only."),
    inputSchema: z.object({
      note_or_topic: z.string().min(1).max(300).describe("A path, a note name, an alias or a topic"),
      depth: z.number().int().min(1).max(2).optional().describe("1 = direct links (default); 2 adds neighbours of neighbours"),
      limit: z.number().int().min(1).max(60).optional().describe("Most neighbours to list (default 15)"),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ note_or_topic, depth, limit, ref }, ctx) => guard(async () => {
    const snap = await getSnapshot(repoAt(ctx, ref));
    const r = related(snap.files, note_or_topic, { depth, limit, today: todayInZone(new Date(), zoneOf(settingsOf(snap.files)).tz).iso, staleDays: Number(settingsOf(snap.files).HAROLD_STALE_DAYS) || 30 });
    if (!r) return { found: false, message: `No note matches "${note_or_topic}". Try harold_search.`, as_of: asOf(snap.head) };
    return { found: true, ...r, as_of: asOf(snap.head) };
  }));

  server.registerTool("harold_where", {
    title: "Which project is this",
    description: personalize("Work out which project a name or topic belongs to, using the project map. Returns the project's folder, page path, manager, organization, aliases, routes and the meetings and research notes that name it, and says whether the match is confident. When it is not, it lists the closest candidates: ask the owner one closed question, then add their answer as an alias in office/projects.md. Use it before filing anything about a project. Read-only."),
    inputSchema: z.object({ topic: z.string().min(1).max(300).describe("A project name, alias, keyword or topic"), ref: refField }),
    annotations: READ,
  }, async ({ topic, ref }, ctx) => guard(async () => {
    const snap = await getSnapshot(repoAt(ctx, ref));
    return { ...where(snap.files, topic), as_of: asOf(snap.head) };
  }));

  server.registerTool("harold_status", {
    title: "Status: pulse, alerts, cold",
    description: personalize("Where things stand right now, worked out from the cards each time. sections picks any of: pulse (every active and quiet project with its last activity, manager and next step), alerts (open desk questions, tasks overdue or due within 2 days, follow-ups past their date, blocker tasks open over 7 days, each with its source card) and cold (people past their warmth limit). With project, it returns that one project's view instead: its Current Status, open tasks, desk questions and the contacts around it that have gone cold; use it when starting as a project's manager. Read-only. With no arguments it returns all three sections."),
    inputSchema: z.object({
      sections: z.array(z.enum(STATUS_SECTIONS)).max(3).optional().describe("pulse, alerts and/or cold (default: all three)"),
      project: z.string().max(300).optional().describe("A project name or alias: returns that project's view"),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ sections, project, ref }, ctx) => guard(async () => {
    const snap = await getSnapshot(repoAt(ctx, ref));
    const r = status(snap.files, todayInZone(new Date(), zoneOf(settingsOf(snap.files)).tz).iso, sections, project) as Record<string, unknown>;
    if (typeof r.error === "string") throw new FileToolError("not_found", r.error);
    return { ...r, as_of: asOf(snap.head) };
  }));

  server.registerTool("desk_snapshot", {
    title: "The desk's first screen",
    description: personalize("Everything the desk's first screen needs, in one call from one snapshot of the repository: today in the owner's time zone, the time zone and the operator's name; counts (decisions waiting on the owner, tasks overdue, tasks due within 2 days, follow-ups past their date, tasks finished today); the open desk questions with their parsed lines (why, blocks, recommendation, options with the recommended one, urgent, asked by, asked); the overdue and due-soon tasks and the follow-ups past their date (up to 50 each; the counts are never cut); every active and quiet project with its organization, status, manager, next step, page, last activity and open-task count, and each organization's rollup; whether today's brief exists and the earlier brief dates; and the tasks finished in the last 7 days. The counts are the ones harold_status and task_list give. Read-only."),
    inputSchema: z.object({ ref: refField }),
    annotations: READ,
  }, async ({ ref }, ctx) => guard(async () => {
    const snap = await getSnapshot(repoAt(ctx, ref));
    return { ...deskSnapshot(snap.files, todayInZone(new Date(), zoneOf(settingsOf(snap.files)).tz).iso), as_of: asOf(snap.head) };
  }));

  server.registerTool("task_list", {
    title: "List tasks",
    description: personalize("List Harold's task cards (the things the owner must do). Open tasks come grouped as overdue, due today, due this week, in progress, and later or undated, each with ref (H-n), title, project, due date, urgency and status. Filter by project (name or alias), by status, or by kind (work, desk-question, blocker); all adds the 200 most recently closed tasks. Use it before creating a task, to see whether one exists, and to answer what is on their plate. Read-only."),
    inputSchema: z.object({
      project: z.string().max(300).optional().describe("Only this project (name or alias)"),
      status: z.enum(TASK_STATUSES).optional().describe("open = every open task, including in progress (the default); in progress, done or canceled = only that status"),
      kind: z.enum(["work", "desk-question", "blocker"]).optional().describe(personalize("work = no desk questions or blockers; desk-question = open questions for the owner; blocker = tasks titled Blocker:")),
      all: z.boolean().optional().describe("Also list recently closed tasks"),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ project, status: st, kind, all, ref }, ctx) => guard(async () => {
    const repo = repoAt(ctx, ref);
    const snap = await getSnapshot(repo);
    return { ...taskList(snap.files, todayInZone(new Date(), zoneOf(settingsOf(snap.files)).tz).iso, { project, status: st, kind, all }), as_of: asOf(snap.head) };
  }));

  server.registerTool("task_create", {
    title: "Create a task",
    description: personalize("Create one task card for something the owner must do, as one commit. The server assigns the next free H-number, so it is safe when several sessions create tasks at once; it refuses a project that is not in the project map (use \"global\" for none), a blocked_by that is not an open task, and a contact with no card. If an open task with the same title and project already exists it returns that one and creates nothing. Returns the new ref. Work a manager takes on belongs on its project page, not here. Writes to the repository."),
    inputSchema: z.object({
      title: z.string().min(1).max(300).describe(personalize("One plain sentence: what the owner must do")),
      project: z.string().min(1).max(300).describe('A project name or alias from the map, or "global"'),
      due: z.string().max(10).optional().describe("YYYY-MM-DD"),
      urgency: z.enum(["high", "medium", "low"]).optional().describe("Default medium"),
      blocked_by: z.string().max(20).optional().describe("The H-n of an open task holding this one up"),
      description: z.string().max(5000).optional().describe("One to three plain sentences of notes"),
      contact: z.string().max(200).optional().describe("The person or company card this concerns, by exact name or alias"),
      source: z.string().max(300).optional().describe("The note it came from, as a [[link]]"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ title, project, due, urgency, blocked_by, description, contact, source, ref }, ctx) => guard(async () => {
    const repo = repoAt(ctx, ref);
    const r = await createTask(repo, { title, project, due, urgency, blocked_by, description, contact, source }, await todayFor(repo));
    return r.existed ? { ...r, note: `${r.ref} is already open with the same title and project; nothing was created` } : { ...r };
  }));

  server.registerTool("task_update", {
    title: "Update a task",
    description: personalize("Change one task card, as one commit: its status (open, in progress, done, canceled), title, due date, urgency, project, blocked_by or notes, and on a desk question its answered_at (the desk sets it on every answer, change or take-back). Closing a task stamps its completed date. Give only the fields that change; send due or blocked_by as an empty string to clear it. Refuses an unknown project or a blocked_by that is not an open task. When it closes a task that other open tasks name in blocked_by, it lists them so their blocked_by can be cleared. Writes to the repository."),
    inputSchema: z.object({
      ref: z.string().min(1).max(20).describe("The task's H-number, e.g. H-86"),
      status: z.enum(TASK_STATUSES).optional(),
      title: z.string().max(300).optional(),
      due: z.string().max(10).optional().describe("YYYY-MM-DD, or empty to clear"),
      urgency: z.enum(["high", "medium", "low"]).optional(),
      project: z.string().max(300).optional().describe('A project name or alias, or "global"; empty to clear'),
      blocked_by: z.string().max(20).optional().describe("The H-n of an open task holding this one up; empty to clear"),
      description: z.string().max(5000).optional().describe("Replaces the notes under the title"),
      answered_at: z.string().max(25).optional().describe("Desk questions only: when the owner answered, changed or took back the answer, as an ISO UTC time (2026-12-18T09:30Z)"),
      branch: refField,
    }),
    annotations: WRITE,
  }, async ({ ref, status: st, title, due, urgency, project, blocked_by, description, answered_at, branch }, ctx) => guard(async () =>
    updateTask(repoAt(ctx, branch), ref, { status: st, title, due, urgency, project, blocked_by, description, answered_at }, await todayFor(repoAt(ctx, branch)))));

  server.registerTool("log_contact", {
    title: "Log contact with a person",
    description: personalize("File contact with a person or company on their card, as one commit. action log_interaction (the default) adds a dated Timeline line and moves last_contact forward on a person's card; payload needs subject, and may carry type (call, email, meeting, note, linkedin, other) and occurred_at (YYYY-MM-DD, default today in the owner's time zone). action upsert_contact creates the card, or changes only the fields given (warmth, status, priority, email, phone, location, website, role, region, stage, investor_type, last_contact, next_followup, org, type, labels). The contact must match a card's name or alias exactly; part of a name never matches. For a task about a contact, use task_create. Writes to the repository."),
    inputSchema: z.object({
      contact: z.string().min(1).max(200).describe("The card's name, or one of its aliases"),
      action: z.enum(["log_interaction", "upsert_contact"]).optional().describe("Default log_interaction"),
      payload: z.record(z.string(), z.unknown()).optional().describe("The fields for the action"),
      kind: z.enum(["person", "company"]).optional().describe("Needed only to create a company card, or when a person and a company share a name"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ contact, action, payload, kind, ref }, ctx) => guard(async () =>
    logContact(repoAt(ctx, ref), { contact, action, payload, kind }, await todayFor(repoAt(ctx, ref)))));

  server.registerTool("harold_check", {
    title: "Check what is unfiled",
    description: personalize("Run Harold's session filing checks on demand and list what is still unfiled, as a numbered list. Over what changed since a time or commit (default: the start of today in the owner's time zone) it checks that today's daily note exists and was updated, that every contact touched has their card filed, that every action item in a changed meeting note has a task, that every open task names a real project, that new notes name their project, that waiting-on-the-owner items name open tasks, that changed records follow their format, that project pages are current, and that new meetings and contacts have their playbook run recorded. Call it as the last step of a turn, fix what it lists, then reply. With scope project-pages it measures every active project page against its size budgets instead. With scope all it checks every record in the repository, not only what changed: each person, company, task, meeting, research note, daily note, role, playbook and project page against its format (including the Current Status stamp), the project map's entries, every open task's project, and every meeting's action items; use it for a full audit. Read-only; it advises and blocks nothing."),
    inputSchema: z.object({
      scope: z.enum(["day", "project-pages", "all"]).optional().describe("day (default), project-pages, or all (every record, not only what changed)"),
      since: z.string().max(40).optional().describe(personalize("A commit sha or an ISO date-time; default the start of today in the owner's time zone")),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ scope, since, ref }, ctx) => guard(async () => {
    const repo = repoAt(ctx, ref);
    const snap = await getSnapshot(repo);
    try { return { ...(await runCheck(repo.withBranch(snap.head), snap, { scope, since, now: new Date() })), as_of: asOf(snap.head) } as Record<string, unknown>; }
    catch (e) { if (e instanceof Error && /^since must be/.test(e.message)) throw new FileToolError("invalid", e.message); throw e; }
  }));
}
