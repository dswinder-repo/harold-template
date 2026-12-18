---
name: where-things-stand
description: "A concise summary worked out from the cards: active projects and their next steps, flags, stale relationships and upcoming deadlines. Use when the operator says 'status', 'what's happening', 'where are we', 'dashboard' or '/status'. Advice only: it changes no record."
---
# Playbook: Where Things Stand

Advice only: this playbook changes no record; the only thing it writes is its run record in the daily note.

## Steps

1. **Read the alerts.** Call `harold_status` with section `alerts` (worked out from the cards) and list the open Blocker tasks (`task_list` with kind blocker).
2. **Check stale relationships** by calling `harold_status` with section `cold`.
3. **Check which projects are active** by calling `harold_status` with section `pulse`.
   - Active is derived, never hand-set: a project is active when its page names a manager in `manager:` or it has activity within `HAROLD_PULSE_DAYS` (default 14) days, and quiet otherwise. `status:` in `office/projects.md` holds only `archived` (finished) and `autonomous` (never surfaced). `harold_start_here` gives the counts and the active projects' names; the pulse section adds each one's newest activity and next step.
   - Never nag about quiet projects (no warning, no alert, no next-step demand): list them plainly; they become active again on their own when work happens.
   - An active project with no next step recorded is a gap: say it, so its manager (or the operator) puts the step on the project page, where the pulse section reads it.
   - Report a live manager session (from the app's session list; Claude Code cloud example: `list_sessions`) whose project page does not name it, so the Chief of Staff sets the page's `manager:`.
4. **Present a concise summary:** the active projects with their next step, the quiet ones on one line if they ask, flags, stale relationships, upcoming deadlines.

## Rules That Apply Throughout

- **If data is missing:** name the source that could not be read (the tasks, the calendar) and carry on with the rest.

## What Done Looks Like

The operator has a short summary of the active projects and their next steps, flags, stale relationships and upcoming deadlines, with any source that could not be read named. No record has changed.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: where-things-stand', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] `harold_status` alerts read and open Blocker tasks listed (step 1)
- [ ] Stale relationships and active projects checked, or the gap stated (steps 2-3)
- [ ] Concise summary presented (step 4)
