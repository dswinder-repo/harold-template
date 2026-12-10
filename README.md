# Harold: starter workspace

Harold is both the office your AI agents work in and the chief of staff who runs it. The office is your own private repository: plain Markdown records (people, companies, projects, tasks, daily notes, research), playbooks that say how recurring work is done, and a constitution (`AGENTS.md`) that every agent reads at the start of every session, in any AI harness and with any model. A small program (`bin/harold`, Node, no dependencies) loads that context when a session starts and, after every reply, checks that nothing was left unfiled and saves the work with git. This repository is the empty starter: you fill in your own work.

Full documentation: [harold.works/docs](https://harold.works/docs). AI agents setting this up should read [`https://harold.works/llms-full.txt`](https://harold.works/llms-full.txt) as plain text.

## Quick Start

Paste this line into an AI harness that can run commands (in a folder on your computer, or in a cloud session):

```text
Set up Harold for me: follow the setup playbook at https://github.com/dswinder-repo/harold-template/blob/main/playbooks/core/setup.md, and read https://harold.works/llms-full.txt for anything it doesn't cover.
```

It asks where Harold should live, makes your private copy of this starter, sets your name and time zone, wires your harness, runs `bin/harold check` and starts your first session. Close never pushes to this public starter: while `origin` points at it, close saves locally and says how to make your own private repository.

## How It Works

- **The chief of staff, managers and workers.** You talk to the chief of staff, or straight to any project's manager. Each project has one manager that keeps its page, tasks and decisions current. Managers hand every job of more than a couple of steps to a worker started for that job, on the lightest model that can do it well; workers report to their manager, and managers report to the chief of staff.
- **Playbooks.** Plain Markdown files that say exactly how recurring work is done (a meeting debrief, a new contact, the morning brief) and what fires each one. They work like skills, but they live in your repo and work in any harness. When work recurs, Harold proposes a new playbook or an improvement, and writes it only with your yes.
- **Saved every turn.** Start-up runs as each session begins; close-out runs after every reply, so Harold saves and pushes many times a day and the next session, in any harness, continues where the last one left off.

## Where Things Live

`people/`, `companies/`, `projects/`, `tasks/`, `daily/`, `research/` and `archive/` hold records; `office/` holds settings and the project map; `playbooks/` holds procedures and record formats; `bin/` and `tools/` hold the program, its tests and the harness wiring. `AGENTS.md` is the constitution every agent reads first.

## Any AI Harness

Harold lives in your GitHub repository, so you can use it from any device your harness runs on.

Harold needs a harness (the AI agent program you work in, such as a coding agent or an agent app) that can read `AGENTS.md` and run a shell command. Supported harnesses with hooks or plugins are wired by files in this repository, so Harold starts and closes by itself; any other harness follows `AGENTS.md`, whose first instruction runs `bin/harold boot`.

| Harness | Wiring file | One-time step |
|---|---|---|
| Claude Code | `.claude/settings.json` | none |
| Claude desktop app | plugin `tools/harold-plugin/` | install the plugin |
| Codex | `.codex/hooks.json` | `/hooks`, trust once |
| Grok Build (formerly Cursor), desktop app | `.cursor/hooks.json` | none |
| Grok Build, terminal app | `.grok/hooks/harold.json` | `/hooks-trust` |
| Antigravity | `.agents/hooks.json` | none documented; `/hooks` lists what loaded |
| GitHub Copilot (CLI) | `.github/hooks/harold.json` | none |
| Amp | `.amp/plugins/harold.ts` | `plugins: reload` |
| Qwen Code | `.qwen/settings.json` | approve or trust the folder |
| Kimi Code | `tools/harnesses/kimi-config.toml` | copy into `~/.kimi-code/config.toml` |
| goose | `.agents/plugins/harold/` | none |
| Hermes Agent | `tools/harnesses/hermes-config.yaml` | merge into `~/.hermes/config.yaml`, approve hooks |
| OpenClaw | `tools/harnesses/openclaw/` | install the plugin, allow conversation hooks |

Where a harness can't run a hook, or doesn't pass a hook's output to the AI, the AI runs `bin/harold boot` itself, as `AGENTS.md` tells it to. That is the case for Kimi Code and goose at the start of a session, and a fallback for Grok Build, whose start-of-session timing isn't guaranteed. The full table, with what runs at the start of a session, the end of every turn and the end of a session, is in `playbooks/core/harness-wiring.md`.

## Scheduling Jobs

Any recurring job (the morning brief, the twice-monthly upkeep, or anything you write) can be scheduled with your harness's own scheduler, in the cloud or on your computer; Claude Code, Codex, GitHub Copilot and Grok Build cloud agents, for example, run a prompt on a timer with your computer off. As a fallback for a harness that cannot schedule in the cloud, the starter includes a GitHub-hosted job that runs any prompt on a timer with your computer off, using claude, codex, copilot, grok, kimi or qwen with a stored sign-in token or API key; it ships ready-made for the brief and the upkeep and runs any other prompt too (`.github/workflows-optional/`, off until you copy a file into `.github/workflows/`).

## Updating

`bin/harold update --dry-run` shows what newer machinery the starter has; `bin/harold update` applies it without touching your records or your edits.

## Tests

`node --test tools/tests/*.test.js` and `python3 -m pytest tools/tests`.

MIT licensed. See `CONTRIBUTING.md`.
