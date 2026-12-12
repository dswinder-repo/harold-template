# Harold plugin for OpenClaw

OpenClaw does not run hook files in the Claude Code format (its bundle loader detects `hooks/hooks.json` but never executes it), so this native plugin runs `bin/harold` at the same points:

| OpenClaw hook | Harold |
|---|---|
| `before_prompt_build`, first turn of a session | `bin/harold boot`; its output is added as `prependContext` |
| `after_compaction` | `bin/harold boot --compacted` marks the compaction and the session is forgotten, so the next `before_prompt_build` boots again and prepends the whole start-up context |
| `before_agent_finalize` | `bin/harold close`: saves and pushes the work and warns about filing; only a finding set to block in `close_checks` answers `revise` with the reason (at most three extra passes) |
| `agent_end` | `bin/harold close` again, for runtimes without a finalize step (a no-op right after a clean close) |
| `session_end` | `bin/harold close --final`, detached (shutdown gives `session_end` two seconds) |

**Install** (on the Gateway host; OpenClaw itself needs the Node version its own documentation names, newer than the Node 18 Harold needs):

```bash
openclaw plugins install --link /ABSOLUTE/PATH/TO/your-harold-repository/tools/harnesses/openclaw
openclaw plugins enable harold
```

Then allow the conversation hooks in `openclaw.json` (OpenClaw requires it for any non-bundled plugin that uses `before_prompt_build`, `before_agent_finalize` or `agent_end`):

```json
{
  "plugins": {
    "entries": {
      "harold": {
        "enabled": true,
        "hooks": { "allowConversationAccess": true },
        "config": { "root": "/ABSOLUTE/PATH/TO/your-harold-repository" }
      }
    }
  }
}
```

`config.root` is only needed when the agent's workspace folder is not the Harold repository; otherwise the plugin uses `HAROLD_ROOT`, then the agent's workspace. Outside a Harold repository it does nothing.

Sources: openclaw/openclaw `docs/plugins/hooks.md`, `docs/plugins/hooks/reference.md`, `docs/plugins/hooks/prompt-and-session.md`, `src/plugins/hook-types.ts`. `tools/tests/harnesses.test.js` loads this plugin with a stand-in for OpenClaw's API; it has not been run inside OpenClaw itself.

**Playbooks as OpenClaw skills.** OpenClaw reads project skills from `<workspace>/skills` and `<workspace>/.agents/skills` (OpenClaw's own workspace folder), and accepts a symlinked skill only when its real path stays inside the configured root, so Harold's `.agents/skills` links (which point into `playbooks/`) are rejected there. Point OpenClaw at the playbooks folder itself instead, in the same `openclaw.json`; no links or stubs are needed because `playbooks/` already holds one folder with a `SKILL.md` per playbook (source: https://docs.openclaw.ai/tools/skills):

```json
{ "skills": { "load": { "extraDirs": ["/ABSOLUTE/PATH/TO/your-harold-repository/playbooks"] } } }
```
