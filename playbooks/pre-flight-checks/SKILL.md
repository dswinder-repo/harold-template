---
name: pre-flight-checks
description: "Catch wrong names, dates, facts and filing before any output reaches the operator. Use before any output with names, dates, facts or recommendations: briefs, research, email drafts, meeting prep, filing decisions. Always on, and on every handoff from meeting prep, meeting debrief or document check."
---
# Playbook: Pre-Flight Checks

Most assistant errors are skipped lookups, each cheap to prevent and expensive to repair, because each one costs the operator trust in everything else. This checklist makes the lookups mandatory.

## Steps

### 1. Names, Titles and Organizations

Before using any person, company, title or event name:

- [ ] **Is it spelled correctly?** Check the card first: `bin/harold search "<name>"`, then `people/` and `companies/`.
- [ ] **Does the card agree?** Look the person up (`bin/harold search "<name>"`). The person card and the company card must match on name, title (`role`) and organization (`company`). If they disagree and the evidence settles which is right, fix the card first (the most important update), then the rest; if it does not, say so and ask which is right. Never pick one silently.
- [ ] **Do I actually know what this is?** If not, research it before continuing. Unknown name or entity = stop and research before continuing.
- [ ] **Is it a known contact?** Search the cards and the records before treating anyone as new; also the project pages and any contact lists in the project's `documents/` (`bin/harold where <project>` finds the project).
- [ ] **Did the input come from transcription or voice?** Names from transcripts are frequently wrong. Verify every one.

**If data is missing:** no person card means the name is unverified. Either research it or mark it in the output as unverified (for example `Jane Doe [spelling unverified]`). Never present a guessed spelling as fact.

### 2. Cross-Reference News and Intel

When presenting news or market intel, don't just report it: connect it to what the records already hold.

- [ ] **Does it relate to an existing partnership, agreement or relationship?** Search the records (`bin/harold search "<company or topic>"`), and the partnership documents in the project's `documents/`.
- [ ] **Does it affect an upcoming event?** Check the calendar.
- [ ] **Does it touch an active project?** Check `office/projects.md` (or `bin/harold where <topic>`) and `bin/harold pulse`.
- [ ] **Is there a second-order connection?** Think about a live project, open task, person or upcoming meeting it touches indirectly, and open Blocker tasks (`bin/harold task list`, titles starting "Blocker:").
- [ ] **Hand the news or intel to `playbooks/analyst/SKILL.md`, every time:** the analyst decides whether it changes any record, and applies it.

### 3. Dates and Timelines

Before using any date reference:

