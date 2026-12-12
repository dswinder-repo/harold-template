# Optional workflows

GitHub runs only the files in `.github/workflows/`. These are the fallback for a harness that cannot schedule in the cloud (a harness's own scheduler, such as Claude Code, Codex or Grok Build cloud agents, can schedule any job itself). Each file is a scheduled job that runs any prompt with the computer off, using claude, codex, grok, kimi or qwen; they are off until you choose them. They run only once you copy them into `.github/workflows/` and commit.

| File | What it does |
|---|---|
| `morning-brief.yml` | Writes Steps 1-2 of the morning brief to `office/briefs/` before you sit down, on weekdays at your brief time (`HAROLD_BRIEF_TIME`, default 06:30) in your zone (`HAROLD_TZ`). |
| `brief-notify.yml` | Sends a phone notice when a brief lands on the default branch (off until `NTFY_TOPIC` is set). Copy it too if you want it. |
| `housekeeping.yml` | Runs the clean-up audit (the 1st and 15th) silently, once `tools/jobs/housekeeping.json` says `"cloud": true`. |
| `scheduled-job.yml` | Runs any prompt file on a timer: edit its cron and `PROMPT_FILE`, copy it once per job. |

To turn one on:

```bash
mkdir -p .github/workflows
cp .github/workflows-optional/morning-brief.yml .github/workflows/
cp .github/workflows-optional/housekeeping.yml .github/workflows/
git add .github/workflows && git commit -m "Turn on scheduled jobs" && git push
```

Copy only the one you want. Then add the secrets and variables named at the top of each file (see the documentation on scheduled jobs). To turn one off, delete its copy from `.github/workflows/`.
