# Playbook: Harness Wiring

**Purpose:** The full rules behind the constitution's Boot and close: what the checks do, the exit codes, and which file wires each harness.
**Trigger:** Wiring a harness; boot or close unable to run; "why did boot refuse".

*The full rules for starting and ending every session: what boot and close do, what to do where hooks do not run, and which file wires each harness.*

## What boot does

The workspace root is what `bin/harold root` prints; every read and write uses absolute paths under it.

`bin/harold boot`, run from the workspace root, does not think. It gets today's real date from the system, verifies every core file and every playbook body is readable, loads the project map, alerts, open Blocker tasks and any scheduled work that is due, registers the session, and prints all of it. If it refuses (non-zero exit, or output starting `⛔ HAROLD BOOT REFUSED`), stop and say so. Do not improvise from memory: an unreadable playbook means the contract is not met. The operator never types it.

**It fits the hook output.** Boot keeps its printout under `HAROLD_HOOK_BUDGET` (default 9,000 characters; normally about 6,000), so the whole of it reaches the model. Each section is short: one line for the core files and one for the playbooks (what each is for is in `playbooks/README.md`), the always-on monitors on one line, the active projects on one line (`bin/harold where` and `bin/harold pulse` for the rest), alert counts and the top three, task counts and the five most pressing. Safety warnings print in full (origin looks like the public starter, a secret in `office/settings`, that file ignored by git); upkeep warnings fold into one line pointing at `bin/harold check`, which lists them all. If the printout grows past the budget, the lowest-priority sections give way to a one-line pointer; the date, the monitors, the warnings, waiting writes, the scheduled work and the exit condition are never cut. A terminal boot is printed whole.

Harold is platform-, model- and harness-agnostic: it works the same in any AI tool that can read `AGENTS.md` and run a shell command, with whichever model that tool runs. Every harness with lifecycle hooks is wired (table below), so boot and close run on their own.

## What close does

At the end of every turn `bin/harold close` runs (the Stop hook, or you). First it pulls from origin, so files written elsewhere during the turn (by another session or another machine) are seen by the checks and never raise a false warning. Offline, it says so and checks the local copy. Then it verifies that:
- changed knowledge was logged in today's `daily/` note;
- touched contacts were filed;
- every action item in a meeting note changed this session carries a task;
- due scheduled work was recorded;
- new work belongs to a project: a new `research/` note carries `project:` frontmatter naming a project in `office/projects.md`, or `project: global`; a new top-level folder has a project-map entry.

Then it commits and pushes the repo. It never blocks: anything missing is printed as a warning list, and the work is saved either way. Only a failed push exits non-zero. The `done` skill runs `bin/harold close --final`.

## Where hooks do not run

If boot's output is already in your context, it ran: do not run it again. In a tool without hooks, or where they did not fire, run `bin/harold boot` yourself as your first action, and `bin/harold close` as your last action of every turn (`bin/harold close --final` when the session ends). Each command can run in its own shell: boot records the session in `office/logs/.last-boot` (gitignored), and a close with no session id uses that latest boot as its baseline, so only what changed since the boot counts. Read what close prints: if it lists problems, fix them and run it again.

**If boot cannot run at all**, do its checks by hand:
1. Get today's actual date and weekday with `date "+%Y-%m-%d %A"`. Never infer the date from context, file contents or memory: it will be wrong.
2. Check the date against what is due: the morning brief (`bin/harold brief status`), the housekeeping jobs (`bin/harold housekeeping status`), and the open tasks and alerts (`bin/harold task list`, `bin/harold alerts`). Timed jobs run in whatever scheduler your tools offer, not from a file; anything due and not yet done runs this session.
3. Verify the core files are readable (`bin/harold check` does all of it). Files in a folder synced by a cloud drive can be evicted, and an evicted file returns a read error; a session that shrugs it off runs blind. Keep the workspace out of synced folders, retry the read, and tell the operator in your first message which files could not be read. Never proceed silently on a failed read of a core file.

## Wiring a harness not listed here

Run the same three commands from the workspace root with no `--via` flag (add `< /dev/null` if the hook passes input): boot exits 0 with the context to load, or 2 with `⛔ HAROLD BOOT REFUSED`; close never blocks: it prints anything missing as a warning list and exits 0, or 1 when the push failed.

## Which File Wires Each Harness

Each tool is wired by its own files, side by side; none is required for another. The tool-specific facts in this table were checked against each tool's own documentation. Harold's own rule never depends on a tool: where a hook's output does not reach the model, `AGENTS.md`'s first instruction (run `bin/harold boot`) is the backstop.