- [ ] **What is today, really?** Take it from the header of `bin/harold boot`, which prints today's date and weekday in Harold's time zone (not `date`, which can be UTC in a cloud session). Never infer today's date from file contents or memory.
- [ ] **Is the date correct?** Calculate actual days and weeks from the system date.
- [ ] **Specific beats relative.** Write "Tuesday 14 [MONTH]" rather than "last week". Never use relative time ("last week", "recently") without verifying the actual date it refers to against the system date.
- [ ] **Task dates come from the tasks (the operator's task manager, or `bin/harold task list`), not memory.**
- [ ] **Event dates come from the calendar, not memory.**
- [ ] **Who is where?** Check whether relevant people are travelling (step 4; for example a colleague visiting from another country).

**If data is missing:** if the date cannot be verified, say "date unverified" in the output rather than guessing.

### 4. Context and Location

Before stating where someone is or what they are doing, or making a location- or availability-based suggestion:

- [ ] **Check the calendar** for travel, meetings and leave.
- [ ] **Check recent daily notes** in `daily/` (today and yesterday at minimum).
- [ ] **Check `bin/harold alerts`** for time-bound context (deadlines, follow-ups, blockers).
- [ ] **Don't assume.** If you are not certain, say so or look it up.

### 5. Facts and Grounding

Before stating a figure, metric or claim (no uncited numbers; no inference dressed as fact):

- [ ] **Is it on a card or project page?** If so, cite it (for example "per the company card"). If two files disagree, the source of truth for that kind of fact wins (`playbooks/clean-up-audit/SKILL.md`, Step 3); where it cannot settle the question, ask the operator rather than pick one. Flag the other file for correction.
- [ ] **Is it grounded or speculative?** Separate them visibly. Grounded = came from a file, a card, or a source you just read. Speculative = your inference. Label inference as inference ("likely", "my read is").
- [ ] **Is it stale?** Check the fact's last-updated date. Anything older than the relevant cycle (a quarter for financials, a month for pipeline state) gets a caveat.

**If data is missing:** look it up; if it truly cannot be found, say so and leave it out. Never fill the gap from memory, even with a caveat.

### 6. Where Files Go

Before creating or filing any document, think the categorization through:

- [ ] **Which project does it belong to?** Resolve the folder through `office/projects.md` (`bin/harold where <topic>`). Never hard-code a project path.
- [ ] **Project-specific or cross-project?** A project's documents and files go in its folder (`documents/` or `assets/`); meeting and research notes go in the shared `meetings/` and `research/` homes, with `project:` naming the main project and `projects:` the others, or `project: global` when no project owns them.
- [ ] **Committed event or one under consideration?** Committed → on the calendar, with a prep task. Considering → noted as such in its project's records, not on the calendar.
- [ ] **Does the task match the filing location?** A cross-project brief should not hang off a single project's task.

**If data is missing:** if `bin/harold where` returns nothing, or reports "no clear match" (exit 3, `confident: false`), ask the operator one closed question about where it belongs, then add their answer as an alias in `office/projects.md`.

### 7. Email and Message Drafts

Before presenting any draft (follow-ups must reference real dates and real content from the original outreach):

- [ ] **When was the original outreach sent?** Verify the exact date (the card's Timeline, sent mail, daily notes).
- [ ] **What did the original say?** Reference the actual content, not a paraphrase from memory.
- [ ] **Who is "we"?** Confirm who is attending or participating.
- [ ] **Does it follow the operator's style rules?** Whatever they have set for drafts (a default meeting length, words or punctuation to avoid), kept on their person card; checked here on every draft.
- [ ] **Any earlier corrections?** Check the contact's card and the rules in this playbook.

### 8. Format

- [ ] **Does the output match what was asked for?** A one-line question gets a short answer, not a report.
- [ ] **Is the most important thing first?**
- [ ] **Are open questions and unverified items called out at the end,** not buried in the middle?

### 9. When the Operator Corrects Something

Act on a correction in the same turn, before any other work. A record fix (a wrong name, title, date or detail) is fixed everywhere it appears and recorded nowhere else. Anything else is fixed in the work at hand, and nothing the operator says in the moment becomes a rule. If a correction suggests Harold itself should work differently, the Chief of Staff proposes that to them and changes it only on their yes (`AGENTS.md` → Harold changes only when the operator decides). Do not keep an error log.

## Rules That Apply Throughout

- **Always run before:** presenting a morning brief or daily brief; drafting emails or outreach; presenting research findings; writing meeting prep; filing new documents; presenting news with strategic callouts. It runs before task-specific playbooks finish their output: task playbook (gather and draft) → pre-flight checks → output.
- **Quick version (for simple outputs):**
  1. Any unknown names? → Verify against the records first.
  2. Any dates? → Verify against the system date.
  3. Any figures? → Check each one in the records, code or source now; an unchecked figure is not sent, with or without a caveat.
  4. Any news? → Cross-reference the records.
  5. Any filing? → Resolve through `office/projects.md`.

## What Done Looks Like

Every name, date, figure and filing in the output has been checked against the records or the live source; a name or date that could not be checked is marked unverified, and an unchecked figure is left out; and any correction the operator made has been fixed in the work or record it was about.

## Completion Checklist

When you finish a substantial output (a brief, research, a prep, a document), write this checklist into today's daily note under '## Playbook run: pre-flight-checks', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Every name, title and organization checked against the records, or marked unverified (step 1)
- [ ] News cross-referenced against the records and handed to the analyst (step 2)
- [ ] Every date checked against the system date; no unverified relative dates (step 3)
- [ ] Location and availability claims checked against the calendar and recent daily notes (step 4)
- [ ] Every figure cited to a card or project page, and any figure that could not be checked left out; speculation labeled as speculation (step 5)
- [ ] Filing location resolved through `office/projects.md` (step 6)
- [ ] Drafts checked against the original outreach and the operator's style rules (step 7)
- [ ] Format checked: matches the ask, most important first, open items at the end (step 8)
- [ ] Any correction acted on in the same turn: record fixes made everywhere, nothing else turned into a rule (step 9)
