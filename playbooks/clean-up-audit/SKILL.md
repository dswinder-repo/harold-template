---
name: clean-up-audit
description: "Keep the knowledge base accurate, consistent and fresh with a clean-up audit of dates, names, links, cards, tasks, size budgets, project records, the fix list and the roles and playbooks. Use on the 1st and 15th of the month (the full-audit job), when the operator says 'run health check' or 'audit the knowledge base', after a restructure or file migration, and for Step 1 on Fridays after the morning brief."
---
# Playbook: Clean-Up Audit

The knowledge is plain Markdown; search it with `bin/harold search "<query>"` (run `bin/harold index` first if results look stale). The step numbers are fixed: the unattended housekeeping job (`tools/jobs/housekeeping-prompt.md`) and the cascade rules (`tools/jobs/sync-map.md`) cite them.

## Steps

### Step 1: Date and Freshness Audit

Check the calendar against the meetings' prep and debrief tasks (events ended with the debrief task open; prep tasks missing for events under 10 days out); open Blocker tasks older than 14 days with no decision recorded, and `blocked_by` refs naming a closed or missing task; and each project page's status and "last updated" dates (through `office/projects.md`). Update stale dates and close resolved blockers.

### Step 2: Name and Spelling Consistency

Known error-prone names, with invented examples shown here (transcripts and voice input are the usual source):

| Correct | Common errors |
|---------|---------------|
| Jane Doe | Jayne Dough, Jane Doh |
| Sam Lee | Sam Leigh, Sam Li |
| Globex | Globex Inc, Glo-bex |
| Priya Raman | Pria Ramen, Priya Rahman |

1. Search for each error pattern (`grep -ri "Jayne Dough" .`, `bin/harold search "Sam Leigh"`) and fix every hit, the person's card included: a wrong spelling there spreads into every draft.
2. When a new spelling error is found, here or anywhere, add both forms to this table and fix every existing instance. If the operator had to point it out, hand it to `playbooks/pre-flight-checks/SKILL.md` step 9.

### Step 3: Cross-File Consistency

Key facts appear in several files; check they agree and fix downstream files from the source of truth, propagating with the cascade rules in `tools/jobs/sync-map.md`:

