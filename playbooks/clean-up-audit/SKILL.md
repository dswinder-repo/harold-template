---
name: clean-up-audit
description: "Keep the records accurate, consistent and fresh with a clean-up audit of dates, names, links, cards, tasks, size budgets, project records, the fix list and the roles and playbooks. Use on the 1st and 15th of the month (the full-audit job), when the operator says 'run the clean-up audit', 'run health check' or 'audit the records', after a restructure or file migration, and for Step 1 on Fridays after the morning brief."
---
# Playbook: Clean-Up Audit

The records are plain Markdown; search them with `bin/harold search "<query>"` (run `bin/harold index` first if results look stale). The step numbers are fixed: the unattended housekeeping job (`tools/jobs/housekeeping-prompt.md`) and the cascade rules (`tools/jobs/sync-map.md`) cite them.

## Steps

### Step 1: Date and Freshness Audit

Check the calendar against the meetings' prep and debrief tasks (events ended with the debrief task open; prep tasks missing for events under 10 days out); open Blocker tasks older than 7 days with no decision recorded, and `blocked_by` refs naming a closed or missing task; and each project page's status and "last updated" dates (through `office/projects.md`). Update stale dates and close resolved blockers.

### Step 2: Name and Spelling Consistency

The one list of error-prone names and terms is `research/terminology.md` (transcripts and voice input are the usual source of errors), a table of Correct and Common Errors under its Detail; the contacts playbook creates it when first needed. Its shape, with invented examples:

| Correct | Common errors |
|---------|---------------|
| Jane Doe | Jayne Dough, Jane Doh |
| Globex | Globex Inc, Glo-bex |

1. Search for each error pattern in that table (`grep -ri "Jayne Dough" .`, `bin/harold search "Jane Doh"`) and fix every hit, the person's card included: a wrong spelling there spreads into every draft.
2. When a new spelling error is found, here or anywhere, add both forms to `research/terminology.md` and fix every existing instance. If the operator had to point it out, hand it to `playbooks/pre-flight-checks/SKILL.md` step 9.

### Step 3: Cross-File Consistency

Key facts appear in several files; check they agree and fix downstream files from the source of truth, propagating with the cascade rules in `tools/jobs/sync-map.md`:

