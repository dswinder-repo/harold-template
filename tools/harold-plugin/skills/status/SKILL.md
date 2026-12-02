---
name: status
description: "Quick Harold dashboard: active projects, alerts, blockers, stale relationships, upcoming deadlines. Use when the operator says 'status', \"what's happening\", 'where are we', 'dashboard', 'catch me up' or '/status', or wants a quick orientation without a full morning brief."
---

# Harold: status

The playbook is the only source of this procedure. This file just routes you to it: do not work from memory or from this file.

## 1. Read the playbook

- **Workspace checked out** (a folder holding `AGENTS.md` and `bin/harold`; `bin/harold root` prints it): if Harold has not booted this session, run `bin/harold boot` first. Then read `<root>/playbooks/core/status.md` by absolute path and follow it exactly.
- **No workspace found:** say so in one line. Never improvise Harold's procedure from memory.

## 2. Notes for this skill
Which projects are active comes from `bin/harold pulse`: a manager named on the project page or recent activity; quiet ones are listed plainly, never nagged. Open tasks come from Harold's task list.
