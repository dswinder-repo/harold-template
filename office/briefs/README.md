# Morning Brief Drafts

One file per weekday lands here as `YYYY-MM-DD.md` (the date in your time zone): Steps 1 and 2 of `playbooks/morning-brief/SKILL.md`, written before the operator starts the day. Step 3 happens live with them; the playbook's Step 0 says how a session uses the draft (pull, show it, ask the overnight question, continue).

| Piece | What it does |
|---|---|
| A scheduler of your choice | The scheduler in your harness (cloud or local), or, as a fallback, the workflow in `.github/workflows-optional/morning-brief.yml`. It runs `tools/jobs/brief-prompt.md`, which starts with `bin/harold brief start` (the scheduler's own schedule is the clock). |
| `bin/harold brief start` | The gate: due only on a weekday in `HAROLD_TZ`, at or after `HAROLD_BRIEF_TIME` there (default 06:30) and less than `HAROLD_BRIEF_WINDOW_HOURS` after it (default 6; 0 = no limit), when today's file does not exist yet. The optional workflow wakes hourly and lets this decide; a harness's own scheduler runs the prompt, which passes `--ignore-time` because that schedule is the clock (the weekday and one-a-day checks still apply). Otherwise it prints one `NOT DUE` line and exits 0. `--force` overrides it all. |
| `tools/jobs/brief-prompt.md` | What the model does: Steps 1-2, then `bin/harold brief finish`. The same prompt works in your harness's own scheduler. |
| `bin/harold brief finish` | Validates the file, stamps when the job fired and finished, commits only the brief paths and pushes. |
| `bin/harold brief status` | Where today's draft is and whether the brief is due right now. |
| `bin/harold boot` | Prints "Today's morning brief draft": READY (here), READY on origin (pull first), NONE, or UNKNOWN (origin unreachable: retry once, then run the brief live). On "good morning", Harold shows the draft instead of re-running Steps 1-2 (`playbooks/morning-brief/SKILL.md`, Step 0). |
| `housekeeping-notes.md` | Created when needed. Unattended jobs (the housekeeping job, or a cloud job that could not finish) leave one-line notes under `## New`; the next brief shows them once and moves them under `## Shown`. |

Nothing here depends on a particular computer being on.
