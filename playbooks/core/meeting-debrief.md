# Playbook: Meeting Debrief

**Purpose:** Capture a meeting's outcomes and file them into the cards, vault, tasks and facts so nothing is lost.
**Trigger:** "just finished [meeting]", "debrief [name]", "had a call with", "meeting notes", "here's the transcript", pasted notes or a transcript, a forwarded email, or any mention of a completed meeting with a contact.

---

## Inputs

The operator may provide any of:
- **Raw notes** typed during or after the meeting
- **A transcript** from a meeting-notes tool
- **A recording** to be transcribed first
- **A quick dump** of unstructured thoughts about how it went
- **A forwarded email** with commitments in it

Harold processes whatever is provided, then **asks follow-up questions only for the gaps**.

---

## Debrief Questions

1. **"How did it go?"** Vibe check (good / meh / rough) plus 1-2 sentences.
2. **"What did you learn?"** Key insights, surprises, new context.
3. **"What do they need from us?"** Their asks, concerns, blockers.
4. **"What do we need from them?"** Our asks, information gaps.
5. **"What's the next step, and when?"** Follow-up action and timing.

**If notes or a transcript were provided:** extract first, then ask only what is still missing.

**Example flow:**
```
The operator:   "Just finished with Jane Doe from Acme Corp. Transcript: [paste]"
Harold:   [extracts key points]
Harold:   "Got it. Looks like she's interested but wants two customer case studies.
           A few quick questions:
           - Overall feel: good momentum?
           - Did she mention timing for a follow-up?
           - Anything she needs from us before the next conversation?"
```

---

## Steps

### 0. Find the cards
For each attendee, open their `people/<Name>.md` card. **No card** → run `playbooks/core/contacts.md` for them first (it does the duplicate check). Cards are written directly in the files.

### 1. Process input
- **Projects come from the conversation, never from who was on the call.** Read the whole conversation and list every project it actually discussed (`bin/harold where <topic>` for each topic, not for each person): one call can cover one project or several, and one person may talk about many. Everything below is filed to the projects on that list.
- **Notes / transcript:** extract attendees, topics, decisions, action items, and asks from both sides. Every AI transcription source contains errors: AI transcription mangles product names, agency names and years, so reconcile every name and year against the vault and human-written sources (emails, documents), which are the ground truth. The meeting note carries the full AI summary verbatim and the transcript where the source exposes it, never only a summary line and a link: filing must not depend on the source tool keeping the note.
- **Recording:** transcribe, then extract.
- **Just a trigger** ("debrief Jane Doe"): ask the debrief questions directly.

### 2. Ask clarifying questions
Target the gaps only. Never re-ask what the notes already answer.

### 3. Log the interaction
Immediately after processing, for each attendee you track, in their card (step 5): set `last_contact` to the meeting date and add one Timeline line linking the meeting note, with the key takeaways in a sentence or two, not the transcript. `bin/harold cold` reads `last_contact` for freshness; no manual cadence update is needed.

### 4. Create tasks (automatically, never on request)
Meetings are not tasks: they live on the operator's calendar, and attending one never gets a task card; prep or follow-up work that comes out of a meeting can. Every commitment in the input becomes a task, without asking the operator first: something the operator said they would do, and something someone owes them. Other people's action items (to each other, to third parties, or a colleague's own work) are not the operator's tasks: The operator is not their assistant. They stay in the meeting note marked `(no task: their own action, not the operator's)`. This applies to pasted call notes, transcripts and forwarded emails alike. (Harold does not read email on its own; it acts on what is pasted or forwarded.)
1. **Check what is open first** so nothing is created twice: `bin/harold task list`. **If tasks live in the operator's own task manager** (`HAROLD_TASKS` in `office/settings`), create, update and read them there through the harness's connector instead of making a card, and link to the task from notes. Nothing is synced. Each task's URL or key goes in the note's Action Items in place of an H-n ID.
2. **One task card per commitment** in `tasks/`, in the format of `playbooks/record-formats/task.md`: title, project (or `global`), due, urgency, people, source (the meeting note), and the next free H-n ref. `bin/harold task create "<title>" --project <name> --due YYYY-MM-DD` also creates the card. Title: The operator's own to-dos as a plain action ("Send the case studies to Jane Doe"); things owed to them as "Follow up: <who> owes <what>". Due date when stated or clearly implied ("by Friday", "next week"); project from `bin/harold where <topic>`, always: a task is never created without one, and `global` stands for work that belongs to no project.
3. **Name the contact under `people:`** when the follow-up is tied to one ("Schedule follow-up with Sam Lee"); set the person's `next_followup` in step 5.
4. **Write each task ID into the meeting note's `## Action Items`** (step 7), one item per commitment: `- [ ] Send the case studies to Jane Doe, due 2026-10-10 (H-42)`. A task URL works in place of the ID. An item that should not become a task says why: `(no task: <reason>)`. `bin/harold close` blocks on any item under that heading in a meeting note changed this session that has neither.
5. **Say what was created**, one line per task: ID, title, due date.

### 5. Update the relationship
In each attendee's `people/<Name>.md` card, per `playbooks/core/contacts.md` (Every interaction), in the format of `playbooks/record-formats/person.md`:
1. **Frontmatter:** `last_contact` to the meeting date; `next_followup` to the next agreed date; `warmth` if the meeting changed closeness (e.g. Cold → Lukewarm after a good intro, Warm → Hot after deep engagement); `last_updated` to today.
2. **Pipeline `stage`:** if the meeting *established a purpose* ("they want to pilot", "they're considering investing"), set the stage and write the purpose in Where Things Stand. If it moved an existing purpose, move the stage; if it ended one, set Dormant. Never set a stage the conversation didn't establish.
3. **Evolve the card, don't just append:** correct any facts that changed (role, company, focus), rewrite **Where Things Stand**, and add one Timeline line linking the meeting note. Update the company card the same way when the organisation moved.

For every project the conversation discussed (step 1), update that project's page (`<folder>/<Folder Name>.md`, the map entry's `card:`) with what was said about it: progress, direction, next step. Where a project keeps a profile page for each counterparty (an investor, a client), update it too: status, next step, and any facts that changed.

