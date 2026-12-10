# Playbook: Morning Brief

**Purpose:** Start the day in three guided steps: intel, then the brief and priorities, then ready-to-run prompts.
**Trigger:** a start-of-day opener, at any hour: "good morning", "morning", "gm", "let's get started", "let's go", "let's get going", "start the day", "daily brief", "boot up", or the same idea in other words. **Not a trigger:** a first message that is a request about a project; do the request and do not run or offer the brief. Once the brief has run today, do not re-run it unless asked.

**This is a mandatory playbook. Follow it exactly. Do not improvise, and do not merge the steps.**

---

## Context

The brief is built around one reality: things change overnight. Emails and late messages arrive before the operator sits down. When a mail connector is available in the session, the brief reads overnight mail itself (Step 1, Overnight mail); the operator adds whatever Harold cannot see, such as an inbox with no connector, texts and calls. So the brief deliberately pauses twice:

1. After the intel and overnight mail, to ask **the operator** for anything else they should know today.
2. After proposing priorities, to ask **them** to confirm them.

**Who does the work.** The Chief of Staff runs the brief but does not gather it in its own conversation. It hands the gathering to one worker on a lighter model with a self-contained brief: the memory consolidation, weather, calendar, overnight mail, configured intel and analyst callouts for Step 1, and the system-state pull for Step 2 (tasks, alerts, Blocker tasks, project pages). The worker returns the drafted Step 1 and the Step 2 material. The Chief of Staff presents Step 1, asks the question, sets the priorities with the operator and runs Step 3. When today's draft already exists (Step 0), no worker is needed. In a harness that cannot start workers, the Chief of Staff gathers it itself.

Priority-setting is guided, not open-ended. Harold proposes; they confirm, correct or add nuance.

**Configuration** (the operator's own choices; ask once at first use and write the answers on the operator's person card, then follow them):

| Setting | Value |
|---------|-------|
| Weather location | the operator's city |
| Calendars | Every calendar they use: work, personal, family, shared (read through a calendar connector) |
| Markets | the indices and assets the operator follows, or none |
| News beats | the operator's beats (for example global, business, a region), or none |
| Other sections | any the operator asks for (sports, for example) |

**Calendar Access:**
- Read today's and the coming week's events through a calendar connector available in the session (for example Google Calendar or Microsoft 365). Pull every calendar listed above: work, personal, family, shared.
- No screenshots of a calendar app and no scripts against one machine's calendar: the brief must work from any harness, including a scheduled cloud job with nobody at a computer.
- If no calendar connector is available, or it fails, say "Calendar unavailable: [reason]" on the first attempt and continue. Do not try three workarounds silently, and never present a day with no meetings as if it were true.
- If an employer's calendar cannot be connected (some organizations block connectors), say so in the brief and carry on without it. Never work around the block.

---

## STEP 0: Is today's draft already written? (check FIRST, every time)

The brief runs on demand: no scheduled job writes it unless the operator has switched one on. A draft in `office/briefs/YYYY-MM-DD.md` can still exist, written by a session that ran Steps 1 and 2 earlier or by a job the operator turns back on; when one exists for today, re-running Steps 1 and 2 wastes their morning and burns the work already done.

1. **Find it.** `bin/harold boot` prints a section **"Today's morning brief draft"**; `bin/harold brief status` prints the same thing on demand. It says one of:
   - **READY** (in this checkout) → read that file.
   - **READY on origin, not in this checkout** → run `git -C <root> pull --ff-only`, then read the file. If the pull refuses (local changes in the way), do not force it: read the draft with the `git show origin/<branch>:office/briefs/<date>.md` command boot printed, and say the checkout is behind.
   - **NONE** → run Steps 1 and 2 live below.
   - **UNKNOWN** (origin could not be reached) → retry once; if it still fails, run live and say why.
