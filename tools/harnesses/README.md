# Harness Setups Outside the Hidden Folders

OpenClaw, Hermes Agent and Kimi Code cannot read Harold's start-up and close-out setup from this repository's hidden folders (`.claude/`, `.cursor/`, `.grok/` and the like), so their setups live here and are installed once by hand. Each lets the harness run `bin/harold boot` at session start and `bin/harold close` at the end of every turn (`--final` at session end). Every command first checks that it is inside a Harold repository and otherwise does nothing.

| Harness | Wiring file | Start of session | After compaction | End of every turn | End of session | One-time step |
|---|---|---|---|---|---|---|
| OpenClaw | `openclaw/` | first `before_prompt_build` | `after_compaction` marks it; the next `before_prompt_build` boots again | `before_agent_finalize` and `agent_end` | `session_end` | Install as an OpenClaw plugin and set `plugins.entries.harold.hooks.allowConversationAccess: true` (see `openclaw/README.md`) |
| Hermes Agent | `hermes-config.yaml` | first `pre_llm_call` | `post_compaction` marks it; the next `pre_llm_call` boots again | `pre_verify` and `on_session_end` | `on_session_finalize` | Merge the `hooks:` block into `~/.hermes/config.yaml`, then approve each hook once, or start Hermes with `--accept-hooks`, set `HERMES_ACCEPT_HOOKS=1`, or set `hooks_auto_accept: true` |
| Kimi Code | `kimi-config.toml` | `SessionStart` | none: Kimi runs `PostCompact` in the background and never uses its answer | `Stop` | `SessionEnd` | Copy the three `[[hooks]]` blocks into `~/.kimi-code/config.toml` |

Kimi Code does not show a `SessionStart` hook's output to the model, so there the hook only registers the session and the agent runs `bin/harold boot` itself as its first action, as `AGENTS.md` instructs. The full table for every supported harness is in `office/harness-wiring.md`.
