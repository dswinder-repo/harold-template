# Morning Brief Drafts

One file per weekday lands here as `YYYY-MM-DD.md` (the date in `HAROLD_TZ`): Steps 1 and 2 of `playbooks/morning-brief/SKILL.md`, written before the operator starts the day when a scheduled brief is on. By default the brief runs on demand, so files appear here only if the operator turns a scheduled brief on or a session writes one. Step 3 happens live with them; the playbook's Step 0 says how a session uses the draft (read it, show it, ask the overnight question, continue).

| Piece | What it does |
|---|---|
| A scheduled task in the operator's AI tool | None by default. To turn the scheduled brief on, set a scheduled task in an AI tool that can run one (a cloud or scheduled session with Harold's connector) to run `tools/jobs/brief-prompt.md` on weekdays; its schedule is the clock and the gate. Give the schedule in the operator's local time so daylight saving needs no change. |
| `tools/jobs/brief-prompt.md` | What the model does: if today's file already exists, stop; otherwise Steps 1-2, written here with `file_write`, then the daily note and `harold_check`. |
| Morning-brief Step 0 | A session reads `office/briefs/<today>.md` with `file_read`: READY when it is found, NONE when it is not, UNKNOWN when the read fails (run the brief live). On "good morning", Harold shows the draft instead of re-running Steps 1-2. |
| `<date> wrap-up.md` | The end-of-day wrap-up's handover (`playbooks/end-of-day/SKILL.md`, step 10): what got done and slipped, tomorrow's top few and the overnight work the operator started or declined. The next morning brief reads it first (Step 2). |
| `housekeeping-notes.md` | Created when needed. Unattended jobs (the clean-up audit, or a scheduled job that could not finish) leave one-line notes under `## New`; the next brief shows them once and moves them under `## Shown`. |

Nothing here depends on a particular computer being on.