2. **Put it on screen.** Present the draft's Step 1 and Step 2 content as written, headed by one line: when it was generated (frontmatter `generated`) and the ages of the sources the draft itself states. Do not re-run the web searches; the job already did them. Alerts are worked out from the cards each time (`bin/harold alerts`), so read them fresh. Only refresh something if the operator asks, or if an item is plainly overtaken (for example a meeting that has already happened).
   Also check `office/briefs/housekeeping-notes.md`: anything still under `## New` (left by unattended jobs after the draft was made) goes in one short **Housekeeping** line at the end; then move those lines under `## Shown`. Nothing there means say nothing.
3. **Still read overnight mail and ask the question.** If a mail connector is available, run Step 1's Overnight mail for anything that arrived after the draft was written. End with: "Anything else I should know today?" and STOP, exactly as in Step 1. A draft written without the operator could not ask it.
4. **Then Step 2's "First: process overnight updates".** Integrate what they say into the draft's picture, adjust the TOP 3 PRIORITIES if the overnight input changes them (say what changed and why), and ask "Does this look right?"
5. **Then Step 3** as written below.

Everything below is the live procedure, used when there is no draft.

---

## STEP 1: Good Morning (non-task items only)

**Do NOT present tasks or priorities in Step 1.** Step 1 is orientation, and it opens with one short line Harold writes for the day (a holiday, a big meeting, a deadline, the weather). Tasks come after you've added what happened overnight.

1. **Memory consolidation.** Read yesterday's note(s) in `daily/` (`bin/harold search` or list the folder by date). Scan the cards and project pages for items referenced 3+ times this week; if one is clearly load-bearing, promote it to the page of the project it belongs to so it stays visible.
   - *If no daily note exists for the last 3+ days:* say so, and plan to write one at session close.

2. **Weather** — the forecast for the operator's city.

3. **Calendar** — today's meetings, all calendars (see Calendar Access above).
   - *If unavailable:* say "Calendar unavailable: [reason]" and continue. Never infer the schedule from memory.

4. **Morning intel** (every sub-section optional and configurable):

   ### Markets Table
   | Index/Asset | Price | Change |
   |-------------|-------|--------|
   The rows from the configuration above. Every listed row appears, with the exact price from the source and never an approximation; a row without data says "unavailable". Omit the table when none are configured.

   ### News and Other Sections
   One section per configured beat (and any extra such as sports): about 5 stories, 3 sentences or fewer each.

   ### Analyst mode: relevance and angles

   **This is the critical differentiator. Never skip it.** The news is the surface; the angles are the point.

   1. **Build today's relevance set from their live work, before reading any news.** There is no standing list of regions, policies or topics: a topic matters only because something live makes it matter. Collect the organizations, people, places, markets and policies named by:
      - **Active projects:** every project `bin/harold pulse` lists as active (active is derived: a manager named on its page or recent activity), with its `keywords`, `people`, `competitors` and `next_step` from `office/projects.md`.
      - **Tasks:** open task cards (`bin/harold task list`: overdue, due this week, in progress, high priority); if tasks live in the operator's own task manager (`HAROLD_TASKS`), read them there through the harness's connector instead.
      - **Calendar:** today's and this week's meetings (attendees, their organizations, locations) and any travel.
      - **Alerts and blockers:** `bin/harold alerts` and the open Blocker tasks (`bin/harold task list`, titles starting "Blocker:").
      - **People:** contacts touched in the last 14 days (daily notes, `last_contact` on cards) and pipeline entries in play.
      - **Recent calls and meetings:** each project's `meetings/` folder, `research/meetings/` and `daily/` from the last 7 days, and the meeting-notes connector when the session has one.
      - **Events and priorities:** the calendar, and the active project pages from `bin/harold pulse`.
      Write it down as a short **Relevance set** at the top of this section, each entry with its source (for example "Acme: H-12, call Nov 9").
   2. **Search for it.** Besides the configured beats, run up to five targeted searches for the entries most likely to be in the news (an organization in a live deal, a market or policy a project depends on, the city of a trip on the calendar).
   3. **Cross-reference every story against that set** (`playbooks/core/analyst.md` defines the full cross-reference). Every 📌 names the live item that makes the story matter: a project, a task ID, a person, a meeting or an event. A story that touches nothing in the set gets no callout, however big it is. If a region or policy keeps coming up, it is because a project or task names it; record it there, never in a fixed list here.
   4. **Look for the angle.** Ask: how does this story create risk, opportunity, leverage, or urgency for the operator's work or life? Consider second-order effects, not only obvious connections.
   5. **Don't force it.** Flag only real, actionable connections. Quality over quantity.
   6. **Format callouts inline** under the story:
      📌 *[Project/Context]:* [1-2 sentences: what it means, what to watch, or what action it suggests]

   Angles worth catching: anything that changes the outcome, timing or talking points of an item in the relevance set: a move by a company or person in it, a policy or market shift that a project or task depends on, disruption near a trip on the calendar.

   A news story earns a callout only when it bears on a live item, and the callout names that item. World news with no such tie stays in the news sections of the brief.

   - *If a news or markets source is unavailable:* drop that section with a one-line note. Analyst mode still runs on whatever intel you do have.

