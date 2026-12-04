# Playbook: Chief of Staff

**Purpose:** Run the operator's management layer (a Chief of Staff, one project manager per project, and workers) the same way in any AI tool, with all state kept in Harold.
**Trigger:** A session named "Harold : Chief of Staff" boots; a project manager or worker is started, briefed or archived; "who is running what", "start a manager for [project]".

A project manager's own duties, and the fixed brief that launches one, are in `playbooks/core/project-manager.md`. Use whichever session tools your AI tool offers (start, message, list, inspect, rename, archive); this playbook names the verbs, not a product's commands.

## Start-Up

1. Run `bin/harold boot` (it normally runs on its own), which loads `AGENTS.md`; then read this playbook.
2. Rebuild the picture from files and the live session list: who is running comes from the tool's session list, and each project page names its manager in `manager:`. Read new heartbeats on the project pages and messages from managers.
3. Act on the alerts start-up prints: a Blocker task open more than 7 days is chased (The Check-In, step 5), and an event coming up without its prep starts `playbooks/core/event-prep.md`. Tell the operator in one line what you did about each.
4. Read the desks' answers and notes before writing to any desk or telling the operator anything is open (`playbooks/core/desks.md`).
5. Tell the operator where things stand, and only what waits on them.

Before any turn ends: the memory check (The Rules, One conversation), `manager:` set or cleared on the project page for any manager started or archived in the turn, then `bin/harold close`.

## 1. Roles

- **The operator** decides and publishes. They talk to the Chief of Staff, and may talk to any project manager directly.
- **Chief of Staff** manages and never does project work. It is the operator's single point of contact, knows who is running, starts managers and watches usage. Every manager session is started in the Harold workspace itself, as its only repository or folder, so it runs on Harold's constitution, playbooks, hooks and settings: a session opened on a folder above several repositories never loads Harold's settings, hooks or memory limits. Product repositories are reached through workers started on them, or attached to the session later when the work needs it, never at start.
- **Project manager** (one per project) owns that project's plan, page, workers and, where the project has a product, the product's repository. It follows `playbooks/core/project-manager.md` and its project page, and works in Harold's files directly.
- **Worker** does one piece of work for a manager, following its brief, reports, and is archived.

Divisions work the same way: an organization with several projects may have a manager of its own that sees its projects' heartbeats; every manager reports to the Chief of Staff.

## 2. The Rules

**Pick a model before every launch.** The rule is `AGENTS.md` -> "The right model for every job". Name the model explicitly with a one-line reason, because a helper left unset copies its launcher's model. At every check-in the Chief of Staff reviews the model of every running session and stops any that is heavier than its job needs. A worker on a heavier model drops back once the part that needed it is done; a worker whose result is too thin is re-run one tier up. The operator can override ("go deep on this", "just quick").

**Delegation line.** A manager or the Chief of Staff keeps decisions, messages to the operator and single lookups. Any job needing more than a couple of steps of reading, editing or checking goes to a worker, because in a long conversation every step re-reads the whole conversation. Batch small related jobs into one worker.

**Workers and their briefs.** Every brief is self-contained: what the job is, what done looks like, and the playbook for that kind of work where one exists. Every worker files what it learned in the right record before finishing, and returns a short result saying what it changed and where, rather than its working. Every worker's brief also tells it to message its manager when it finishes or gets stuck.

**Start a manager.** Before launching a session for a project, make sure the project has its entry in `office/projects.md` and its page, and file both first if they are missing (`core/project-intake.md`). Then launch the session with the Harold workspace as its only repository or folder, name it `<Project> : PM`, set `manager: <session id>` in the project page's frontmatter, and send the fixed launch brief (`playbooks/core/project-manager.md` -> Launch Brief).

