# Playbooks

The one list of Harold's playbooks, and what fires each. Playbooks are plain markdown files that say exactly how Harold runs a recurring workflow. The operator never types a command: Harold reads what they say, by meaning, and runs the right playbook with its full chain (the intake, the card update, the task, the downstream playbook and the analyst sweep). The operator may speak in stream of consciousness and Harold pattern-matches and executes: "I just met someone at Acme Ventures" means file the contact, research the firm, prep the outreach and flag it in tomorrow's brief, with no instruction. Over time Harold should get better at this, and refines a trigger whenever it fires wrongly or fails to fire.

**Layout (location only):**
- `core/`: portable. How you operate anywhere; nothing here names an employer or client.
- `engagements/<name>/`: optional, employer- or client-specific playbooks you write yourself. Ending an engagement means setting its project to `status: archived` in `office/projects.md`; its playbooks stay where they are and stop firing, because routing only reaches active engagements. A new job gets a new folder, and nothing in `core/` needs editing.
- `record-formats/`: the one format for each record type (not playbooks).

**This index is machine-read.** `bin/harold boot` reads every playbook body under `playbooks/` and refuses to start if one cannot be read. It warns when a playbook on disk is missing from the table below, and refuses when the table lists a playbook that is not on disk. The first column must be the path relative to `playbooks/`, in backticks, at the start of the row. If you add a playbook, add its row here with its trigger.

## Always On

Run on every message the operator sends, in the same turn, with no trigger needed:

| What Harold detects | Action |
|---------------------|--------|
| Before any output | `core/pre-flight-verification.md` (names, dates, context, filing) |
| A new name with business context (organization, title, deal, meeting, intro), or any interaction with a contact | `core/contacts.md`: the full chain (cards, task, research, downstream playbook) |
| A new project, client, engagement, venture or workstream that `bin/harold where` cannot resolve | `core/project-intake.md`: folder, map entry, card, cross-links. The operator never announces a new project; they start working on it. |
| A task signal ("done", "started", "blocked", a new task) | Update the task cards at once (`bin/harold task start|done|update|create`); when something holds a task up, create a Blocker task ("Blocker: waiting on <who or what> for <task>") and name it in the held-up task's `blocked_by`. Rules: `record-formats/task.md` |
| New intel (news, market data, meeting notes, a strategic insight) | `core/analyst.md`: apply it across the knowledge base, never just note it |
| Research from 3+ sources, or analysis worth keeping | File it in `research/` or on the project card it belongs to |
| A file dropped or source material pasted | Save it with its project first (`assets/` or `research/`, dated, original format), then process it the same turn (`core/compile.md`). Never ask what to do with it |
| The operator steps away ("taking a break", "back in a bit", "lunch") | Don't just wait: pick one useful, non-disruptive improvement that fits in the session, with no structural change, build it, and when they return say "Built [X] while you were out. Want to keep, modify, or revert?" |

## When Each Playbook Fires

