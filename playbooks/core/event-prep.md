# Playbook: Event Prep & Debrief

**Purpose:** Prepare for events before they arrive, capture well on the day, and debrief afterwards so nothing is lost.
**Trigger:** The Chief of Staff's start-up alerts that an event is less than 10 days out with its prep task open or missing, or a meeting is under 24 hours away with no prep; "prep me for [event]"; "debrief [event]"; an event's end date has passed with the debrief open.

---

## Where events live

The calendar is the only list of events (read it through the calendar connector; never keep a copy in the workspace, because a copy goes stale silently). Everything else about an event lives on its project page: the prep status, the debrief due date, the prep brief and the debrief note. Do not hardcode events in this playbook or anywhere else.

- **Prep status:** `Not Started`, `In Progress` or `Complete`, written in the event's prep task (a task card, `bin/harold task create "Prep for <event>" --project <name> --due <date>`) and the project page's Current Status.
- **Debrief due:** end date + 2 days, as the due date of a debrief task created when prep starts.
- The event-prep and debrief tasks are the record: when the task is done, the step is done. **If tasks live in the operator's own task manager** (`HAROLD_TASKS` in `office/settings`), create, update and read them there through the harness's connector instead of making a card, and link to the task from notes. Nothing is synced.

The Chief of Staff's start-up reads the calendar and the task list and alerts on an event less than 10 days out whose prep task is open or missing; the Chief of Staff acts on the alert (this playbook) and tells the operator. An event that has ended with its debrief task open prompts the debrief.

**If data is missing:** an event with no dates cannot be scheduled against. Ask the operator for the dates. An event with no project: resolve it through `office/projects.md` (`bin/harold where <topic>`) or ask.

---

## Part 1: Pre-Event Prep

### Inputs
- The event on the calendar and its prep task.
- The event website or agenda, if available.
- Project context: resolve the folder through `office/projects.md`.
- Notes from the last edition, if it is a repeat event (`bin/harold search "<event name>"`).

**If inputs are missing:** write the brief with what exists and list the gaps at the top ("agenda not yet published", "attendee list unknown").

### Steps

1. **Pull event context.** Dates, location, format, key sessions and speakers, attendee list if available. Create the prep task and the debrief task, and mark the prep task started.

2. **Identify goals.**
   - Business goals: meetings, partnerships, deals.
   - Content goals: what to capture (trends, quotes, observations) for later writing.
   - Relationship goals: who to meet or reconnect with. For each person, check the person's card (`people/`) for warmth, history and any open pipeline entry.

3. **Write the prep brief** using the template below. Save it in the project's folder (resolved through `office/projects.md`), for example `<project>/notes/YYYY-MM-DD-<event>-prep.md`. Run `playbooks/core/pre-flight-verification.md` over it before presenting.

4. **Logistics checklist.** Travel, lodging, meetings confirmed, materials. Flag anything unconfirmed to the operator; do not book or pay for anything.

5. **Capture setup.** Note-taking method ready, a way to capture contacts, any recording or photo permissions clear.

6. **Mark it.** When the brief and logistics are done, set Prep Status to `Complete` and mark the prep task done; note it in the daily note ("Prep brief written; 3 meetings confirmed"). If prep can't finish this session, leave Prep Status `In Progress` with the reason in the prep task; the start-up alert fires again next session.

### Pre-event brief template

```
## EVENT PREP: [Event Name]
**Dates:** [date range]
**Location:** [city, venue]
**Format:** [conference / meeting / trade show / etc.]
**Gaps:** [anything not yet known]

### GOALS

**Business:**
1. [specific outcome: meeting, partnership, deal]

**Content:**
1. [what to capture: trends, quotes, observations]

**Relationships:**
1. [who to meet: name, why]
2. [who to reconnect with]

### KEY SESSIONS / AGENDA

| Time | Session | Why attend | Capture |
|------|---------|------------|---------|
| [time] | [session] | [relevance] | [what to note] |

### PEOPLE TO FIND

| Name | Org | Warmth | Why | Approach |
|------|-----|--------|-----|----------|
| Jane Doe | Acme Corp | Warm | [goal] | [how to connect] |

### LOGISTICS

- [ ] Travel: [details]
- [ ] Lodging: [details]
- [ ] Ground transport: [details]
- [ ] Meetings confirmed: [list]
- [ ] Materials: [deck, cards, etc.]

### CONTENT ANGLES TO WATCH

1. **Industry Operations:** [what to look for]
2. **Regional Trade:** [what to look for]
3. **Contrarian takes:** [what conventional wisdom to test]

### DAILY RHYTHM

**Morning:** [plan]
**Afternoon:** [plan]
**Evening:** [plan]
**Nightly:** 10-minute voice memo or notes capturing the day's highlights
```