| Tool | Wiring file | Start of session | End of every turn | End of session | One-time step | Where a hook cannot run, or its output is not shown to the model |
|------|-------------|------------------|-------------------|----------------|---------------|-------------------------------------------------------------------|
| Claude Code | `.claude/settings.json` | `SessionStart` runs `boot` | `Stop` runs `close` | `SessionEnd` runs `close --final` | none | none |
| Claude desktop app (Cowork) | plugin `tools/harold-plugin/` | `boot-harold` skill, and `SessionStart` | `Stop` | `SessionEnd` | install the plugin from the repository's marketplace | Where no Harold folder is connected the plugin's boot refuses, by design |
| Codex | `.codex/hooks.json` | `SessionStart` | `Stop` | `SessionEnd` (detached) | type `/hooks`, review and trust once, and again after any edit to the file | none |
| Cursor and Grok Build desktop app | `.cursor/hooks.json` | `sessionStart` | `stop` | `sessionEnd` | none | `sessionStart` is fire-and-forget: its output is not shown to the model, so the agent relies on `AGENTS.md`'s first instruction to run `boot` |
| Gemini CLI | `.gemini/settings.json` | `SessionStart` | `AfterAgent` | `SessionEnd` (detached: Gemini does not wait for it) | project hooks warn and need enabling when new or changed: `/hooks enable-all` | none |
| Qwen Code | `.qwen/settings.json` | `SessionStart` | `Stop` | `SessionEnd` | approve the exact configuration, or trust the folder (the file also makes Qwen read `AGENTS.md`) | none |
| GitHub Copilot CLI | `.github/hooks/harold.json` (`"version": 1`) | `sessionStart` | `agentStop` | `sessionEnd` (detached) | none | none |
| Grok Build terminal app | `.grok/hooks/harold.json` | `SessionStart` | `Stop` | `SessionEnd` (detached) | `/hooks-trust`, or start with `--trust` | `SessionStart` output is not shown to the model: it relies on `AGENTS.md`'s first instruction to run `boot` |
| Kimi Code CLI | `tools/harnesses/kimi-config.toml` | `SessionStart` | `Stop` | `SessionEnd` (detached) | copy the three `[[hooks]]` blocks into `~/.kimi-code/config.toml` | `SessionStart` output is not shown to the model: it relies on `AGENTS.md`'s first instruction to run `boot` |
| goose | `.agents/plugins/harold/` | `SessionStart` | `Stop` | `SessionEnd` | none | `SessionStart` output is not shown to the model: it relies on `AGENTS.md`'s first instruction to run `boot` |
| Hermes Agent | `tools/harnesses/hermes-config.yaml` | first `pre_llm_call` | `pre_verify` and `on_session_end` | `on_session_finalize` (detached) | merge the `hooks:` block into `~/.hermes/config.yaml`, then approve each hook once, or start with `--accept-hooks`, set `HERMES_ACCEPT_HOOKS=1`, or set `hooks_auto_accept: true` | none |
| Cline | `.clinerules/hooks/` | `TaskStart` | `TaskComplete` (and `TaskCancel`, `TaskError`) | none confirmed | hook files must be executable (`chmod +x`); on Windows each needs a `.ps1` equivalent | Cline's documentation confirms only `TaskStart`, `TaskComplete` and `TaskCancel`; the `SessionShutdown` file is unconfirmed, so end-of-session close relies on the next turn's close or on the agent running `bin/harold close --final` |
| opencode | `.opencode/plugins/harold.js` | none reliable | `session.idle` | session deleted, or opencode quits | none | Its boot context injection uses an experimental hook that opencode's documentation no longer clearly supports, so it relies on `AGENTS.md`'s first instruction to run `boot` |
| Amp | `.amp/plugins/harold.ts` | first `agent.start` of a thread | `agent.end` | the plugin stops | run `plugins: reload` after adding or changing it | Amp has plugins only, no shell hooks |
| OpenClaw | `tools/harnesses/openclaw/` | first `before_prompt_build` | `before_agent_finalize` and `agent_end` | `session_end` (detached) | install the plugin, and set `plugins.entries.harold.hooks.allowConversationAccess: true` (see `tools/harnesses/openclaw/README.md`) | none |
| Any other tool | `AGENTS.md` alone | the agent runs `bin/harold boot` first | the agent runs `bin/harold close` last | `bin/harold close --final` | none | No hooks at all: nothing forces it, the agent follows `AGENTS.md` |

**Assistant apps without hooks** (chat apps and bots that cannot run lifecycle hooks) have nothing that starts or closes Harold for them. They follow `AGENTS.md` by instruction only: they are asked to run `bin/harold boot` first and `bin/harold close` last, and nothing forces it.

Where a hook's output is not shown to the model, the hook only registers the session: the agent runs `bin/harold boot` itself as its first action, as `AGENTS.md` instructs. That run prints the context for the same session, and until it has run, close warns that the context is not loaded. Grok Build also reads `.cursor/hooks.json` and `.claude/settings.json` hooks as well as `.grok/hooks/*.json`; Harold's step-aside check keeps borrowed hooks from running twice. The project-level files fire only inside this repository; the hooks that live in a tool's own configuration (Kimi, Hermes), and the OpenClaw, opencode and Amp plugins, each do nothing unless they run in a Harold workspace (or `HAROLD_ROOT` names one).
