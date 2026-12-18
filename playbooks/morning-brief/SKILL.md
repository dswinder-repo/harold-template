---
name: morning-brief
description: "Start the day in three steps: intel and overnight mail, then the brief with the day's proposed priorities for the operator to agree or change, then each confirmed priority delegated to its project manager or a worker. Use on a start-of-day opener at any hour ('good morning', 'gm', 'start the day', 'daily brief'), and when the scheduled brief runs (if the operator has it on). On Fridays it is followed by the week's completed tasks and Step 1 of the clean-up audit. Not when the first message is a request about a project, and not again once it has run today unless they ask."
---
# Playbook: Morning Brief

Follow it exactly; do not improvise or merge the steps. It pauses twice on purpose, because things change overnight: after Step 1, to ask what else the operator knows; and after proposing priorities, so they can agree, disagree or change them. Harold proposes; they decide.

**Configuration** (an example: the operator replaces each value with their own, and adds or drops sections as they like):

| Setting | Value |
|---------|-------|
| Weather location | The operator's city |
| Calendars | Every calendar they use: work, personal, family, shared (through a calendar connector, if the AI tool has one) |
| Markets | The indices and assets the operator follows, or none |
| News beats | The beats the operator follows (for example global news, business and finance, a region or an industry) |
| Other sections | Anything else they want (for example sports), or none |

## Steps

### Step 0: Is Today's Draft Already Written? (Check First, Every Time)

