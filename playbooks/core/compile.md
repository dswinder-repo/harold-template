# Playbook: Compile / Recompile Knowledge Base

**Purpose:** Turn saved sources into structured knowledge, or re-synthesize one topic from everything known.
**Trigger:** "/compile", "compile", "process these sources", "/compile [topic]", "recompile [topic]".

---

## Where sources live

There is no inbox (folder plan, 25 Nov). A source the operator drops is saved in its project's folder (`assets/` or `research/`), or in `research/` when it belongs to no project, and processed in the same turn: identify what it is; new contacts go to `contacts.md`; meeting notes or a transcript go to `meeting-debrief.md` and then the analyst sweep (`analyst.md`) runs on its own, without waiting to be asked; intel goes to `analyst.md`; a document for review is analysed, and queued for `document-qc.md` if it is going outside. Link the source from every record it produced. Never ask "what do you want me to do with this?": save it, process it, then confirm what was done. Mode 1 below is for a batch of sources they point at; it never runs on its own.

---

## Mode 1: Process new raw sources

### Step 1: Scan

1. List the sources the operator pointed at.
2. Sort oldest first.
3. Tell the operator: "[N] sources: [list]." Confirm which to process if the list is long.
**If a file can't be read** (binary, corrupt, not downloaded from cloud storage): list it as unreadable and move on; don't mark it compiled.

### Step 2: Compile each source

For each source:

1. **Read the whole thing.** Understand what it contains before filing anything.
2. **Classify it.** Which domain does it touch (a person, a company, a market, product, regulation, an event, a decision)?
3. **Extract structured knowledge:**
   - key facts, figures, quotes;
   - people mentioned (search the vault with `bin/harold search "<name>"` first; don't treat known contacts as new);
   - companies and organizations;
   - dates, deadlines, events;
   - implications for active projects.
4. **File it:**
   - People → create or update `people/<name>.md` (frontmatter: `tags: [person]`, `type`, `labels`, `company`, `role`, `warmth`, `status`, `last_updated`). A person merely mentioned in an article is not a contact; don't create person cards or pipeline stages from a source document. Add them via intake only if the operator wants to track them.
   - Companies → create or update `companies/<name>.md`.
   - Intel / analysis → `research/YYYY-MM-DD-<topic>.md` (`tags: [intel]`, `type: durable|timely`, `status: active`, `source:`).
   - Decisions and direction → the project page they belong to (the map entry's `card:`, `<folder>/<Folder Name>.md`; Details and History; `playbooks/record-formats/project.md`).
   - Durable figures → the card or project page they concern.
   - Project-specific material → the project's folder, resolved through `office/projects.md` (`bin/harold where <topic>`). Never hard-code a project path.
   - Where a project stands → the project's page, only if material.
   - Time-sensitive items → a task card with a due date (`bin/harold alerts` works its alert out from it).
   - Upcoming events → the calendar, with a prep task (`playbooks/core/event-prep.md`).
5. **Mark it compiled.** Add frontmatter to the raw file:
   ```yaml
   ---
   compiled: true
   compiled_date: YYYY-MM-DD
   compiled_to:
     - research/YYYY-MM-DD-topic.md
     - companies/acme-corp.md
   ---
   ```
   For files that can't hold frontmatter (PDFs, images), write a sidecar note beside the file, `<filename>.md`, with that frontmatter.
6. **Run an analyst sweep** if the source contains strategic intel (`playbooks/core/analyst.md`).

### Step 3: Report

One line per source: what it was and where it went. Then log the session in today's daily note: `bin/harold file daily compile "<N> sources compiled: ..."`.

---

## Mode 2: Recompile a topic

When called with a topic (for example `/compile acme-corp`):

### Step 1: Gather every source

1. Source files on the topic (compiled or not).
2. Existing vault notes: `bin/harold search "<topic>"`.
3. Project docs mentioning it (via `office/projects.md`).
4. The person or company card, with its Timeline, if it's a person or company.
5. Related task cards (`bin/harold task list`).

**If a source is unreachable:** continue with what's available and say which sources were missing in the report.

### Step 2: Synthesize

1. **Read everything.** Build the complete picture.
2. **Find gaps.** What's missing, contradictory or stale?
3. **Rewrite the primary vault note(s)** with the full accumulated context. This is a fresh synthesis, not an append. Keep the frontmatter valid and update `last_updated`.
4. **Update backlinks.** Related notes should link to the recompiled note.
5. **Update project pages** only if the synthesis changes material facts.

### Step 3: Report

- What was recompiled.
- Key new insights from the synthesis.
- Gaps (things to research or ask the operator about).
- Files created or updated.

Log it in today's daily note (`bin/harold file daily compile "<summary>"`).

---

## When to recompile

| Signal | Action |
|--------|--------|
| 3+ raw sources on one topic in a week | Recompile that topic |
| A question needed 4+ vault files to answer | Recompile that topic afterwards |
| The monthly health check finds inconsistencies in a topic | Recompile it |
| A major event completed (call, meeting, milestone) | Recompile the person, company or project |
| Before an important meeting | Recompile the contact's profile |

---

## Output

- Sources marked `compiled: true` with destination paths.
- Vault notes created or rewritten.
- Cards and project pages updated where material.
- A compilation summary in chat and in the daily note.

---

## Completion checklist

- [ ] Ran only because the operator asked (never auto-compiled at boot)
- [ ] Every processed source read in full
- [ ] Known people and companies checked in the vault before creating anything new
- [ ] Knowledge filed to the right vault folders; project material resolved through `office/projects.md`
- [ ] No person cards or pipeline stages created from mere mentions
- [ ] Each processed source marked `compiled: true` with `compiled_date` and `compiled_to` (or a sidecar note)
- [ ] Unreadable files listed, not marked compiled
- [ ] Analyst sweep run for strategic intel
- [ ] Summary reported and logged in `daily/`

