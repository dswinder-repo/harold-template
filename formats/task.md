---
tags: [task]
id:            # the H-n ref, never changed
title:
project:       # a project name from office/projects.md, or global
due:           # YYYY-MM-DD, or blank
urgency:       # high | medium | low
status:        # open | in progress | done | cancelled
people:        # [[links]], comma-separated: the people it concerns
source:        # [[meeting note]] it came from, or blank
blocked_by:    # optional: the H-n ref of the task holding it up (usually a Blocker task; any task may be named)
created: {{date}}
completed:     # YYYY-MM-DD when done or cancelled, else blank
---
# {{Title}}

{{Notes: what to do, why, and anything the next person needs.}}

<!-- FORMAT: task card. Copy only the skeleton above, never this block.

One card per task in `tasks/`, named after its title as written (cut to about 60 characters, and without the characters `formats/README.md` says a file name leaves out, so `[question] Which vendor?` is `question Which vendor.md`); the `id` in the frontmatter is the key. When another card already has that name in any letter case, the new card's name ends with its ref, `<title> (H-n).md`, and a renamed task's card is renamed to match.
- **Where tasks live.** Every task goes in the operator's task manager if they use one (`HAROLD_TASKS` in `office/settings` names it), otherwise it is a task card. That holds for every kind of task: ordinary tasks, `[question]` tasks and Blocker tasks alike. With a task manager, agents create, update, read and close tasks there through the harness's connector, Harold makes no task cards, nothing is synced, and notes link to the tool's tasks (a meeting note's action item carries the tool's task link or key). Everything below describes task cards; with a task manager the same rules apply to its tasks, as far as the tool allows. Wherever a role or playbook says "a task" or names `bin/harold task`, this rule decides where it goes.
- Frontmatter is the whole record: change status, due, urgency and completed there. `bin/harold task` sets `urgency` with `--priority` and `people` with `--contact`; the flags keep their older names.
- Body: one to three plain sentences, rewritten when the task changes. Not a log.
- A meeting is never a task: meetings live on the operator's calendar. Prep or follow-up work that comes out of a meeting can be a task.
- A task always names its project (the most specific one) or `global`.
- Check `tasks/` before creating a task, so nothing is made twice.
- The `id` is unique. `bin/harold task create` pulls first and takes the highest id in `tasks/` and `archive/tasks/` plus one. If two sessions still pick the same id, `bin/harold check` fails and names both cards, and `bin/harold close` gives the card this session added (never one already on the remote) the next free id, updates any `blocked_by` in this session's new cards that named it, and says so. If it cannot tell which card is newer it reports the duplicate and changes nothing; renumber one by hand.
- **Blockers are tasks.** Something a task is waiting on is a task card titled "Blocker: waiting on <who or what> for <task>", under the same project, with what is stuck and why in its body. The held-up task names it in `blocked_by` by its H-n ref; any task may be named there, not only a Blocker task. When a Blocker task is done or cancelled, clear `blocked_by` on the tasks it held up in the same turn. One open more than 7 days is chased by the Chief of Staff's check-in (`roles/chief-of-staff.md` → The Check-In).
- Closing a task sets status to done or cancelled and fills `completed`.
- Task signals update the card in the same turn, before any other work: "done", "finished", "shipped" mean done; "started", "working on" mean in progress; "blocked", "waiting on", "paused" mean a note on the task plus a Blocker task named in its `blocked_by`; a new task is created under its most specific project; a priority or due-date change updates the field. Find the task by title or context, then confirm in a few words ("✓ Marked H-n done") without over-explaining.
- **A question for the operator** is a task whose title starts `[question]` followed by the question in one plain sentence; `bin/harold boot` and `bin/harold alerts` list them. Its body takes this form:
  ```
  [question] <the question in one plain sentence>
  Why now: what changes for the operator, in one or two plain sentences
  Blocks: what waits on the answer
  Recommendation: your recommendation and why
  Options: First option || Second option (recommended) || Third option
  Asked by: <Project> : PM
  ```
- When a milestone is done, close the cascade: close the task, record the completion on the day's History line of the project page (and in its Current Status), close any Blocker task it was behind and clear `blocked_by` on the tasks that named it, and confirm briefly. Triggers: "done", "finished", "we got [X]", "[X] is live", or the clean-up audit finding closed tasks with trailing context.

Example:

---
tags: [task]
id: H-86
title: Year 1 budget breakdown
project: Acme Launch
due: 2026-11-27
urgency: medium
status: in progress
people: [[Sam Lee]]
source:
created: 2026-11-18
completed:
---
# Year 1 budget breakdown

Split the year 1 budget into personnel and other spend, by quarter.
-->
