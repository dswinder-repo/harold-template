---
name: analyst
description: "Apply new intel across the whole knowledge base: decide what it changes, update every record it touches (project pages included), file research, and compile saved sources. Use every time another playbook hands over material (a meeting debrief, meeting prep, the morning brief, a new contact, an email, a new project), when new intel arrives (news, market data, a strategy session, a team update), when the operator says 'analyze this', 'what does this mean for us', 'implications' or 'research [topic]', when they drop a file, and on 'compile' or 'recompile [topic]'."
---
# Playbook: Analyst

**Don't just mention it. Apply it.** This playbook alone decides whether intel changes anything. Other playbooks hand their material over every time, without judging it first; step 1 here makes the call, and every run leaves a record, even when nothing changes.

## Steps

### Apply New Intel

1. **Decide whether anything changes.** Read the material and name each signal precisely: not "Acme is using AI" but "Acme moved its compliance review to an AI vendor: evidence that buyers in our segment pay for agent-executed work." If nothing in it changes a record, write the run record (step 6) as the single line `Analyst: nothing to apply, <source>` and stop.
2. **Build the relevance set from live work.** There is no standing watchlist of regions, policies or topics: a topic matters only because something live names it. Collect, each with its source (for example "Acme: H-12, call 9 Nov"):
   - the active projects (`bin/harold pulse`) and their `keywords`, `people`, `competitors` and `next_step` in `office/projects.md`;
   - open tasks (`bin/harold task list`: overdue, due this week, in progress, high urgency) and open Blocker tasks (titles starting "Blocker:");
   - today's and this week's meetings and travel (the calendar), and `bin/harold alerts`;
   - contacts touched in the last 14 days and pipeline entries in play (people cards with a `stage`);
   - the last 7 days of `meetings/` and `daily/`, and the meeting-notes connector when the session has one;
   - the operator's own context (their person card in `people/`): location, family, upcoming travel.
   - *If the project map is missing or empty:* say so, use the rest, and hand the work the intel touches to `playbooks/project-intake/SKILL.md`.
