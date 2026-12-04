# Playbook: Knowledge Base Health Check

**Purpose:** Keep the knowledge base accurate, consistent and fresh: a clean-up audit on the 1st and the 15th.
**Trigger:** A scheduled task on the 1st and the 15th of the month (the full audit). On demand: "run health check", "audit the knowledge base", after a restructure or file migration.

---

## How the Schedule Works

The clean-up audit runs as a scheduled task on the 1st and the 15th (or on demand), not "later". It ends by writing what happened in the day's report, including a skipped run and why: a skipped run with a reason is fine; a silent skip is how weeks of drift accumulate.

**Unattended (cloud housekeeping).** With `"cloud": true` in `tools/jobs/housekeeping.json`, the full audit runs as a silent scheduled job: a scheduler running `tools/jobs/housekeeping-prompt.md` (any scheduler your tools offer will do). Sessions then see them as notes, not due work. The job follows this playbook with the limits in that prompt: anything that needs the operator (a deletion, an escalation, a debrief prompt, a judgment call) becomes one line in `office/briefs/housekeeping-notes.md` for the next morning brief; task cards are read-only; person cards are touched only by Step 9, within its limits. `bin/harold housekeeping start` is the gate, and `bin/harold housekeeping finish` commits and pushes what the job changed.

About the knowledge: it is plain markdown (`people/`, `companies/`, `research/`, `daily/`, `projects/`). Obsidian is an optional viewer, not a requirement. Search it with `bin/harold search "<query>"` (full-text over all markdown in the workspace; run `bin/harold index` first if results look stale).

---

## Scheduling

The clean-up audit in Part 2 is the only scheduled housekeeping, and it runs on the 1st and the 15th. Blocker age and event prep are alerts in the Chief of Staff's start-up, which the Chief of Staff acts on; alerts are worked out from the cards each time and are never scheduled.

---

## Part 2: Clean-up Audit (1st and 15th of the month)

### Step 1: Date and freshness audit

| File | Check for |
|------|-----------|
| The calendar and event prep and debrief tasks | Events that ended with the debrief task still open; prep tasks missing for events under 10 days out |
| Blocker tasks in `tasks/` | Open Blocker tasks older than 14 days with no decision recorded; `blocked_by` refs that name a closed or missing task |
| Project READMEs (via `office/projects.md`) | Status indicators, "Last updated" dates |

**Action:** update stale dates, archive past events, close resolved blockers.

### Step 2: Name and spelling consistency

Known error-prone names (transcripts and voice input are the usual source; add a row every time a misspelling is caught):

| Correct | Common errors |
|---------|---------------|
| *(add a row each time a misspelling is caught)* | |

**Search for each error pattern:**
```bash
grep -ri "<wrong spelling>" .
bin/harold search "<wrong spelling>"
```

**Action:** fix every hit. Check the person's card too; a wrong spelling there spreads into every draft.

### Step 3: Cross-file consistency

Key facts appear in several files. Check they agree, and fix downstream files from the source of truth. The full cascade and validation rules live in `tools/jobs/sync-map.md`; the table below is the short version:

| Fact | Where it appears | Source of truth |
|------|------------------|-----------------|
| Active blockers | Blocker tasks, the `blocked_by` line of the tasks they hold up, project pages | the Blocker task |
| Upcoming events and dates | The calendar, project pages | The calendar |
| Contact names, titles, organizations | `people/`, `companies/` | The person card and its company card must match; if they differ, ask the operator |
| Recurring meeting schedule | the calendar | the calendar |
| Key metrics and figures | the company card, project pages | the company card |
| Project list and folders | `office/projects.md` | `office/projects.md` |

**Action:** reconcile each discrepancy at the source, then propagate it using the cascade rules in `tools/jobs/sync-map.md`.

### Step 4: Orphaned files

Look for files that:
- are not referenced from any README, office file, `office/projects.md` or note;
- have no clear purpose;
- duplicate another file.

Check especially the workspace root (**it should contain only directories**: loose deliverables go into the right project folder, usually under `projects/<Organization>/<Project>/`), any shared folder inside an organization (these often collect orphans), and any `archive/` folder (make sure nothing active is sitting there).

**Action:** move misplaced files, update references, and list true orphans for the operator to confirm deletion.

### Step 5: Link integrity

- Cross-references between project READMEs.
- Playbook references in `playbooks/README.md` and in `AGENTS.md`.
- Wiki-links (`[[...]]`) in vault notes: every target should exist.
- File paths mentioned in office files and playbooks.

**Action:** fix broken links; create the missing vault note if the link is right and the note should exist.

### Step 6: Task card sync

Compare the knowledge base with the task cards in `tasks/` (`bin/harold task list`):
- Are active tasks reflected in the relevant project docs?
- Are completed tasks marked done everywhere they appear?
- Do task descriptions match the knowledge base context? Does every task belong to its project?

**Action:** sync discrepancies. The task card is the source of truth for task state.

### Step 7: Time-sensitive external references

Some things the knowledge base cites can quietly stop being true: programs that are wound down, regulations that change, prices, organizations that merge or close, people who change roles. A cited source that no longer exists damages credibility in anything sent outside.

