# Harold Sync Map

*Cross-file consistency reference. Documents which data points appear in multiple files, what the authoritative source is for each, and the update cascade when something changes.*

---

## How to Use This

When editing **any** of the files below, check the cascade column. If the field you're changing has downstream files listed, update those too. During the clean-up audit, use this as a validation checklist.

---

## Blocker Data

| Field | Authoritative Source | Also Appears In | Cascade |
|-------|---------------------|-----------------|---------|
| Active blocker list | open Blocker task cards in `tasks/` (titled "Blocker: waiting on X for Y") | the `blocked_by` line of each task it holds up | Edit the Blocker card first, then set `blocked_by` on the tasks it holds up (`bin/harold task create|update --blocked-by H-n`) → `bin/harold alerts` lists it once it is over 7 days |
| Blocker age (days) | the Blocker task's `created` date | `bin/harold alerts` | Worked out from `created` each time; nothing is stored |
| Blocker resolution | the Blocker task (done or cancelled) | `blocked_by` on the tasks | `bin/harold task done <ref>` on the Blocker card; a closed task blocks nothing, so the alert drops out by itself (`bin/harold task update <ref> --blocked-by none` clears a task's own line) |

**Validation rule:** `blocked_by` names an existing task (H-n), never the task itself; `bin/harold check` warns when it does not.

---

## Event Data

| Field | Authoritative Source | Also Appears In | Cascade |
|-------|---------------------|-----------------|---------|
| Upcoming events | the calendar (connector) | the morning brief | The calendar is the source → the morning brief flags proximity |
| Event prep status | the event's prep task | the morning brief | If the prep task is open or missing and the event is <10 days out, the `meeting-prep` playbook fires |
| Event debrief status | the event's debrief task | the morning brief | If the event is over and the debrief task is still open after 3 days, the brief offers the debrief |

**Validation rule:** No ended event should have an open debrief task for more than 3 days.

---

## Contact Data

| Field | Authoritative Source | Also Appears In | Cascade |
|-------|---------------------|-----------------|---------|
| Contact names & roles | the person and company cards (`people/`, `companies/`) | Project pages, task list | The cards are the master roster. Project pages reference relevant contacts. |
| Contact spelling | `playbooks/clean-up-audit/SKILL.md` (Step 2 error table) | All files | When misspelling found → fix everywhere → add the pattern to the clean-up audit's Step 2 table |
| New contacts | the person card (`people/`) | The company card, relevant project page | Create the person card → add to the company card → add to the project page if project-specific |

**Validation rule:** Names on project pages should match the person card's spelling exactly.

---

## Meeting & Schedule Data

| Field | Authoritative Source | Also Appears In | Cascade |
|-------|---------------------|-----------------|---------|
| Recurring and one-off meeting dates | the calendar | project pages | The calendar is the source; copy a date to a project page only if project-specific |

**Validation rule:** A date on a page that conflicts with the calendar loses: the calendar wins.

---

## Project Status

| Field | Authoritative Source | Also Appears In | Cascade |
|-------|---------------------|-----------------|---------|
| Task completion | **Harold's task list** (`H-n`) | `bin/harold pulse` | Harold's task list is the single source of truth |
| Project deadlines | the project's page and its task cards | the calendar (if event-based) | The page and the task cards are authoritative for project-level deadlines → cascade to events if date-specific |
| Priority/focus areas | the project pages (`bin/harold pulse` shows each next step) | the morning brief | The project pages are authoritative |

---

## Alerts (Worked Out, Never Saved)

`bin/harold alerts` works alerts out from the cards each time; no file holds them. Everything in it traces to a card:

| Alert | Source | Rule |
|-------|--------|------|
| Task overdue or due within 2 days | `tasks/` | open task with a `due` date on or before today + 2 |
| Decision waiting on the operator | `tasks/` | open task titled `[question]` |
| Follow-up past its date | `people/` | `next_followup` before today, person not archived |
| Blocker open over 7 days | `tasks/` | open Blocker task created more than 7 days ago, with the tasks whose `blocked_by` names it |

Judgement items (calendar clashes, risks, intel) live in the morning brief, written fresh with sources.

---

## Quick Cascade Cheat Sheet

When you edit... | Also update...
--- | ---
Blocker task — add/clear blocker | → `blocked_by` on the tasks it holds up (`bin/harold task update <ref> --blocked-by H-n`)
the calendar — add/complete event | → prep and debrief tasks, project page if project-specific
person or company card — add/change contact | → Relevant project page
project page — change deadline or priority | → the calendar if date-specific
New spelling error found | → Fix all files → add to `playbooks/clean-up-audit/SKILL.md` Step 2