3. **Cross-reference each signal against that set.** Ask of every item: does this change a project's direction, decisions or next step; an upcoming conversation; a blocker; a relationship or pipeline entry; the investor narrative; the pitch to a partner; the product, pricing or competitive position; a live task's timing, owner or approach; something said or promised in a recent call; this week's priorities? Cross-reference news against partnerships and MOUs, and report the connection, not just the news. Look for second-order effects ("a new trade bloc forms → exporters there need compliance help → a service line → relevant to next week's partner calls"). Flag only real, actionable connections; never force one.
4. **Apply each connection to the record it touches**, directly, never as a suggestion:

   | What changed | Where it goes |
   |--------------|---------------|
   | A project's direction, decisions, progress or next step (including everything a meeting decided for any project it discussed) | that project's page, `<folder>/<Folder Name>.md` from `bin/harold where`: Current Status, Details and History per `formats/project.md`, and `next_step` in `office/projects.md` when it moved. For an investor in a project's raise, also the investor's profile in the project's `documents/` |
   | An upcoming meeting | a **Talking Points** label in that meeting note's Prep section (`formats/meeting.md`): things the operator would actually say |
   | Investor or buyer conversations | talking points or objection handling on the project's page or in its `documents/` |
   | Strategy, positioning, competition | the project's page or its strategy document |
   | A person's situation (raised, moved, promoted) | their card, through `playbooks/contacts/SKILL.md` step 7 (a changed detail, not an interaction) |
   | A company changed; durable facts or figures | the company card or project page they concern |
   | A blocker created, worsened or resolved | a Blocker task in `tasks/` and the held-up task's `blocked_by` (`formats/task.md`) |
   | A date or deadline | the calendar, or the task card or project page it belongs to |
   | An upcoming event or meeting not yet prepared | the calendar, then hand it to `playbooks/meeting-prep/SKILL.md` |
   | Work the insight creates | a task card under its project (`bin/harold task create`) |
   | How a process should run | a proposal to the Chief of Staff, who owns the roles and playbooks |

   - Edit the project page directly, whoever you are and whichever harness you run in, and name the change in today's daily note.
   - Be specific: "use this as a proof point when investors ask about reliability", never "relevant to the raise".
   - Applying intel is not a conversation: never log it as a contact interaction. To pass intel to a colleague, use a task.
   - For investor materials, public writing or strategic decisions, check key claims against the source before they go into a file. A second opinion from another model helps here; the optional Model Council add-on (https://github.com/dswinder-repo/model-council) does this if the operator has installed it.
5. **File research.** Research and durable intel (still true beyond this week) go to the top-level `research/` folder, never a project folder, as one note per topic, `research/<topic-slug>.md`, in the format of `formats/intel.md`: `project:` names the main project (or `global`) and `projects:` every other project it bears on. New information on a covered topic merges into the existing note. Link the note with `[[wiki-links]]` to the projects, people and companies it touches. Research the operator asks for goes deep: run independent streams in parallel workers on models chosen for the job, deliver more than a report (a tracker or spreadsheet and an action plan), model a new system on a proven one, keep the current priority visibly first, and check the depth before presenting; if the first pass looks shallow, redo it.
6. **Write the run record** in today's `daily/YYYY-MM-DD-<slug>.md` under `## Playbook run: analyst`: the source, then one line per change (`<insight> → <file> — <what changed>`), then the completion checklist. When nothing applied, the record is the one line from step 1.

### Compile Saved Sources

A dropped file or pasted source is saved and processed the same turn, never left for later and never met with "what do you want me to do with this?"

7. **Save it.** The original goes in its project's `assets/` (no inbox, nothing loose at the root); the note made from it goes to `research/` or `meetings/`.
8. **Route it by what it is.** New contacts → `playbooks/contacts/SKILL.md`; meeting notes or a transcript → `playbooks/meeting-debrief/SKILL.md`; a document going outside → `playbooks/document-check/SKILL.md`; everything else → steps 1-6.
9. **Batch of raw sources** (only when the operator points at them; never on its own at boot). List them oldest first ("[N] sources: [list]"; confirm which if the list is long). Read each in full, run steps 1-6 on it, and mark it compiled with frontmatter on the raw file (`compiled: true`, `compiled_date`, `compiled_to:` the records it fed), or a sidecar `<filename>.md` beside a PDF or image. A file that cannot be read is listed as unreadable and never marked compiled.
10. **Recompile a topic** ("recompile acme-corp"). Gather every source on it: raw files, notes (`bin/harold search "<topic>"`), project documents, the person or company card and its Timeline, related task cards. Rewrite the primary note as a fresh synthesis, not an append, keeping its frontmatter valid and `last_updated` current; point related notes at it; update project pages only for material changes. Report gaps and any source that could not be reached. Recompile when a topic gets 3+ raw sources in a week, a question needed 4+ files to answer, the clean-up audit finds a topic inconsistent, a major event on it completes, or an important meeting with the contact is coming.
11. **Link the source** from every record it produced, then confirm in chat, one line per source: what it was and where it went.

## Rules That Apply Throughout

- **If data is missing:** name the source that could not be read and carry on with the rest; never fill the gap from memory.
- **Think like a strategist, not a librarian.** The aim is angles, risks, opportunities and urgency the operator can act on, not filed information.
- **When a long autonomous run is asked for,** do not break it up or interrupt it.

## What Done Looks Like

Every record the intel changes says so, including the page of every project a meeting discussed; research sits in `research/` naming its projects; and today's daily note holds an analyst record, even if it is the one line "nothing to apply".

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: analyst', each item ticked or marked skipped with the reason, and where each result was filed. A run with nothing to apply writes only its one line.

- [ ] Each signal named precisely; the decision on whether anything changes recorded (step 1)
- [ ] Relevance set built from live work, or the missing project map stated (step 2)
- [ ] Every signal cross-referenced; nothing forced (step 3)
- [ ] Every real connection applied, including each discussed project's page; tasks created for new work (step 4)
- [ ] Research filed in `research/` with `project:` and `projects:` (step 5)
- [ ] Run record written (step 6)
- [ ] Compile: sources saved, routed, marked compiled or listed unreadable, linked and confirmed (steps 7-11)