| Check | Action |
|-------|--------|
| Any reference known to be defunct still cited in active docs? | Remove it, or add a dated historical caveat |
| Any reference with uncertain status cited without a caveat? | Add a status note |
| Any reference not verified in 60+ days? | Re-verify (web search or source check) and record the date on the card |

**Action:** update the affected docs and the verified dates.

### Step 8: Vault hygiene

**8a. Orphaned notes.** Vault notes with zero incoming links:
- people nobody references → check they are still relevant;
- intel not linked from any daily, decision or meeting note → link it or archive it;
- companies with no people or meetings linked → check relevance.

Action: add missing `[[links]]`, or move truly orphaned notes to `archive/`.

**8b. Frontmatter consistency.**
- People: `tags: [person]`, `type` (exactly one, from your own list, e.g. investor, partner, founder, team, other), `labels`, `company`, `role`, `warmth` (Hot, Warm, Lukewarm, Cold or empty), `status`, `last_updated`.
- Companies: `tags: [company]` plus a category.
- Intel: `tags: [intel]`, `type: durable` or `type: timely`, `status: active` or `status: superseded`; optional `source:`, `relevance:`. Normalize non-standard values (for example `durable-insight` → `durable`).
- Decisions: `tags: [decision]`, `status: active` or `status: superseded`.
- Meetings: `tags: [meeting]`. Daily notes: `tags: [daily]`.

Action: fix non-standard values; add missing frontmatter.

**8c. Stale daily notes.**
- Older than 30 days → skim for decisions or intel that were never extracted into their own notes; extract them.
- Older than 90 days → archive to `archive/daily-YYYY-MM/`, batched by month.

**8d. Superseded decisions.** For each decision with `status: active`, check whether a newer decision replaced it. If so, set `status: superseded` and add `superseded_by: [[newer-decision]]`.

**8e. Broken wiki-links.** Find `[[links]]` whose target does not exist. Create the note if it should exist; otherwise fix the link.

**Tidying is not a contact update.** Tag, link, date and formatting fixes on `people/` cards are housekeeping: they do not change `last_updated`, warmth or status, (`bin/harold close` ignores them).

### Step 9: Card Consistency

**Purpose:** Keep each person card's frontmatter saying what the latest notes say about the person.

**Compare** every `people/` card whose type is not `team`: its `company`, `role`, `email`, `last_contact` and `next_followup` against its latest Timeline line and the dated meeting and daily notes that mention the person. Correct the card when the notes clearly show the right value:

| Case | Correction |
|---|---|
| Title, company, email, phone or location changed in the notes, card still has the old value | Update the card field |
| Name spelled differently, and the notes settle which is right | Correct the card and any other spelling |
| `last_contact` older than the newest meeting or Timeline entry | Set it to that date |
| `next_followup` already passed with a later interaction on record | Update or blank it |
| Warmth differs **and** logged interactions clearly support one value | Align the card to the evidence |

**Never:** add Timeline lines, change `stage`, create tasks, or merge or delete cards. Anything ambiguous (two plausible values, a possible duplicate, warmth without clear evidence) is not corrected: it goes to the operator as one line in the housekeeping notes.

**Record:** list every correction (card, field, old → new, the evidence file) in the audit's daily note.

### Step 10: Raw inbox

Material goes straight to its project or `research/`. Check that no source sits loose at the workspace root or directly in an organization folder; move any into its project's `assets/` or `research/`.

### Step 11: Size budgets (slim-down)

Every session loads a few files at startup, so their size is a cost paid on every boot. `bin/harold boot` and `bin/harold check` warn when one is over its character budget (the defaults are `AGENTS.md` 36k, set with `HAROLD_AGENTS_BUDGET` in `office/settings`, and the playbooks index 15k; change any of them under `"size_budgets"` in `tools/jobs/housekeeping.json`).

For each file over budget, move the sections that are clearly stale (superseded, finished, or older than 90 days and not referenced by a project `bin/harold pulse` lists as active) into an archive file beside it, `<same folder>/<name>-archive.md`, leaving a one-line pointer where they were. `bin/harold search` still finds them; sessions no longer load them. Never move rules, instructions or anything current. If a file cannot get under budget without a judgment call, leave the rest and tell the operator in one line. Nothing is deleted.

**`AGENTS.md` is different: it is all rules, so nothing in it is archived.** When it is over budget, move detail (procedures, tables, field definitions, reasons and examples) into the playbook or reference file that owns it, editing the rule in place there, and leave a one-line pointer in `AGENTS.md`. Keep in `AGENTS.md` only what every session needs every time. Every rule moved must land somewhere: none is dropped or reworded away.

**Heartbeats.** A heartbeat replaces the Current Status section on its project's page (the map entry's `card:`, in the project's folder) and adds to the day's History line; its full text goes to `archive/projects/<project>-YYYY-MM.md`. Older pages may still carry `### Heartbeat` sections: Step 11a folds them into History and the archive. A project with no page still writes to `office/logs/heartbeats/<project>.jsonl`, which `bin/harold close` rolls as before.