| Playbook | Purpose | Trigger |
|----------|---------|---------|
| `core/analyst.md` | Cross-reference new intel against the whole knowledge base and apply it to every file it touches. | New intel from a morning brief, meeting, market data, news, strategy session or team update; "analyze this", "what does this mean for us", "implications". |
| `core/chief-of-staff.md` | Run the Chief of Staff, PM and worker management layer in any AI tool, with state kept in Harold. | A session named "Harold : Chief of Staff" boots; starting, briefing, checking or archiving a PM or worker; the Chief of Staff's check-in, including Blocker tasks open more than 7 days; "start a PM for [project]". |
| `core/compile.md` | Turn sources the operator points at into structured knowledge, or re-synthesize one topic from everything known. | "/compile", "compile", "process raw sources", "/compile [topic]", "recompile [topic]"; a dropped file. |
| `core/contacts.md` | File every new or changed contact, and every interaction with one, on the person and company cards, with tasks, after a duplicate check. | A name with business significance appears; "add [name] to my contacts", "met [name]"; any interaction with a contact (meeting, call, email, message); any correction to a contact's details. |
| `core/design.md` | Make visual work (pages, desks, decks, films) to the operator's recorded design preferences. | Any visual design work: a page, desk, dashboard, site, deck, film or storyboard; "make it look right", "redesign". |
| `core/desks.md` | Questions, answers and notes between the operator and each manager, on the desk. | A manager has a question for the operator; the start of every manager turn; "I left notes"; a new manager starts. |
| `core/document-qc.md` | Fact-check a final document before it leaves the building, and fix the knowledge base wherever it was wrong. | Something is final or about to go outside the team (investors, partners, government agencies): "this is good", "send this to...", "let's go with this", "finalize", "lock it in", "ready to share", "good to go". Run it before it goes out. |
| `core/email-triage.md` | Turn significant email into durable knowledge (decisions, commitments, relationship context) without copying the inbox into memory. | A pass over recent mail by an agent with mail access; "file my email", "anything important in my inbox". |
| `core/event-prep.md` | Prepare for events before they arrive, capture well on the day, and debrief afterwards. | An event on the calendar less than 10 days out with its prep task open or missing; "prep me for [event]"; a meeting coming up in under 24 hours with no prep done; an event that ended with its debrief open. |
| `core/harness-wiring.md` | The full rules behind the constitution's Boot and close: the checks, the exit codes, and which file wires each harness. | Wiring a harness; boot or close unable to run; "why did boot refuse". |
| `core/knowledge-base-health.md` | Keep the knowledge base accurate, consistent and fresh: a clean-up audit. | The 1st and 15th of the month (`full-audit`); "run health check", "audit the knowledge base"; after a restructure. |
| `core/meeting-debrief.md` | Capture a meeting's outcomes and file them into the cards, notes and tasks so nothing is lost. | "just finished [meeting]", "debrief [name]", "had a call with", "meeting notes", "here's the transcript", pasted notes or a forwarded email; a past meeting with no debrief. Then the analyst sweep runs by itself. |
| `core/narrative-presentations.md` | Build a story-led presentation, deck or film: subject in the operator's words, outline with chapter weights, positive tone, their yes before building. | the operator asks for a presentation, deck, film or storyboard that tells a story (history, vision, pitch narrative); a storyboard is about to be built. |
| `core/morning-brief.md` | Start the day in three guided steps: intel, then the brief and priorities, then ready-to-run prompts. | A start-of-day opener at any hour ("good morning", "gm", "let's get started", "daily brief", "start the day"). Never on its own: a first message that is a project request is just that request. |
| `core/pre-flight-verification.md` | Catch wrong names, dates, facts and filing before any output reaches the operator. | Before any output with names, dates, facts or recommendations: always on. |
| `core/project-intake.md` | Give every new project a folder, a `office/projects.md` entry and a project page so sessions can find it. | A project, client, engagement, venture or workstream that `bin/harold where` cannot resolve: always on. |
| `core/project-manager.md` | Run one project: start-up reading, the project page and its heartbeat, the operator's direction, the desk, tasks, the fix register and the PM's own workers. | A session named "<Project> : PM" boots, resumes or compacts; the Chief of Staff starts a PM for a project; a PM starts work after a gap of an hour or more. |
| `core/ship-to-github.md` | Commit, push and (for live projects) open a PR at the end of every coding session without leaking secrets; preview every change and verify every deploy before calling it live. | End of any coding session; "push this", "ship it", "commit and push"; "deploy this", "ship to prod", "is it live"; a new product that needs a repository. |
| `core/setup.md` | Walk a new operator through choosing where Harold lives, making a private copy, setting name and time zone, wiring their tool and a first clean session. | "set up Harold", a fresh copy of the starter, `bin/harold check` saying `origin` is still the starter. |
| `core/status.md` | Concise summary worked out from the cards: active projects, flags, stale relationships and upcoming deadlines. | "status", "what's happening", "where are we", "dashboard". |

## Time Triggers

Timed jobs run as scheduled tasks in whatever scheduler your tools offer; the Chief of Staff's start-up prints the alerts it acts on and tells the operator about (`core/chief-of-staff.md` → Start-Up).

