---
name: morning-brief
description: "Run Harold's morning brief: news, weather and markets, then the day's brief and priorities, then parallel session prompts. Trigger on any morning greeting ('good morning', 'morning', 'gm', 'daily brief', 'start the day', \"let's go\", 'boot up', 'brief me', \"what's on today\", 'morning brief'), even a casual one. Do not force it on someone who opened with a specific task."
---

# Harold: morning-brief

The playbook is the only source of this procedure. This file just routes you to it: do not work from memory or from this file.

## 1. Read the playbook

- **Workspace checked out** (a folder holding `AGENTS.md` and `bin/harold`; `bin/harold root` prints it): if Harold has not booted this session, run `bin/harold boot` first. Then read `<root>/playbooks/core/morning-brief.md` by absolute path and follow it exactly.
- **No workspace found:** say so in one line. Never improvise Harold's procedure from memory.

## 2. Notes for this skill
Start from today's draft: boot prints it; show it instead of rebuilding it. Tasks come from Harold's task list (`bin/harold task list`). Story relevance comes from live work; there is no fixed watchlist.