### 6. Extract atomic facts → the card or project page they concern

| Fact type | Example | Goes to |
|-----------|---------|---------|
| Preferences | "Prefers morning calls", "Email, not chat" | the person card |
| Commitments | "Will send the intro by Friday" | a task, and the person card |
| Relationships | "Knows Sam Lee at Globex", "Introduced by Jane Doe" | both person cards |
| Constraints | "Doesn't do pre-revenue", "Budget frozen until Q3" | the person or company card |
| Numbers | "Fund is $50M", "Team of 40" | the company card or project page |
| Terminology | Correct spelling of a name, title, company | the card, and `research/terminology.md` |

**If a fact contradicts an existing entry:** update that entry with the new date. Don't add a duplicate.

### 7. Vault notes
- **Always** create `<project folder>/meetings/YYYY-MM-DD-<contact-slug>.md` (the folder of the project the meeting was mostly about, from the map entry's `folder:`; `research/meetings/` when it belongs to none) in the format of `playbooks/record-formats/meeting.md` (a second debrief of the same meeting merges into its note): attendees, decisions, action items (each with its task ID from step 4), and `[[wiki-links]]` to people and companies.
- If the meeting surfaced market, competitor or strategy intel, merge it into the existing intel note on that topic, or create `research/<topic-slug>.md` in the format of `playbooks/record-formats/intel.md` (mark it durable or timely) and run `playbooks/core/analyst.md` on it.

### 8. Draft the follow-up (if needed)
Reference specific points from the conversation, include any promised materials, end with a clear next step. Check first whether earlier outreach exists: a follow-up is structured differently from a first contact. Use verified dates (never "last week"), a 30-minute default meeting, and "we" only for who is actually attending. **Draft only; the operator sends it.**

### 9. Update the project page
Where the outcome changes where the project stands, rewrite that part of the project's page in place (`playbooks/record-formats/project.md`). The meeting note and the daily note carry the rest.

### 10. Schedule the next touch
- A scheduled meeting → the calendar (an invite), and the project page if project-specific.
- A dated reminder or deadline → a task card with its due date. `bin/harold alerts` works its alert out from that card.

### 11. Log the session
Append to today's `daily/YYYY-MM-DD-<slug>.md` (or `bin/harold file daily <slug> "<text>"`): who was met and what was filed where.

---

## Templates

### Timeline line (for the person and company cards)
```markdown
- **YYYY-MM-DD** — [one sentence: what happened and what was agreed] ([[YYYY-MM-DD-meeting-slug]])
```
The detail (takeaways, asks, next step) lives in the meeting note; the card's **Where Things Stand** carries the current next step.

### Follow-up email (investor or buyer)
```
Subject: Great connecting — [specific reference]

[Name],

Thanks for taking the time today. [Reference a specific point from the conversation].

As discussed, I'm sending over [promised materials]. [One line restating the value most relevant to their interest].

[Clear next step + timeline].

Best,
The operator
```

### Follow-up email (partner or government body)
```
Subject: Following up — [topic from the meeting]

[Name],

Appreciate the conversation today. [Reference their priority or challenge].

[How our work connects to their goals]. I'd love to [specific next step].

[Clear ask + timeline].

Best,
The operator
```

---

## Success criteria

- No meeting insight is lost to memory
- Every action item is a task card
- Relationship context builds over time instead of being overwritten
- Follow-up happens inside the right window
- Future prep briefs can cite past conversations

---

## Completion checklist

- [ ] A card found (or intake run) for every attendee
- [ ] A task card for every commitment, created without asking (open tasks checked first), naming the contact under `people:`; every `## Action Items` line carries its task ID
- [ ] Each `people/` card evolved: `last_contact`, `next_followup`, warmth, `last_updated`, Where Things Stand, one Timeline line; stage set/moved only if the conversation established it
- [ ] Atomic facts on the cards and project pages (contradictions updated, not duplicated)
- [ ] meeting note created in the project's `meetings/` folder; intel note + analyst run if applicable
- [ ] Follow-up drafted if needed (not sent)
- [ ] Project page updated where the outcome changes it
- [ ] Next touch scheduled (events or a task card)
- [ ] Today's `daily/` note updated