| Condition | Fires |
|-----------|-------|
| An event under 10 days out with no prep task, or a meeting in under 24 hours with no prep (a start-up alert) | `core/event-prep.md` |
| An event that has passed with no debrief | prompt for `core/meeting-debrief.md` |
| A Blocker task open over 7 days (a start-up alert) | the Chief of Staff's check-in (`core/chief-of-staff.md` → The Check-In) |
| The 1st and 15th of the month | the clean-up audit, `core/knowledge-base-health.md` (a scheduled task) |
| A start-of-day opener, or the scheduled brief when the operator has it on | `core/morning-brief.md` |

## Key Files

All paths resolve from the workspace root (`bin/harold root`).

| Purpose | Path |
|---------|------|
| Constitution | `AGENTS.md` |
| Project map | `office/projects.md` (`bin/harold where <topic>`, `bin/harold pulse`) |
| Who is running | the tool's live session list; each project page names its manager in `manager:` |
| Scheduled work | tasks in your tool's scheduler, or the optional workflows in `.github/workflows-optional/` |
| Harold's fix list | `office/fixes.md` |
| Settings (non-secret) | `office/settings` (committed; the environment and `~/.harold/env` override it) |
| Alerts | worked out from the cards, never saved: `bin/harold alerts`, `bin/harold cold` |
| Tasks, including Blocker tasks | one card each in `tasks/` (`bin/harold task`) |
| Record formats | `playbooks/record-formats/` (one format per record type) |
| Search index and link graph | `tools/index/search.db` (gitignored; `bin/harold search`, `related`, `backlinks`) and its committed copy `tools/index/graph.json` |
| Cross-file cascade rules | `tools/jobs/sync-map.md` |
| Boot, close and harness wiring | `playbooks/core/harness-wiring.md` |
| Morning brief drafts | `office/briefs/` (`bin/harold brief status`) |
| Cloud housekeeping | `tools/jobs/housekeeping.json` (the switch), `tools/jobs/housekeeping-prompt.md`, notes in `office/briefs/housekeeping-notes.md` (`bin/harold housekeeping status`) |
| Knowledge | `people/`, `companies/`, `research/` (and `research/meetings/`), `daily/`, `archive/`, and each project's folder in `projects/` |

**`tools/`** holds Harold's own software: `harold-plugin` (boot and close hooks for Cowork and the Harold skills; each skill routes to its playbook), `harnesses` (setups for OpenClaw, Hermes Agent and Kimi Code, which cannot read setup from the hidden folders), `jobs` (the scheduled-job prompts and the cross-file cascade rules) and `tests`.

## Finding Context

To answer about a person, company, project or decision, follow the links:
1. `bin/harold search "<query>"` finds the note (each hit lists its top linked notes).
2. `bin/harold related "<note or topic>"` follows the links one hop (`--depth 2` for two): people, companies, projects and meetings, with how each is linked and the line where.
3. Read only the notes that matter; never load whole folders.
4. State staleness and gaps: `related` ends with a `gaps:` line (stale after `HAROLD_STALE_DAYS`, default 30 days; broken links; orphans; no meeting notes).

`bin/harold backlinks "<note>"` lists everything pointing at a note. The graph lives in `tools/index/search.db`, rebuilt by boot, search and close whenever a file changed; archived notes are indexed and searchable, never flagged stale. Resolve any project to its folder with `bin/harold where <topic>`. When two records conflict, recent context (the last 30 days) wins; older conflicting entries lose, weighted by age (30 days old counts half, 60 days a third). Which projects are active, and how that is decided: `core/status.md`. Data hierarchy: person and company cards own relationship intelligence, task cards own tasks, and the calendar owns events; nothing is duplicated between them.

## Rules for writing a playbook

- Start with `# Playbook: <Title>`, then `**Purpose:**` (one sentence; boot prints it) and `**Trigger:**`.
- Every step names the file it writes to. A step that says "update the relevant systems" is not a step.
- State what happens when data is missing.
- End with a completion checklist.
- A workflow earns a playbook after you have done it manually three times, not before.
- Playbooks that only produce advice and write nothing should say so at the top.
- Resolve project folders through `office/projects.md` (`bin/harold where`), never by hard-coded path.