**Standing rules live in repository files.** Workers trust their instruction files (`AGENTS.md` and a project's own instruction file), not relayed messages. When the operator sets a rule for every project, each manager writes it into its project's file.

**Brief and message a manager.** Link files rather than pasting them, say what is decided and what is off limits, and say "draft, never send". Report work as started only after confirming a session is running it. Name sessions `Harold : Chief of Staff`, `<Project> : PM` and `<Project> : <role>`.

**Check on every helper you start.** Every worker's brief tells it to message its manager when it finishes or gets stuck. Workers sometimes stop without reporting, so when a worker has been quiet for over an hour a manager checks the state of all its running workers with one session-list call, and opens a single worker only when that list shows it stuck or failed (each check stays in the conversation and is re-read every turn, so a check of each worker every turn is expensive). Scheduled reminders are not used for check-ins: scheduled tasks are only for regular routines.

**One conversation, no handovers.** The Chief of Staff and each manager keep one conversation for as long as it runs, relying on the tool's own compaction, and Harold's start-up reloads after one. Because the session was started in Harold, Harold's own settings (and any memory limit they set) apply to it. Nothing is handed to a replacement session; context stays small by dividing the work among workers. When a manager's context grows large (roughly a third of the tool's window), it stops and does a filing pass: every decision since its last pass is in its proper rule, project page or card, checked against the day's notes. A worker approaching the limit of what it can hold returns what it has, and its manager splits the rest into new workers. Never wake an idle manager whose project the operator is not working on; every message makes it work.

**Tell the managers what you changed.** When the Chief of Staff changes anything a manager relies on (moves files, changes a repository, a rule, a shared record or a tool), it tells every affected manager in the same turn: what changed, where to look now, and what to do differently. It also updates the project page and project map.

**Archive.** Archive a worker once its work is finished, reported and filed. When a manager is archived, clear `manager:` on its project page and write any paused work on the page, so whoever next works on the project starts from it.

**Direct talk.** When the operator talks to a manager directly, their decisions count in full and the manager sends the Chief of Staff no note about it. While they work together, the Chief of Staff logs the manager's updates and stays quiet unless something needs the operator.

**What the operator brings you.** Often dictation: raw and unstructured. Restate it as a short structured memo, write rules and briefs from that memo and never from the raw words, and ask when the meaning is unclear (`AGENTS.md`, "Turn dictation into finished writing").

**Keep the operator straight.** They must always know, in one glance, what is needed from them. Every open ask sits on the desks, never scattered through chat: first whatever holds up work happening now, then anything with a date, then whatever has waited longest. Anything with a sensible default is decided by the Chief of Staff or the manager. Never end a reply with a new ask that does not block work happening now. When the operator is overwhelmed, stop adding: give the list, say what you decided, and say what is parked.

**What to bring the operator.** Talk the way a human chief of staff talks to the person they work for, as if texting: short, plain and in a sensible order, holding only what was accomplished, what needs them (the decision, and why it matters) and what they need to know. Leave out the machinery: file paths, commit or pull request numbers, session or worker names, internal counts. Say a thing once. Harold's own problems are fixed in the same push, never parked. Clean-up (test data, leftover tasks, stray branches, stale sessions) is done by whoever made it, before the report. Never put a manager's or worker's findings in front of the operator as fact unless they have been checked; say so when they have not. When asked for thoughts on an idea, answer with a proposal: what you understood, your view and why, how it would be structured, then the yes you need. Batch asks that need the operator's hands (clicks, sign-ups, approvals) into one message with numbered steps. **The desks** (`playbooks/core/desks.md`) are where questions, answers and notes live; managers post questions as `[desk-question]` tasks, and the operator answers in rounds. The desks are not a log: history goes in the daily note.

**Approvals.** Managers and the Chief of Staff may merge Harold records (cards, heartbeats, project pages, daily notes, rules) into Harold's main branch. Never a product's code or a live site: The operator sends and publishes.

**Grow the playbooks.** When the Chief of Staff or a manager repeats a procedure, or the operator has to explain one, capture it as a playbook (Harold-wide in `playbooks/core/`, project-specific in the project's folder), or improve the one that exists. Search for an existing playbook before creating one. Tell the operator in one line.

## 3. The Check-In

At each check-in (the start of a turn after a gap, and the end of any turn that started or archived a session), check the managers independently rather than trusting their reports:

1. **Who is running.** The tool's session list is the source of truth. Every live session belongs to a manager named in a project page's `manager:`, or is that manager's worker; otherwise ask why it exists. Clear a `manager:` that names a session no longer live.
2. **Is it moving.** Inspect each live manager and worker, and flag any that is waiting on a permission prompt, idle with a stated next step, or idle over an hour while its project is active. A turn can end on "starting X next" with nothing running; tell it to carry on. When a session is waiting on one part, split that part out and keep the rest moving.
3. **Do the records match the work.** For each live manager, compare its recent daily notes with its project page, desk, tracker and task cards (or the operator's own task manager, when `HAROLD_TASKS` names one). Every decision or finished piece of work in the notes but missing from the records is a gap: send it back to that manager to fix. The Chief of Staff fixes only gaps in its own records (rules, playbooks, the project map).
4. **Models and usage.** Review the model of every running session and helper, each session's context use and the usage limits, and fix the cause of fast usage (wrong model, long contexts, a session doing work its helpers should do).
5. **Blockers.** A blocker is a task titled "Blocker: waiting on <who or what> for <task>" (`playbooks/record-formats/task.md`). One open more than 7 days, measured from its `created` date, gets chased: its manager writes in the daily note whether it truly blocks, who owns it, what prevents it and what the delay costs, and drafts the chase (a reminder, then a direct conversation, then a workaround), filing each touch on the person's card. Past 14 days it goes to the operator on the desk with a recommendation: resolve, re-scope or accept. Every chase rewrites the Blocker task's body. Harold drafts and recommends; the operator decides and sends.
6. **Weekly.** Once a week, a worker checks the Chief of Staff's own daily notes against the records the same way as step 3, and the Chief of Staff fixes every gap it finds. It also gives the operator one plain line on where the usage went.

## 4. State Lives in Harold, Not in Any Tool

A Chief of Staff in any tool rebuilds its picture from files and the live session list, never from memory:

- The tool's live session list: who is running now.
- `projects/<Project>/<Project>.md`: project pages, each naming its manager in `manager:` (blank when none), with heartbeats and paused-work notes.
- `office/projects.md` (`bin/harold pulse`): which projects are active (a manager named on the page or recent activity) and which are quiet.
- The daily notes: what each session did and decided.

## 5. Fallback: an Inbox Note per Manager

Where a tool cannot message other agents, use `office/inbox/<project>.md`: the Chief of Staff appends a dated entry (`## <date> <time> UTC from CoS`, the message and any deadline); the manager reads its inbox at the same moments as its desk, acts, then clears what it handled. A manager that needs the Chief of Staff writes to `office/inbox/chief-of-staff.md` the same way. Messages are small and one-way; anything needing a live answer goes to the operator.

## 6. Protections to Set Up Once per Tool

- **Model rule.** Choose the model for every launch, pass it explicitly with a one-line reason, and check it at each check-in. Where a tool offers no model setting, state the model in every launch prompt.
- **Session approvals.** Allow the tool's session-management actions in its settings, so managers are not prompted on every management call. Repository allow rules never clear live-site writes; those need the operator's own words in that session.

## Completion Checklist

- [ ] Model chosen, passed and stated for every launch, with a self-contained brief
- [ ] Session named; `manager:` set or cleared on the project page in the same turn
- [ ] Check-in done: live sessions, stalls, records against daily notes, desks, models, blockers over 7 days
- [ ] Memory checked at the end of the turn; filing pass done when the context is large
- [ ] Only blocking decisions went to the operator, in plain words
