---
name: where-things-stand
description: "A concise summary worked out from the cards: active projects and their next steps, flags, stale relationships and upcoming deadlines. Use when the operator says 'status', 'what's happening', 'where are we', 'dashboard' or '/status'. Advice only: it changes no record."
---
# Playbook: Where Things Stand

Advice only: this playbook changes no record; the only thing it writes is its run record in the daily note.

## Steps

1. **Read the alerts.** Run `bin/harold alerts` (worked out from the cards) and list the open Blocker tasks (`bin/harold task list`, titles starting "Blocker:").
2. **Check stale relationships** with `bin/harold cold`.
3. **Check which projects are active** with `bin/harold pulse`.
   - Active is derived, never hand-set: a project is active when its page names a manager in `manager:` or it has activity within `HAROLD_PULSE_DAYS` (default 14) days, and quiet otherwise. `status:` in `office/projects.md` holds only `archived` (finished) and `autonomous` (never surfaced). Pulse lists each active project's newest activity and next step; boot prints only the counts.
   - Never nag about quiet projects (no warning, no alert, no next-step demand): list them plainly; they become active again on their own when work happens.
   - An active project with no next step recorded is a gap: say it; once the operator names the step, the project's manager records it as `next_step:` on the project page.
   - Report a live manager session (from the harness's session list; Claude Code cloud example: `list_sessions`) whose project page does not name it, so the Chief of Staff sets the page's `manager:`.
4. **Present a concise summary:** the active projects with their next step, the quiet ones on one line if they ask, flags, stale relationships, upcoming deadlines.

## Rules That Apply Throughout

- **If data is missing:** name the source that could not be read (the tasks, the calendar) and carry on with the rest.

## What Done Looks Like

The operator has a short summary of the active projects and their next steps, flags, stale relationships and upcoming deadlines, with any source that could not be read named. No record has changed.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: where-things-stand', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] `bin/harold alerts` run and open Blocker tasks listed (step 1)
- [ ] Stale relationships and active projects checked, or the gap stated (steps 2-3)
- [ ] Concise summary presented (step 4)
