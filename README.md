# Harold: starter workspace

Harold is an AI chief of staff that works with any AI tool and any model. It is plain Markdown records (people, companies, projects, tasks, daily notes, research) in a git repository, playbooks that say how recurring work is done, and a small program (`bin/harold`, Node, no dependencies) that runs at the start and end of every session so nothing is left unfiled. There is no database, no server and no account beyond git hosting. This repository is the empty starter: you fill in your own work.

Full documentation: [harold.works/docs](https://harold.works/docs). AI agents setting this up should read [`https://harold.works/llms-full.txt`](https://harold.works/llms-full.txt) as plain text.

## Quick Start

Paste this line into an AI tool that can run commands (in a folder on your computer, or in a cloud session):

```text
Set up Harold for me: follow the setup playbook at https://github.com/dswinder-repo/harold-template/blob/main/playbooks/core/setup.md, and read https://harold.works/llms-full.txt for anything it doesn't cover.
```

It asks where Harold should live, makes your private copy of this starter, sets your name and time zone, wires your tool, runs `bin/harold check` and starts your first session. Close never pushes to this public starter: while `origin` points at it, close saves locally and says how to make your own private repository.

## Where Things Live

`people/`, `companies/`, `projects/`, `tasks/`, `daily/`, `research/` and `archive/` hold records; `office/` holds settings and the project map; `playbooks/` holds procedures and record formats; `bin/` and `tools/` hold the program, its tests and the harness wiring. `AGENTS.md` is the constitution every agent reads first.

## Any AI Tool

Harold needs a tool that can read `AGENTS.md` and run a shell command. Tools with lifecycle hooks or plugins are wired by files in this repository (Claude Code, Codex, Cursor and Grok Build, Gemini CLI, Qwen Code, Copilot CLI, Kimi Code, goose, Hermes Agent, Cline, opencode, Amp, OpenClaw); any other tool follows `AGENTS.md`, whose first instruction runs `bin/harold boot`. Which file wires each tool, and its one-time steps (trusting hooks, approving them, reloading a plugin), are in `playbooks/core/harness-wiring.md` and `tools/harnesses/README.md`. Hooks that do not show their output to the model fall back on that first instruction.

## Updating

`bin/harold update --dry-run` shows what newer machinery the starter has; `bin/harold update` applies it without touching your records or your edits.

## Tests

`node --test tools/tests/*.test.js` and `python3 -m pytest tools/tests`.

MIT licensed. See `CONTRIBUTING.md`.
