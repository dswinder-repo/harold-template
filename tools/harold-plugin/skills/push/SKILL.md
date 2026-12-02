---
name: push
description: "Ship code to GitHub with proper commit hygiene. Use on '/push', 'push', 'ship it', 'commit and push', '/deploy', 'deploy', and at the end of any coding session: unpushed commits are invisible work."
---

# Harold: push

The playbook is the only source of this procedure. This file just routes you to it: do not work from memory or from this file.

## 1. Read the playbook

- **Workspace checked out** (a folder holding `AGENTS.md` and `bin/harold`; `bin/harold root` prints it): if Harold has not booted this session, run `bin/harold boot` first. Then read `<root>/playbooks/core/ship-to-github.md` by absolute path and follow it exactly. Section 5 of that playbook covers previews and verifying a deploy.
- **No workspace found:** say so in one line. Never improvise Harold's procedure from memory.

## 2. Notes for this skill
No AI attribution in commits or pull requests (no Co-Authored-By, model or session trailer, no 'Generated with' footer). A deploy is reported as working only after it is tested: `playbooks/core/ship-to-github.md` section 5. This skill needs a checked-out repository; from a chat with no workspace, say so instead of improvising.
