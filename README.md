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

Harold needs a tool that can read `AGENTS.md` and run a shell command. Tools with hooks or plugins are wired by files in this repository, so Harold starts and closes by itself; any other tool follows `AGENTS.md`, whose first instruction runs `bin/harold boot`.

| Tool | Wiring file | One-time step |
|---|---|---|
| Claude Code | `.claude/settings.json` | none |
| Claude desktop app | plugin `tools/harold-plugin/` | install the plugin |
| Codex | `.codex/hooks.json` | `/hooks`, trust once |
| Cursor and Grok Build desktop | `.cursor/hooks.json` | none |
| Gemini CLI | `.gemini/settings.json` | `/hooks enable-all` |
| Qwen Code | `.qwen/settings.json` | approve or trust the folder |
| GitHub Copilot CLI | `.github/hooks/harold.json` | none |
| Grok Build terminal | `.grok/hooks/harold.json` | `/hooks-trust` |
| Kimi Code CLI | `tools/harnesses/kimi-config.toml` | copy into `~/.kimi-code/config.toml` |
| goose | `.agents/plugins/harold/` | none |
| Hermes Agent | `tools/harnesses/hermes-config.yaml` | merge into `~/.hermes/config.yaml`, approve hooks |
| Cline | `.clinerules/hooks/` | `chmod +x` the hook files |
| opencode | `.opencode/plugins/harold.js` | none |
| Amp | `.amp/plugins/harold.ts` | `plugins: reload` |
| OpenClaw | `tools/harnesses/openclaw/` | install the plugin, allow conversation hooks |

Where a tool cannot run a hook at some point, or does not show a hook's output to the model, the agent runs `bin/harold boot` itself as `AGENTS.md` says (Cursor, Grok Build, Kimi, goose and opencode at the start of a session; Cline has no confirmed end-of-session hook). The full table, with what runs at the start of a session, the end of every turn and the end of a session, is in `playbooks/core/harness-wiring.md`.

## Updating

`bin/harold update --dry-run` shows what newer machinery the starter has; `bin/harold update` applies it without touching your records or your edits.

## Tests

`node --test tools/tests/*.test.js` and `python3 -m pytest tools/tests`.

MIT licensed. See `CONTRIBUTING.md`.
