---
name: debrief
description: "Process a meeting debrief: extract insights, file the interaction on the person cards, create tasks in Harold's task list, update relationship profiles, draft follow-ups. Use when the operator says 'just finished [meeting]', 'debrief [name]', 'had a call with', 'meeting notes', 'here's the transcript' or '/debrief', or pastes meeting notes, a transcript, or a forwarded email with commitments in it."
---

# Harold: debrief

The playbook is the only source of this procedure. This file just routes you to it: do not work from memory or from this file.

## 1. Read the playbook

- **Workspace checked out** (a folder holding `AGENTS.md` and `bin/harold`; `bin/harold root` prints it): if Harold has not booted this session, run `bin/harold boot` first. Then read `<root>/playbooks/core/meeting-debrief.md` by absolute path and follow it exactly.
- **No workspace found:** say so in one line. Never improvise Harold's procedure from memory.

## 2. Notes for this skill
Tasks go in Harold's task list (`bin/harold task create`), the operator's only task system.