| Fact | Source of truth |
|------|-----------------|
| Active blockers (also on held-up tasks' `blocked_by` and project pages) | the Blocker task |
| Upcoming events, dates, recurring meetings | the calendar |
| Contact names, titles, organizations | the person card and its company card, which must match; if they differ, ask the operator |
| Key metrics and figures | the company card |
| Project list and folders | `office/projects.md` |
| Figures in documents sent outside (a deck, a proposal) | the project's own document that holds them, linked from its page's Details |

### Step 4: Orphaned Files

Find files referenced from nowhere, with no clear purpose, or duplicating another. Check especially the repository root (only directories and Harold's own top-level files belong there; loose deliverables go to their project folder), each organization's folder, and every `archive/` folder (nothing active should sit there). Move misplaced files, update references, and list true orphans for the operator to confirm deletion.

### Step 5: Link Integrity

Check cross-references between project pages; role and playbook references in `AGENTS.md`; wiki-links in notes (every target should exist); file paths in office files, roles and playbooks. Fix broken links, or create the missing note if the link is right.

### Step 6: Task Card Sync

Compare the tasks (the operator's task manager if they use one, otherwise `bin/harold task list`) with the project pages: active tasks reflected, completed tasks marked done everywhere, descriptions matching the records, every task under its project. The task is the source of truth for task state.

### Step 7: Time-Sensitive External References

Programs wind down, regulations change, organizations merge, people move, and a dead source cited in something sent outside damages credibility. Projects that cite outside programs keep a status file for them in their `documents/`, because "zombie" programs (website alive, program defunct) cause credibility problems in investor and partner materials.

- A reference or program known to be defunct and still cited → remove it, or add a dated historical caveat.
- One of uncertain status cited without a caveat → add a status note.
- One not verified in 60+ days → re-verify by web search and record the date; add new programs with their verified date.
- Search the project folder for each program the status file names (`grep -ri "<program name>" <project folder>`) so a defunct one is never cited as live.

### Step 8: Records Hygiene

Tag, link, date and formatting fixes on `people/` cards are housekeeping: they do not change `last_updated`, warmth or status.

- **8a. Orphaned notes** (no incoming links): people, companies and research notes nobody links to → link them, or move them to `archive/` if truly orphaned.
- **8b. Frontmatter.** Each record's frontmatter matches its format in `formats/` (person, company, research, meeting, daily, task, project); normalize values the format does not list and add what is missing.
- **8c. Stale daily notes.** Older than 30 days → extract any decision or intel never filed (decisions to their project page, intel through the analyst). Older than 90 days → archive to `archive/daily/YYYY-MM/`, by month.
- **8d. Superseded research.** A `timely` research note past its `expires` date is refreshed or set to `status: superseded` with `superseded_by:` (`formats/intel.md`).
- **8e. Broken wiki-links.** Create the note if it should exist; otherwise fix the link.

### Step 9: Card Consistency

Compare every `people/` card whose type is not `team` (its `company`, `role`, `email`, `last_contact`, `next_followup`) with its latest Timeline line and the dated notes that mention the person, and correct the card where the notes clearly show the right value: a changed title, company, email, phone or location; a name spelling the notes settle; `last_contact` older than the newest meeting or Timeline entry; a passed `next_followup` with a later interaction on record; warmth only where logged interactions clearly support one value. Corrections follow `playbooks/contacts/SKILL.md` step 7.

- **Never:** add Timeline lines, change `stage`, create tasks, or merge or delete cards. Anything ambiguous (two plausible values, a possible duplicate, warmth without clear evidence) goes to the operator as one line in the housekeeping notes.
- Record every correction (card, field, old → new, evidence file) in the audit's daily note.

### Step 10: Loose Sources

No source sits loose at the repository root or directly in an organization folder, and every project folder holds only its page, `documents/`, `assets/` and `archive/`; move any stray into the right one (originals to `assets/`, notes to `research/` or `meetings/`).

### Step 11: Size Budgets

Boot and `bin/harold check` warn when a start-up file is over its character budget. `AGENTS.md` defaults to 36,000 characters (`HAROLD_AGENTS_BUDGET` in `office/settings` changes it); other files' budgets are set under `"size_budgets"` in `tools/jobs/housekeeping.json`.

- For each file over budget, move clearly stale sections (superseded, finished, or older than 90 days and not referenced by an active project) into `<same folder>/<name>-archive.md`, leaving a one-line pointer. Never move rules, instructions or anything current; if it cannot get under budget without a judgment call, tell the operator in one line. Nothing is deleted.
- **`AGENTS.md` is all rules: nothing in it is archived.** Move detail (procedures, tables, definitions, reasons, examples) into the playbook, role or reference file that owns it, leaving a one-line pointer; every rule moved must land somewhere, none dropped or reworded away.
- **Heartbeats.** A heartbeat replaces its project page's Current Status and adds to the day's History line; its full text goes to `archive/projects/<slug>-YYYY-MM.md`.

### Step 11a: Project Records

**Size first.** Run `bin/harold check --project-pages`: it measures every active project's page (active as `bin/harold pulse` reads it) against the budgets in `formats/project.md` (Current Status about 700 characters in exactly its seven bullets, warned over 900; Details up to 6,000 characters; the whole page under 12,000 characters and about 120 lines; the numbers are set under `"size_budgets"` → `"project_page"` in `tools/jobs/housekeeping.json`). A finding it marks `block` (50% over budget, or Current Status not the seven bullets) is one close-out will refuse the next time the page changes, so those pages come first. Every page it warns about is rewritten to the format:
- **The full old text goes word for word** to `archive/projects/<slug>-YYYY-MM.md`, linked under History, before anything is cut. Nothing is deleted.
- **Current Status is replaced whole** with the seven bullets and a fresh `_Updated` stamp; dated progress moves to its day's History line.
- **Deeper Details move** to a file in the project's `documents/` folder, which Details summarises in a few sentences and links.
- **Every decision the operator made keeps its meaning and its date**, wherever it lands.
- **A page with a manager** (`manager:` set, the session live) is its manager's to rewrite: the audit asks that manager, through the Chief of Staff, naming the warnings; it never rewrites a managed page itself. The unattended job lists those pages in its report and in one housekeeping note for the Chief of Staff to pass on.

Then, for each active project's page:
- **The top stays current:** what the project is, where it stands (the latest heartbeat), the next step, and the links line (`formats/project.md`).
- **History older than 30 days** is condensed to one line per week (older than six months, one per month), covering what was achieved and every decision the operator made; the full lines move word for word to `archive/projects/<slug>-YYYY-MM.md`, linked from History. Nothing is deleted.
- **The operator's decisions are never summarised away:** each keeps their meaning, its date and where they said it; one they later changed is rewritten in place, the old version moves to the archive file and the change goes on that day's History line (`formats/project.md`).
- **The project's own log** gets the same care from its PM, asked through the Chief of Staff.
- A finished project gets its status updated on the page and `status: archived` in `office/projects.md`; a project on hold needs no change.

Report each page's measures before and after (from `bin/harold check --project-pages`), pages tidied, pages handed to their managers, entries archived, and anything that looked like a lost decision.

### Step 12: Fix List Review

`office/fixes.md` lists checks the operator's corrections call for that are not built yet. Count open items and the oldest date; close an item (`- [x]`, dated) only when its check exists and has been seen to fire; list items older than 14 days with a suggested owner for the Chief of Staff.

### Step 12a: Role and Playbook Review

Covers `roles/` and `playbooks/`; a project's own working rules are its manager's to prune.

1. **Merge duplicates:** fold the smaller into the larger, keeping every rule, and repoint every reference.
2. **Retire the unused** (its project archived, its tool gone, nothing has run it in about three months): move it to `archive/playbooks/` with a one-line reason at its top. Nothing is deleted.
3. **Flag contradictions** between roles, playbooks and `AGENTS.md`, and any instruction stated in two places: list both passages for the operator, without picking one, since a contradiction usually hides one of their decisions.
4. **Report** what was merged, retired and flagged, one plain line each, in the audit report and in `office/briefs/housekeeping-notes.md`.

### Step 13: Report and Record

Write the report into `daily/YYYY-MM-DD-full-audit.md` with the template in `playbooks/clean-up-audit/report-template.md`. If the audit could not run in full, say so and why.

## Rules That Apply Throughout

- **If data is missing:** a step whose source cannot be read is marked skipped in the report, with why. A skipped run with a reason is fine; a silent skip is how weeks of drift accumulate.
- **The schedule.** This audit is the only scheduled housekeeping: a scheduled task in the harness's scheduler on the 1st and 15th (or on demand), never "later". Blocker age is a start-up alert the Chief of Staff acts on, never scheduled; prep and debrief surface through their task's due date, and the calendar is the list of events.
- **Unattended.** With `"cloud": true` in `tools/jobs/housekeeping.json`, the full audit runs as a silent scheduled job following `tools/jobs/housekeeping-prompt.md`: anything that needs the operator (a deletion, an escalation, a debrief prompt, a judgment call) becomes one line in `office/briefs/housekeeping-notes.md`; tasks are read-only; person cards are touched only by Step 9. `bin/harold housekeeping start` gates it and `bin/harold housekeeping finish` commits and pushes.

## What Done Looks Like

No stale dates older than 30 days, no known name inconsistencies, cross-file facts agreeing with their source of truth, no orphans in active folders, working links, tasks and records in sync, start-up files and active project pages within budget (or handed to their managers), and a report in the day's audit note.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: clean-up-audit', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Steps 1-12 run, including 11a and 12a, or each skipped step noted with a reason
- [ ] New error patterns added to `research/terminology.md` (Step 2)
- [ ] Card corrections recorded; ambiguous ones sent to the operator as housekeeping notes (Step 9)
- [ ] Start-up files within budget; `AGENTS.md` detail moved to its owner, never archived (Step 11)
- [ ] `bin/harold check --project-pages` run; every page over budget rewritten to the format, its old text archived word for word, or handed to its manager through the Chief of Staff (Step 11a)
- [ ] Report written to `daily/YYYY-MM-DD-full-audit.md`, stating any skipped or partial run (Step 13)