---

## Part 2: Day-of

Harold's job on event days is to make capture cheap:

- Keep the prep brief one search away (`bin/harold search "<event name>"`).
- When the operator sends quick notes ("met Sam Lee from Globex, wants a follow-up on pricing"), append them to today's daily note: `bin/harold file daily <event-slug> "<note>"`. Don't process them onto cards mid-event unless asked; the debrief does that properly.
- At the end of each event day, if the operator is in a session, ask for the day's highlights and append them to the same daily note. Nothing runs this on a schedule.

---

## Part 3: Post-Event Debrief

### Trigger
- "Debrief [event]", or the operator says the event is over.
- An event's debrief task is due or overdue and still open. The morning brief checks the calendar for an event that ended with no debrief and offers it.

### Steps

1. **Capture raw impressions.** Ask the operator: what stood out, what surprised you, who was interesting? Pull the day-of notes from `daily/`.

2. **Process contacts.** For each person met:
   - Check the vault first; don't treat known contacts as new.
   - New people → run `playbooks/core/contacts.md`.
   - File each on the person's card (`playbooks/core/contacts.md`): `last_contact`, Where Things Stand, one Timeline line, warmth, `last_updated`.
   - Pipeline: only add a pipeline entry if a conversation established a purpose. Never auto-place someone because you met them.

3. **Create follow-up tasks** as task cards (`bin/harold task create`): thank-you notes within 48 hours, meeting requests within a week.

4. **Extract content.** Identify 2-3 content pieces from the observations; draft hooks or outlines; save them in the project folder.

5. **Update the knowledge base.**
   - New intel → `research/YYYY-MM-DD-<topic>.md`; if it's strategic, run `playbooks/core/analyst.md`.
   - Durable figures → the card or project page they concern.
   - Lessons for next time → the debrief note (below) so the next edition's prep finds them.

6. **Write the debrief note** to `<project folder>/meetings/YYYY-MM-DD-<event>-debrief.md` using the template below.

7. **Close it out:** mark the debrief task done.

### Post-event debrief template

```
## EVENT DEBRIEF: [Event Name]
**Dates attended:** [dates]
**Debrief date:** [YYYY-MM-DD]

### TOP TAKEAWAYS
1. [most important insight]
2. [second]
3. [third]

### NEW CONTACTS

| Name | Org | Context | Follow-up | Priority |
|------|-----|---------|-----------|----------|
| Sam Lee | Globex | [how met, what discussed] | [action] | H/M/L |

### CONTENT CAPTURED

**Observations:**
- [observation]

**Potential pieces:**
1. [topic] - [format] - [hook]

**Quotes / data points:**
- "[quote]" - [source]

### FOLLOW-UPS

| Action | Who | By when | Status |
|--------|-----|---------|--------|
| [action] | [person] | [date] | [ ] |

### LESSONS FOR NEXT TIME
- [what worked]
- [what to do differently]
```

---

## Output
- Prep brief saved in the project folder; Prep Status `Complete`.
- Day-of notes in the daily note.
- Debrief note in the project's `meetings/` folder.
- Contacts filed on their cards; follow-up tasks created.
- Content ideas captured.
- Prep and debrief tasks current.

---

## Success criteria
- No scrambling in the last days before an event.
- Every contact captured and followed up.
- Content extracted from every significant event.
- Institutional memory builds up for repeat events.

---

## Completion checklist

**Pre-event**
- [ ] Prep and debrief tasks exist with dates and project; prep task started
- [ ] Goals written (business, content, relationships)
- [ ] People to find checked against the vault
- [ ] Prep brief saved in the project folder and pre-flight verified
- [ ] Logistics gaps flagged to the operator
- [ ] Prep Status set to `Complete` (or left `In Progress` with a reason)
- [ ] Prep task done, or left open with the reason; daily note updated

**Post-event**
- [ ] Raw impressions and day-of notes gathered
- [ ] Contacts filed on their cards
- [ ] Follow-up tasks created as task cards
- [ ] Debrief note written to the project's `meetings/` folder
- [ ] Intel and facts filed
- [ ] Debrief task done

