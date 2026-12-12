# Harold: a framework for running your work with AI agents

Harold is a way of organizing the AI agents you work with so that they behave like a team with one shared memory. It is a framework: a structure, two roles, a set of playbooks and a plain-Markdown record of your working life, which works from the first day and which you adapt as you go. Setup stands the scaffolding up, and you make it yours.

The pieces fit together like this:

- **Records.** Plain Markdown in your own private repository: `people/`, `companies/`, `tasks/`, `meetings/`, `research/` and `daily/` are shared by everything, and `projects/` holds one folder per project (its page, `documents/`, `assets/` and `archive/`). `office/` holds your settings and the project map. Everything Harold knows is in these files.
- **Roles.** `roles/` says what each standing session is and does. The **Chief of Staff** is your single point of contact: it keeps the whole picture, starts a **project manager** for each project, and checks their work. Each manager keeps its project's page and tasks current and hands any job of more than a couple of steps to a **worker**, which does one piece of work from a self-contained brief and reports back.
- **Playbooks.** `playbooks/<name>/SKILL.md` says how each kind of recurring work is done (a meeting debrief, a new contact, the morning brief). They are examples to start from: edit them, delete them, add your own (Updating, below, says what an update does with your changes). Every harness's skills folder points at them (OpenClaw reads the playbooks folder directly).
- **Formats.** `formats/` gives each kind of record, role and playbook its shape, so any agent can read any record at a glance.
- **The constitution.** `AGENTS.md` is what every agent reads at the start of every session, whichever harness and model you use. It says how to work within Harold, and it changes only when you decide.

You run it by talking to the Chief of Staff (or straight to a project's manager). Work is saved at the end of every turn, so the next session, in whichever harness you open, continues where the last one left off.

`bin/harold` (Node, no dependencies) is supporting tooling that helps run the framework: it loads the context when a session starts, checks that nothing was left unfiled after every reply, and saves the work with git. The framework is the structure above; the tooling keeps it honest, and you can change it too.

**Requirements.** A harness that can run shell commands, a private git repository of your own, and, on your own computer, git, Node 18 or newer and Python 3.8 or newer (cloud sessions usually have them; setup helps install what is missing).

Full documentation: [harold.works/docs](https://harold.works/docs). AI agents setting this up should read [`https://harold.works/llms-full.txt`](https://harold.works/llms-full.txt) as plain text.

## Quick Start

Paste this line into an AI harness that can run commands, in a folder on your computer or in a cloud session:

```text
Set up Harold for me: follow the setup playbook at https://github.com/dswinder-repo/harold-template/blob/main/playbooks/setup/SKILL.md, and read https://harold.works/llms-full.txt for anything it doesn't cover.
```

It asks where Harold should live, makes your private copy of this starter, sets your name and time zone, wires your harnesses, checks that the scaffolding stands and tells you how to start your first session, named "Harold : Chief of Staff". Close never pushes to this public starter: while `origin` points at it, close saves locally and says how to make your own private repository.

## How It Works

- **The Chief of Staff, managers and workers.** You talk to the Chief of Staff, or straight to any project's manager. Each project has one manager that keeps its page, tasks and decisions current. Managers hand every job of more than a couple of steps to a worker started for that job, on the model that fits the work; workers report to their manager, and managers report to the Chief of Staff.
- **Playbooks.** Plain Markdown files that say how recurring work is done and when each applies. They live in your repository in the standard skill format, so each supported harness loads them as skills. When work recurs, the Chief of Staff proposes a new playbook or an improvement, and writes it only with your yes.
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

Each harness finds the playbooks through its own skills folder (links in `.claude/skills` and `.agents/skills`, short stubs that point at the playbook in the others, and OpenClaw reading `playbooks/` directly through `skills.load.extraDirs`), kept in step by `bin/harold-playbook-wiring.js sync`; on a machine that cannot make links, such as Windows without Developer Mode, sync writes stubs in those folders instead and says so; they work the same.

Where a harness can't run a hook, or doesn't pass a hook's output to the AI, the AI runs `bin/harold boot` itself, as `AGENTS.md` tells it to. That is the case at the start of a session in Kimi Code and Grok Build, and the fallback everywhere else. What each harness runs at the start of a session, after compaction, at the end of every turn and at the end of a session is in `office/harness-wiring.md`, from each harness's own documentation rather than from live testing.

## Scheduling Jobs

Any recurring job (the morning brief, the clean-up audit on the 1st and 15th, or anything you write) can be scheduled with your harness's own scheduler, in the cloud or on your computer. As a fallback for a harness that cannot schedule in the cloud, the starter includes a GitHub-hosted job that runs a prompt on a timer with your computer off, using the command-line agent of Claude Code, Codex, Grok Build, Kimi Code or Qwen Code with a stored sign-in token or API key. It ships ready-made for the brief and the audit and runs any other prompt too (`.github/workflows-optional/`, off until you copy a file into `.github/workflows/`).

## Updating

Harold's machinery is the tooling, roles, playbooks, formats and harness wiring (the list is `tools/update-manifest.txt`). `bin/harold update --dry-run` shows what newer machinery the starter has; `bin/harold update` applies it without touching your records or your edits. A file you edited is never overwritten: the starter's copy is written beside it as `<file>.upstream` for a session to merge. A playbook or role you deleted is never restored (setup runs `bin/harold update` once to record the starter version your copy began from); one you renamed or added yourself is left alone; and one the starter removes is deleted only if you never edited it. `AGENTS.md` is yours: when the starter's changes, it is written beside yours as `AGENTS.md.upstream`.

## Tests

`node --test tools/tests/*.test.js` and `python3 -m unittest discover -s tools/tests -p 'test_*.py'`.

MIT licensed. See `CONTRIBUTING.md`.