### Step 11a: Project records

Keep every active project's record tidy without losing anything that matters. For each project page (each map entry's `card:`) whose project `bin/harold pulse` lists as active:
- **Top of the page stays current:** what the project is, where things stand (the latest heartbeat), the next step, and links to its code repository (if it has one), desk and tracker. Fix anything stale.
- **History lines older than 30 days** are condensed to one line per week (older than six months, one per month), covering what was achieved and any decision the operator made. Leftover `### Heartbeat` sections move word for word to `archive/projects/<project>-YYYY-MM.md`, linked from History. Nothing is deleted.
- **The operator's decisions are never summarised away.** Each keeps their meaning, its date and where they said it. One they have replaced is marked as replaced, with the date, and is never silently dropped.
- **The project's own log** (in its project folder) gets the same care from its PM, asked through the Chief of Staff: answered questions closed with their answer, finished work rolled into history, their decisions left intact.
- A project that has finished gets its status updated on the page and `status: archived` in `office/projects.md`. Paused needs no change: active and quiet are derived.
Report pages tidied, entries archived, and anything that looked like a lost decision.

### Step 12: Fix list review

**Purpose:** `office/fixes.md` lists checks that the operator's corrections call for and that are not built yet. Boot prints a line when items have waited more than 7 days.

1. **Count** open items and the oldest date; put both in the report.
2. **Close** an item (`- [x]`, with the date) only when the check exists and has been seen to fire.
3. **List** items older than 14 days with a suggested owner.

### Step 12a: Playbook review

**Purpose:** keep the playbooks few, current and consistent. New playbooks are added as work recurs (each with the operator's yes), so without pruning they drift into duplicates, contradictions and dead ones. Covers `playbooks/core/` and any `playbooks/engagements/`; project playbooks in project repos are their managers' to prune.

1. **Merge duplicates.** Two playbooks covering the same work become one: fold the smaller into the larger, keeping every rule, and point every reference (AGENTS.md, `playbooks/README.md`, other playbooks) at the survivor.
2. **Retire the unused.** A playbook for work that no longer happens (its project finished or archived, its tool gone, nothing has run it in about three months) moves to `archive/playbooks/` with a one-line reason at its top, and its index line goes. Nothing is deleted.
3. **Flag contradictions.** Where two playbooks, or a playbook and AGENTS.md, say different things, list both passages. Don't pick one: a contradiction usually hides a decision of the operator's, so it goes to them.
4. **Report** what was merged, retired and flagged, in one plain line each, in the audit report and in `office/briefs/housekeeping-notes.md`, so it reaches them in the next morning brief.

### Step 13: Report and record

- Write the report (template below) into today's daily note: `daily/YYYY-MM-DD-kb-health.md`.
- If it could not run in full, say so in the report, with why.

---

## Health Check Report Template

```
## Knowledge Base Health Check: [Month Year]

**Run date:** [YYYY-MM-DD]
**Run by:** Harold

### Summary

| Category | Status | Issues found | Actions taken |
|----------|--------|--------------|---------------|
| Date freshness | OK / Warn / Fail | [n] | [brief] |
| Name consistency | OK / Warn / Fail | [n] | [brief] |
| Cross-file consistency | OK / Warn / Fail | [n] | [brief] |
| Orphaned files | OK / Warn / Fail | [n] | [brief] |
| Link integrity | OK / Warn / Fail | [n] | [brief] |
| Task card sync | OK / Warn / Fail | [n] | [brief] |
| External references | OK / Warn / Fail | [n] | [brief] |
| Vault hygiene | OK / Warn / Fail | [n] | [brief] |
| Card consistency | OK / Warn / Fail / Skipped | [n] | [brief] |
| Fix list | OK / Warn | [n open] | [oldest] |
| Loose sources | [n] moved | | |

### Issues found

1. [Issue] - [file] - [action taken]

### Recommendations

- [Structural improvements]
- [New error patterns to watch]

### Next check

Next audit: [the next 1st or 15th].
```

---

## Adding to the error-pattern list

When a new spelling or consistency error is found:

1. Add the correct and incorrect forms to the table in Part 2, Step 2.
2. Search for and fix every existing instance (`bin/harold search`, `grep`).
3. If the operator had to point it out, fix the rule or add a check (`playbooks/core/pre-flight-verification.md` → Where errors are recorded).

---

## Success criteria

- No stale dates older than 30 days.
- Zero known name inconsistencies.
- Cross-file facts agree with their source of truth.
- No orphaned files in active folders.
- Internal links work.
- Task cards and knowledge base in sync.

---

## Completion checklist

**Clean-up Audit (1st and 15th)**
- [ ] Steps 1-12 run, including 11a project records (or each skipped step noted with a reason)
- [ ] Startup files within their size budgets; `AGENTS.md` over budget means detail moved to its owning playbook (Step 11), never archived
- [ ] Report written to `daily/YYYY-MM-DD-kb-health.md`
- [ ] New error patterns added to Part 2, Step 2
- [ ] A skipped or partial run stated in the report, with why