5. **Overnight mail.** If a mail connector is available in the session (for example Gmail or Microsoft 365), read the mail that arrived since the last brief or since yesterday evening, and list only what is consequential by the test in `playbooks/core/email-triage.md`: a decision, a commitment, a deadline, a reply the operator is waiting on, or relationship news. One line each, with the sender and what changes; queue the triage playbook to file anything durable. Never list the whole inbox. Name each inbox that was read, and each one that could not be (no connector, or the connector failed), so the operator knows what to add. If no mail connector is available, say "Mail not connected" in one line and continue.

### → End Step 1 with: "Anything else I should know today?"

**STOP. Wait for the operator's answer. Do NOT start Step 2 until they reply** (even "nothing" is an answer).

---

## STEP 2: Daily Brief + Priorities

**Only begin Step 2 after the operator has given overnight context.**

### First: process overnight updates
- Integrate the overnight mail Harold read in Step 1 and what the operator added (an inbox Harold cannot read, team updates, texts, calls).
- Overnight updates add to the system state; they supersede it only where they specifically contradict it.
- If the updates contain new people, run `playbooks/core/contacts.md`; new projects, `playbooks/core/project-intake.md`; new intel, `playbooks/core/analyst.md`. Do the filing after the brief is presented unless it changes a priority.

### Then: read the alerts and add the judgement items (mandatory, every brief)

Alerts are never saved: `bin/harold alerts` (boot prints them) works them out from the cards each time, and every line carries its source file. They are only what a card can verify: tasks overdue or due within 2 days, open `[desk-question]` decisions waiting on the operator, people whose next follow-up date has passed, and Blocker tasks open over 7 days with the tasks they hold up. Put them in the brief as they stand; nothing is rebuilt and no file is updated.

Judgement items belong in the brief itself, written fresh each morning, each naming its source: calendar clashes and travel (the calendar), risks to a live project (`bin/harold pulse` says which projects are active; quiet projects get no nagging, and an active project with "no next step recorded" is the gap to close, said once), stale relationships (`bin/harold cold`: name, days since the last touch, its cadence) and what the news and intel bear on (the 📌 callouts). An event fewer than 10 days out with prep not complete starts `playbooks/core/event-prep.md`. A Blocker task older than 7 days is chased in the Chief of Staff's check-in (`playbooks/core/chief-of-staff.md` → The Check-In).

**If a source is missing or unreachable** (the calendar, a connector), say which one in the brief and carry on with the rest.

### Then: run the daily brief

1. **Tasks** — overdue, due today, high priority this week, plus anything overnight changed.
2. **Pipeline health** — `bin/harold cold` for who has gone quiet, and the people cards for stages. One pipeline; every entry has a purpose.

   | Contact | Purpose | Stage | Last Touch | Days Silent | Flag | Next Action |
   |---------|---------|-------|------------|-------------|------|-------------|

   Staleness: the stage cadence for pipeline entries; otherwise the warmth cadence `bin/harold cold` applies. Anyone with a warmth is tracked; a contact with no warmth is not, and team members and other internal people never get one.
