# Harold: a framework for running your work with AI agents

Harold is a way of organizing the agents you work with so that they behave like a team with one shared memory. It is a framework, not a product: a structure, a few roles, a set of example playbooks and a plain-Markdown record of your working life, which you adapt as you go. Nothing in it is fixed; setup stands the scaffolding up, and you make it yours.

The pieces fit together like this:

- **Records.** Plain Markdown in your own private repository: `people/`, `companies/`, `tasks/`, `meetings/`, `research/` and `daily/` are shared by everything, and `projects/` holds one folder per project (its page, `documents/`, `assets/` and `archive/`). `office/` holds your settings and the project map. Everything Harold knows is in these files.
- **Roles.** `roles/` says what each standing session is and does. The **Chief of Staff** is your single point of contact: it keeps the whole picture, starts a **project manager** for each project, and checks their work. Each manager keeps its project's page and tasks current and hands any job of more than a couple of steps to a **worker**, which does one piece of work from a self-contained brief and reports back.
- **Playbooks.** `playbooks/<name>/SKILL.md` says how each kind of recurring work is done (a meeting debrief, a new contact, the morning brief). They are examples to start from: edit them, delete them, add your own. Every harness's skills folder points at them.
- **Formats.** `formats/` gives each kind of record, role and playbook its shape, so any agent can read any record at a glance.
- **The constitution.** `AGENTS.md` is what every agent reads at the start of every session, in any harness and on any model. It says how to work within Harold, and it changes only when you decide.

You run it by talking to the Chief of Staff (or straight to a project's manager). Work is saved at the end of every turn, so the next session, in any harness, continues where the last one left off.

`bin/harold` (Node, no dependencies) is supporting tooling that helps run the framework: it loads the context when a session starts, checks that nothing was left unfiled after every reply, and saves the work with git. The framework is the structure above; the tooling is one way to keep it honest, and you can change it too.

Full documentation: [harold.works/docs](https://harold.works/docs). AI agents setting this up should read [`https://harold.works/llms-full.txt`](https://harold.works/llms-full.txt) as plain text.

## Quick Start

Paste this line into an AI harness that can run commands (in a folder on your computer, or in a cloud session):

```text
Set up Harold for me: follow the setup playbook at https://github.com/dswinder-repo/harold-template/blob/main/playbooks/setup/SKILL.md, and read https://harold.works/llms-full.txt for anything it doesn't cover.
```

It asks where Harold should live, makes your private copy of this starter, sets your name and time zone, wires your harness, checks that the scaffolding stands and starts your first session, named "Harold : Chief of Staff". Close never pushes to this public starter: while `origin` points at it, close saves locally and says how to make your own private repository.

## How It Works

- **The Chief of Staff, managers and workers.** You talk to the Chief of Staff, or straight to any project's manager. Each project has one manager that keeps its page, tasks and decisions current. Managers hand every job of more than a couple of steps to a worker started for that job, on the model that fits the work; workers report to their manager, and managers report to the Chief of Staff.
- **Playbooks.** Plain Markdown files that say how recurring work is done and when each applies. They live in your repo as skills any harness can load. When work recurs, Harold proposes a new playbook or an improvement, and writes it only with your yes.
- **Saved every turn.** Start-up runs as each session begins; close-out runs after every reply, so Harold saves and pushes many times a day.
- **Yours to change.** The roles, playbooks, formats and settings are a starting point. The Chief of Staff changes them when you say so, and never otherwise.

## Where Things Live

`people/`, `companies/`, `tasks/`, `meetings/`, `research/` and `daily/` hold records; `projects/` holds each project's folder; `office/` holds settings, the project map and the harness wiring reference; `roles/`, `playbooks/` and `formats/` hold the framework's procedures and shapes; `bin/` and `tools/` hold the supporting tooling, its tests and the harness wiring; `archive/` holds finished history. `AGENTS.md` is the constitution every agent reads first.

## Harnesses

Harold needs a harness (the AI agent program you work in) that can read `AGENTS.md` and run a shell command. Nine are wired by files in this repository, so Harold starts and closes by itself:

| Harness | Wiring file | One-time step |
|---|---|---|
| Claude Code | `.claude/settings.json` | none |
| Codex | `.codex/hooks.json` | `/hooks`, trust once |
| Antigravity | `.agents/hooks.json` | none documented; `/hooks` lists what loaded |
| Grok Build | `.cursor/hooks.json` (desktop app), `.grok/hooks/harold.json` (terminal app) | terminal app: `/hooks-trust` |
| Qwen Code | `.qwen/settings.json` | approve or trust the folder |
| Kimi Code | `tools/harnesses/kimi-config.toml` | copy into `~/.kimi-code/config.toml` |
| Amp | `.amp/plugins/harold.ts` | `plugins: reload` |
| Hermes Agent | `tools/harnesses/hermes-config.yaml` | merge into `~/.hermes/config.yaml`, approve hooks |
| OpenClaw | `tools/harnesses/openclaw/` | install the plugin, allow conversation hooks |

Each harness finds the playbooks through its own skills folder (`.claude/skills`, `.agents/skills` and the stub folders for the others), kept in step by `bin/harold-playbook-wiring.js sync`.

Where a harness can't run a hook, or doesn't pass a hook's output to the AI, the AI runs `bin/harold boot` itself, as `AGENTS.md` tells it to. That is the case for Kimi Code at the start of a session, and a fallback for Grok Build and the others. What each harness runs at the start of a session, after compaction, at the end of every turn and at the end of a session is in `office/harness-wiring.md`, from each tool's own documentation rather than from live testing.

## Scheduling Jobs

Any recurring job (the morning brief, the twice-monthly upkeep, or anything you write) can be scheduled with your harness's own scheduler, in the cloud or on your computer; Claude Code, Codex and Grok Build, for example, can run a prompt on a timer with your computer off. As a fallback for a harness that cannot schedule in the cloud, the starter includes a GitHub-hosted job that runs any prompt on a timer with your computer off, using claude, codex, grok, kimi or qwen with a stored sign-in token or API key; it ships ready-made for the brief and the upkeep and runs any other prompt too (`.github/workflows-optional/`, off until you copy a file into `.github/workflows/`).

## Updating

`bin/harold update --dry-run` shows what newer machinery the starter has; `bin/harold update` applies it without touching your records or your edits.

## Tests

`node --test tools/tests/*.test.js` and `python3 -m pytest tools/tests`.

MIT licensed. See `CONTRIBUTING.md`.
