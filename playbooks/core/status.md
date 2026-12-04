# Playbook: Status

**Purpose:** Give the operator a concise dashboard summary: active projects, flags, stale relationships and upcoming deadlines.
**Trigger:** "status", "what's happening", "where are we", "dashboard", "/status".

Advice only: this playbook writes nothing.

---

**Sequence:**
1. Run `bin/harold alerts` (worked out from the cards) and list the open Blocker tasks (`bin/harold task list`, titles starting "Blocker:").
2. Check for stale relationships with `bin/harold cold`.
3. Check which projects are active: `bin/harold pulse`. Active is derived (a manager named on its page or recent activity); quiet projects are listed plainly, never nagged.
4. Present a concise summary: the active projects with their next step, the quiet ones on one line if they ask, flags, stale relationships, upcoming deadlines.

**If data is missing:** name the source that could not be read (the task cards, the calendar) and carry on with the rest.

---

## How "active" is decided

Which projects are active is derived, never hand-set. `bin/harold pulse` works it out: a project is active when its page names a manager in `manager:` or it has activity within `HAROLD_PULSE_DAYS` (default 14) days, and quiet otherwise. `status:` in `office/projects.md` holds only `archived` (finished) and `autonomous` (never surfaced). Pulse lists each active project's newest activity and next step; boot prints only the counts.

- Quiet projects are never nagged about (no warning, no alert, no next-step demand): they are listed plainly and become active again on their own when work happens.
- An active project with no next step recorded is a gap: say it, and record the step as `next_step:` in its `office/projects.md` entry once the operator names it.
- A live manager session (`list_sessions`) whose project page does not name it is reported, and the page's `manager:` set.

---

## Completion checklist

- [ ] `bin/harold alerts` run and open Blocker tasks listed
- [ ] Stale relationships and active projects checked (or the gap stated)
- [ ] Concise summary presented