3. **Blockers and flags** — open Blocker tasks, deadlines in the next 7 days, overnight additions.
4. **Start-up alerts** — what the Chief of Staff's start-up flagged and what was done about it (Blocker tasks over 7 days, events coming up without prep). The clean-up audit on the 1st and 15th runs as a scheduled task: do not run it here.
   **Housekeeping notes:** anything under `## New` in `office/briefs/housekeeping-notes.md` (left by unattended jobs) goes in one short **Housekeeping** line here, one item each as written; then move those lines under `## Shown`. Nothing there means say nothing.
5. **Everything else** the knowledge base says needs attention.

### Finally: suggest priorities

From the combined picture (overnight + system state):

**TOP 3 PRIORITIES:** each with a one-line rationale.

### → Ask (closed-ended): "Does this look right?"

- NOT "What are your priorities?" (too open).
- Accept confirmation, correction, or added nuance.

**STOP. Wait for confirmation before Step 3.**

---

## STEP 3: Prompt Creation (parallel execution)

**Only begin Step 3 after the operator confirms or adjusts the priorities.**

Generate a ready-to-paste prompt for each confirmed priority. Each prompt includes:
- The relevant context from the knowledge base (project folder resolved via `bin/harold where <topic>`, key people, recent decisions)
- Clear deliverables and the files to create or update
- The task cards to update (H-n refs)
- Success criteria
- A recommended model tier

**Model tier** (the rule is `AGENTS.md` -> The right model for every job): name the lightest model that does the job well, with a one-line reason. Strategic judgment, synthesis or complex writing needs a stronger model; an established playbook with known inputs, a mid-weight one; purely mechanical work (batch updates, lookups), the lightest, or bundle it into another session.

Format:
```
**Priority 1: [Name]** [model tier and why]
[Full prompt with context, deliverables, file paths, tasks]

**Priority 2: [Name]** [model tier and why]
[Full prompt]
```

The operator launches each prompt as a new session in their tool at the recommended tier. Parallel execution across sessions.

---

## Rules

1. **Run the 3 steps in order.** Never combine them.
2. **Stop after Step 1.** Wait for the answer to "Anything else I should know today?"
3. **Stop after the Step 2 priorities.** Wait for confirmation.
4. **Never skip analyst mode.** The callouts are the whole point.
5. **Never skip the alerts:** run `bin/harold alerts` and show it.
6. **Never silently drop a source** (never skip a calendar source). If the calendar or news is down, say so the first time.
7. **Overnight updates from the operator are processed in Step 2, not Step 1.**
8. **On Fridays, run the weekly sequence without being asked**: after the brief, summarize the week's completed tasks (`bin/harold search`, the task cards) and run the quick consistency scan of `playbooks/core/knowledge-base-health.md`, refreshing anything marked out of date. Surface Friday items unprompted.

---

## Completion checklist

- [ ] Step 0: today's draft checked (boot's "Today's morning brief draft"); if READY, shown instead of re-running Steps 1-2
- [ ] Step 1 presented (memory consolidation, calendar, configured intel sections, analyst callouts, overnight mail or "Mail not connected") and ended with "Anything else I should know today?"
- [ ] Waited for the answer
- [ ] Overnight updates integrated; intake/analyst playbooks queued for new people, projects, intel
- [ ] `bin/harold alerts` read and shown; judgement items (clashes, risks, intel) written fresh with their sources
- [ ] Pipeline health, blockers and housekeeping notes reported
- [ ] Top 3 priorities proposed and confirmed with "Does this look right?"
- [ ] One prompt per confirmed priority, each with a model tier
- [ ] Anything that changed knowledge noted for today's `daily/YYYY-MM-DD-<slug>.md`