| Fact | Source of truth |
|------|-----------------|
| Active blockers (also on held-up tasks' `blocked_by` and project pages) | the Blocker task |
| Upcoming events, dates, recurring meetings | the calendar |
| Contact names, titles, organizations | the person card and its company card, which must match; if they differ, ask the operator |
| Key metrics and figures | the company card |
| Project list and folders | `office/projects.md` |
| Investor priority tiers (also on task cards and each investor's `outreach.md`) | the project's investor index (its page's "Where to Look") |
| Financial metrics (also in the investor deck, LOCKED, and each investor's `profile.md`) | the project's own strategy page |

### Step 4: Orphaned Files

Find files referenced from nowhere, with no clear purpose, or duplicating another. Check especially the workspace root (only directories belong there; loose deliverables go to their project folder), each organization's `General/` folder, and every `archive/` folder (nothing active should sit there). Move misplaced files, update references, and list true orphans for the operator to confirm deletion.

### Step 5: Link Integrity

Check cross-references between project pages; role and playbook references in `AGENTS.md`; wiki-links in notes (every target should exist); file paths in office files, roles and playbooks. Fix broken links, or create the missing note if the link is right.

### Step 6: Task Card Sync

Compare the task cards (`bin/harold task list`) with the project pages: active tasks reflected, completed tasks marked done everywhere, descriptions matching the records, every task under its project. The task card is the source of truth for task state.

### Step 7: Time-Sensitive External References

Programs wind down, regulations change, organizations merge, people move, and a dead source cited in something sent outside damages credibility. Projects that cite outside programs keep a status file for them (the project's "Where to Look" names it), because "zombie" programs (website alive, program defunct) cause credibility problems in investor and partner materials.

- A reference or program known to be defunct (:x:) and still cited → remove it, or add a dated historical caveat.
- One of uncertain status (:warning:) cited without a caveat → add a status note.
- One not verified in 60+ days → re-verify by web search and record the date; add new programs with their verified date.
- Search the project folder for each program the status file names (`grep -ri "<program name>" <project folder>`) so a defunct one is never cited as live.

### Step 8: Records Hygiene

Tag, link, date and formatting fixes on `people/` cards are housekeeping: they do not change `last_updated`, warmth or status.

- **8a. Orphaned notes** (no incoming links): people, intel and companies nobody links to → link them, or move them to `archive/` if truly orphaned.
- **8b. Frontmatter.** Each record's frontmatter matches its format in `formats/` (person, company, intel, meeting, daily, task, project); normalize non-standard values (`durable-insight` → `durable`) and add what is missing.
- **8c. Stale daily notes.** Older than 30 days → extract any decision or intel never filed (decisions to their project page, intel through the analyst). Older than 90 days → archive to `archive/daily-YYYY-MM/`, by month.
- **8d. Superseded intel.** A `timely` intel note past its `expires` date is refreshed or set to `status: superseded` with `superseded_by:` (`formats/intel.md`).
- **8e. Broken wiki-links.** Create the note if it should exist; otherwise fix the link.

### Step 9: Card Consistency

Compare every `people/` card whose type is not `team` (its `company`, `role`, `email`, `last_contact`, `next_followup`) with its latest Timeline line and the dated notes that mention the person, and correct the card where the notes clearly show the right value: a changed title, company, email, phone or location; a name spelling the notes settle; `last_contact` older than the newest meeting or Timeline entry; a passed `next_followup` with a later interaction on record; warmth only where logged interactions clearly support one value. Corrections follow `playbooks/contacts/SKILL.md` step 7.

- **Never:** add Timeline lines, change `stage`, create tasks, or merge or delete cards. Anything ambiguous (two plausible values, a possible duplicate, warmth without clear evidence) goes to the operator as one line in the housekeeping notes.
- Record every correction (card, field, old → new, evidence file) in the audit's daily note.

### Step 10: Loose Sources

No source sits loose at the workspace root or directly in an organization folder, and every project folder holds only its page, `documents/`, `assets/` and `archive/`; move any stray into the right one (originals to `assets/`, notes to `research/` or `meetings/`).

### Step 11: Size Budgets

Boot and `bin/harold check` warn when a start-up file is over its character budget (`AGENTS.md` 12k here, `HAROLD_AGENTS_BUDGET` in `office/settings`; default `AGENTS.md` 36k; set under `"size_budgets"` in `tools/jobs/housekeeping.json`).

- For each file over budget, move clearly stale sections (superseded, finished, or older than 90 days and not referenced by an active project) into `<same folder>/<name>-archive.md`, leaving a one-line pointer. Never move rules, instructions or anything current; if it cannot get under budget without a judgment call, tell the operator in one line. Nothing is deleted.
- **`AGENTS.md` is all rules: nothing in it is archived.** Move detail (procedures, tables, definitions, reasons, examples) into the playbook, role or reference file that owns it, leaving a one-line pointer; every rule moved must land somewhere, none dropped or reworded away.
- **Heartbeats.** A heartbeat replaces its project page's Current Status and adds to the day's History line; its full text goes to `archive/projects/<project>-YYYY-MM.md`. A project with no page still writes to `office/logs/heartbeats/<project>.jsonl`, which `bin/harold close` rolls.

### Step 11a: Project Records

For each active project's page (`bin/harold pulse`):
- **The top stays current:** what the project is, where it stands (the latest heartbeat), the next step, and links to its repository and tracker.
- **History older than 30 days** is condensed to one line per week (older than six months, one per month), covering what was achieved and every decision the operator made. Leftover `### Heartbeat` sections move word for word to `archive/projects/<project>-YYYY-MM.md`, linked from History. Nothing is deleted.
- **The operator's decisions are never summarised away:** each keeps their meaning, its date and where they said it; one they replaced is marked replaced, with the date.
- **The project's own log** gets the same care from its PM, asked through the Chief of Staff.
- A finished project gets its status updated on the page and `status: archived` in `office/projects.md`; paused needs no change.

Report pages tidied, entries archived, and anything that looked like a lost decision.

### Step 12: Fix List Review

`office/fixes.md` lists checks the operator's corrections call for that are not built yet. Count open items and the oldest date; close an item (`- [x]`, dated) only when its check exists and has been seen to fire; list items older than 14 days with a suggested owner for the Chief of Staff.

### Step 12a: Role and Playbook Review

Covers `roles/` and `playbooks/`; a project's own working rules are its manager's to prune.

1. **Merge duplicates:** fold the smaller into the larger, keeping every rule, and repoint every reference.
2. **Retire the unused** (its project archived, its tool gone, nothing has run it in about three months): move it to `archive/playbooks/` with a one-line reason at its top. Nothing is deleted.
3. **Flag contradictions** between roles, playbooks and `AGENTS.md`, and any instruction stated in two places: list both passages for the operator, without picking one, since a contradiction usually hides one of their decisions.
4. **Report** what was merged, retired and flagged, one plain line each, in the audit report and in `office/briefs/housekeeping-notes.md`.

### Step 13: Report and Record

Write the report into `daily/YYYY-MM-DD-kb-health.md` with the template in `playbooks/clean-up-audit/report-template.md`. If the audit could not run in full, say so and why.

## Rules That Apply Throughout

- **If data is missing:** a step whose source cannot be read is marked skipped in the report, with why. A skipped run with a reason is fine; a silent skip is how weeks of drift accumulate.
- **The schedule.** This audit is the only scheduled housekeeping: a scheduled task in the harness's scheduler on the 1st and 15th (or on demand), never "later". Blocker age and event prep are start-up alerts the Chief of Staff acts on, never scheduled.
- **Unattended.** With `"cloud": true` in `tools/jobs/housekeeping.json`, the full audit runs as a silent scheduled job following `tools/jobs/housekeeping-prompt.md`: anything that needs the operator (a deletion, an escalation, a debrief prompt, a judgment call) becomes one line in `office/briefs/housekeeping-notes.md`; task cards are read-only; person cards are touched only by Step 9. `bin/harold housekeeping start` gates it and `bin/harold housekeeping finish` commits and pushes.

## What Done Looks Like

No stale dates older than 30 days, no known name inconsistencies, cross-file facts agreeing with their source of truth, no orphans in active folders, working links, task cards and records in sync, start-up files within budget, and a report in the day's health note.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: clean-up-audit', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Steps 1-12 run, including 11a and 12a, or each skipped step noted with a reason
- [ ] New error patterns added to Step 2's table (Step 2)
- [ ] Card corrections recorded; ambiguous ones sent to the operator as housekeeping notes (Step 9)
- [ ] Start-up files within budget; `AGENTS.md` detail moved to its owner, never archived (Step 11)
- [ ] Report written to `daily/YYYY-MM-DD-kb-health.md`, stating any skipped or partial run (Step 13)