1. **Find it.** Read `office/briefs/<today>.md` with `file_read` (today's date comes from `harold_start_here`). The result is one of:
   - **READY** (the file is found) → read it.
   - **NONE** (the file is not found) → run Steps 1 and 2 live. The Chief of Staff hands the gathering to a worker on the model the manager chooses, with its reason, per `AGENTS.md` → "The right model for every job", with a self-contained brief (Step 1's consolidation, weather, calendar, overnight mail, configured intel and analyst callouts; Step 2's system state: tasks, alerts, blockers, project pages). The worker returns the drafted Step 1 and the Step 2 material; the Chief of Staff presents them, asks the questions and runs Step 3.
   - **UNKNOWN** (the read fails) → retry once; if it still fails, run live and say why.
2. **Show a ready draft as written**, headed by one line saying when it was generated (frontmatter `generated`) and the ages of the sources it states. Do not re-run its web searches. Read the alerts fresh (`harold_status` with section `alerts`); refresh anything else only if the operator asks or it is plainly overtaken.
3. **Still read overnight mail** that arrived after the draft (Step 1, item 6), ask "Anything else I should know today?" and stop, exactly as in Step 1: a draft written without the operator could not ask it.
4. **Then finish Step 2 from the draft:** process their overnight updates (item 1), add the housekeeping line (item 3.5), adjust the draft's priorities where the overnight input changes them (say what changed and why) and ask "Does this look right?" (item 5). Then Step 3.

### Step 1: Good Morning (No Tasks or Priorities Yet)

Open with one short line for the day (a holiday, a big meeting, a deadline, the weather).

1. **Memory consolidation.** Read yesterday's daily notes. Promote anything referenced 3+ times this week to the page of the project it belongs to, if it is clearly load-bearing. If no daily note exists for the last 3+ days, say so and write one before you finish.
2. **Weather:** the forecast for the configured location.
3. **Calendar:** today's and the coming week's events from every configured calendar, through a calendar connector (Google Calendar, Microsoft 365 or similar). No screenshots and no scripts against one machine's calendar: the brief must work from any session, including an unattended cloud job. If the connector is missing or fails, say "Calendar unavailable: [reason]" on the first attempt and carry on; never infer the schedule from memory, and never present a day with no meetings as if that were true. If an employer blocks its calendar from connecting, say so and never work around it.
4. **Morning intel** (each section optional; drop an unavailable one with a one-line note):
   - **Markets table** (Index/Asset · Price · Change): every configured row, with the exact price from the source; a row without data says "unavailable".
   - **Other sections** (for example sports): in the format the operator chose, limited to their interests.
   - **Each configured news beat:** 5 stories each, 3 sentences or fewer.
   - Besides the beats, run up to five targeted searches for the live items most likely to be in the news (an organization in a live deal, a market a project depends on, the city of a trip).
5. **Analyst callouts. Never skip them: the angles are the point.** Run `playbooks/analyst/SKILL.md` steps 1-3 over the news: it builds the relevance set from live work and cross-references every story. Show its **Relevance set** (each entry with its source) at the top of the section, and its callouts inline under each story they concern: 📌 *[Project/Context]:* [1-2 sentences: what it means, what to watch, or what it suggests]. Every 📌 names the live item that makes the story matter; a story that touches nothing live gets none.
6. **Overnight mail.** If a mail connector is available, read the mail since the last brief or yesterday evening and list only what is consequential by the test in `playbooks/email-triage/SKILL.md` (step 2), one line each with the sender and what changes. Name each inbox read and each that could not be (no connector, or it failed), so they know what to add. Without a connector, say "Mail not connected" in one line.
7. **End with "Anything else I should know today?"** and stop. Do not start Step 2 until they answer (even "nothing" is an answer).

### Step 2: The Brief and the Day's Priorities

0. **Start from last night's wrap-up.** If `office/briefs/<yesterday> wrap-up.md` exists (`playbooks/end-of-day/SKILL.md`), read it first: its confirmed top few are the starting point for today's priorities, its unconfirmed top few and overnight proposals are asked about first, and what the overnight work the operator started delivered is reported.
1. **Process overnight updates.** Combine the mail read in Step 1 with what the operator added (an inbox Harold cannot read, colleagues' updates, texts, calls). They add to the system state and supersede it only where they contradict it. Hand them on every time, after the brief is presented unless they change a priority: people → `playbooks/contacts/SKILL.md`; an unmapped project → `playbooks/project-intake/SKILL.md`; the overnight intel and the Step 1 callouts → `playbooks/analyst/SKILL.md`; retained mail → `playbooks/email-triage/SKILL.md`.
2. **Read the alerts and add the judgement items** (every brief). The alerts (`harold_status` with section `alerts`) are shown as they stand, each with its source: tasks overdue or due within 2 days, open desk questions (`[desk-question]` tasks), follow-ups past due, Blocker tasks open over 7 days. When tasks live in an outside tool (`HAROLD_TASKS`), read what is due, open questions and old blockers there, through the tool's connector for it. The judgement items are written fresh, each naming its source: calendar clashes and travel; risks to an active project (`harold_status` with section `pulse`; quiet projects get no nagging, and an active project with no next step is the gap, said once); stale relationships (`harold_status` with section `cold`: name, days since the last touch, its cadence); what the callouts bear on; a meeting under 10 days out whose meeting note has no complete prep (handed to `playbooks/meeting-prep/SKILL.md`); a meeting that ended with no debrief in its meeting note (handed to `playbooks/meeting-debrief/SKILL.md` once priorities are set). Name any source that could not be reached.
3. **Present the brief:**
   1. **Tasks:** overdue, due today, high urgency this week, and anything overnight changed.
   2. **Pipeline:** from the people cards with a `stage` and the `cold` section of `harold_status`, as a table (Contact · Purpose · Stage · Last Touch · Days Silent · Flag · Next Action). Staleness follows warmth, as that section does (Hot 14 days, Warm 30, Lukewarm 60, Cold 90 since `last_contact`).
   3. **Blockers and flags:** open Blocker tasks, deadlines in the next 7 days, overnight additions.
   4. **Alerts** as `harold_start_here` showed them, and what was done about them. The clean-up audit runs on its own schedule: never here.
   5. **Housekeeping:** anything under `## New` in `office/briefs/housekeeping-notes.md`, one short line per item as written, then move those lines under `## Shown`. Nothing there means say nothing.
   6. **Everything else** the records say needs attention.
4. **Propose the day's priorities:** what must be achieved today, however many that is (one some days, five on others; never padded to a set number), each with a one-line reason, from the overnight input and the system state together.
5. **Ask "Does this look right?"** (closed, never "What are your priorities?") and stop. The operator agrees, disagrees or changes them; take the priorities as they leave them.

### Step 3: Delegate the Confirmed Priorities

1. **For each confirmed priority, find its owner.** Resolve its project (`harold_where`) and read the page's `manager:`; check the session is live (the tool's session list, `roles/chief-of-staff.md` → How Each Verb Is Done).
2. **Send it to that project manager** (the tool's message command): the priority as the operator confirmed it, what done looks like today, and links to the records it touches (tasks by H-n ref).
3. **Where no manager owns it,** launch a worker on the model the manager chooses, with its reason, per `AGENTS.md` → "The right model for every job", with a self-contained brief as `roles/chief-of-staff.md` → Brief and Message PMs describes.
4. **Tell the operator in one line per priority** who has it. The work is theirs from here; the operator hears back through the managers' reports and the check-in.

## Rules That Apply Throughout

- **If data is missing:** never silently drop a source (a calendar, the news, mail). Say which one was unavailable, the first time, and carry on with the rest.
- Never skip the analyst callouts or the alerts.
- Overnight updates from the operator are processed in Step 2, not Step 1.
- **A first message that is a request about a project** is not an opener: do the request and do not run or offer the brief. Once the brief has run today, do not run it again unless they ask.
- **On Fridays,** after the brief, without being asked: summarize the week's completed tasks (`task_list` with `all`; completed tasks show only with `all`) and run the clean-up audit's Step 1 (Date and Freshness Audit, `playbooks/clean-up-audit/SKILL.md`), and surface Friday items unprompted.

## What Done Looks Like

The operator has seen the intel, the alerts and the brief, has agreed or changed the day's priorities, and each confirmed priority sits with a named project manager or a launched worker. Every overnight item has been handed to the playbook that files it.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: morning-brief', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Step 0: today's draft checked; a ready draft shown instead of re-running Steps 1-2; gathering handed to one worker on a chosen model when run live
- [ ] Step 1 presented (opening line, consolidation, weather, calendar, intel, analyst callouts, overnight mail or "Mail not connected"), ending with "Anything else I should know today?"
- [ ] Waited for their answer
- [ ] Overnight updates handed to contacts, project intake, the analyst and email triage (Step 2, item 1)
- [ ] Alerts shown; judgement items written fresh with their sources (Step 2, item 2)
- [ ] Tasks, pipeline, blockers, alerts and housekeeping reported (Step 2, item 3)
- [ ] The day's priorities proposed and settled with "Does this look right?" (Step 2, items 4-5)
- [ ] Each confirmed priority delegated to its project manager or a worker, and the operator told who has it (Step 3)
- [ ] On a Friday, the week's completed tasks summarized and the clean-up audit's Step 1 run
