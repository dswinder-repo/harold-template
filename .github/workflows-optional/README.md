# Optional workflows

GitHub runs only the files in `.github/workflows/`. The files here are scheduled jobs that are off until you choose them. They run only once you copy them into `.github/workflows/` and commit.

| File | What it does |
|---|---|
| `morning-brief.yml` | Writes Steps 1-2 of the morning brief to `office/briefs/` before you sit down, on weekdays at your time in your zone. |
| `brief-notify.yml` | Sends a phone notice when a brief lands on the default branch (off until `NTFY_TOPIC` is set). Copy it too if you want it. |
| `housekeeping.yml` | Runs the clean-up audit (the 1st and 15th) silently, once `tools/jobs/housekeeping.json` says `"cloud": true`. |

To turn one on:

```bash
cp .github/workflows-optional/morning-brief.yml .github/workflows/
cp .github/workflows-optional/housekeeping.yml .github/workflows/
git add .github/workflows && git commit -m "Turn on scheduled jobs" && git push
```

Copy only the one you want. Then add the secrets and variables named at the top of each file (see the documentation on scheduled jobs). To turn one off, delete its copy from `.github/workflows/`.
