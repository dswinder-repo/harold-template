# Harold plugin

One plugin, one current copy of Harold's skills in every chat and repo.

- **Skills** (`skills/`): `analyst`, `compile`, `debrief`, `done`, `intake`, `morning-brief`, `push`, `status`, plus `boot-harold`. Each is a thin trigger: it routes to its playbook in `playbooks/core/` (the playbook is the only source of the procedure) and carries no procedure of its own. It reads the playbook by absolute path from the checked-out workspace; with no workspace it says so and does not improvise.
- **Hooks** (`hooks/hooks.json`): SessionStart → boot, Stop → close, SessionEnd → close --final. Claude Code also runs these from `.claude/settings.json`; when both fire, only one does the work.

This is the only copy of the skills. There is no `.claude/skills` or `tools/cowork-skills` any more: a second copy only drifts. To change a skill's behaviour, change its playbook; change `SKILL.md` only for its trigger phrases or the playbook it points at. `tools/tests/plugin-skills.test.js` checks every skill points at a playbook that exists.

**Install or update:** the repository root carries the plugin marketplace (`.claude-plugin/marketplace.json`, marketplace `harold`, plugin `harold`, source `tools/harold-plugin`). Claude desktop app or claude.ai: Customize > Plugins > Add > Add marketplace, enter the repository, install `harold` (a private repository needs GitHub connected); then Check for updates, or turn on Sync automatically. Claude Code: `/plugin marketplace add <owner>/<repo>`, `/plugin install harold@harold`, and `/plugin marketplace update harold` (private repositories use the machine's git credentials). The hooks run only where the tool runs hooks; skills show as `harold:<name>`. Bump `version` in `.claude-plugin/plugin.json` with every change (and only there, not in the marketplace entry): clients fetch new code only when the version changes.

**How it finds the workspace:** `scripts/resolve-root.sh` checks `HAROLD_ROOT`, `CLAUDE_PROJECT_DIR`, the current folder and its parents, `~/Documents/Harold`, then searches common sandbox mounts for a folder containing `AGENTS.md` whose path contains "Harold". If your workspace is named differently, set `HAROLD_ROOT` or `HAROLD_NAME_HINT`. If it cannot be found, boot refuses loudly rather than letting the session run without its instructions.
