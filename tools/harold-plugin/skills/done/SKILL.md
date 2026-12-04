---
name: done
description: "End a Harold session properly: run the final close-out. Use whenever the operator says 'done', 'wrap', 'wrap up', 'end session', \"that's it\", 'close out' or '/done'. Every session closes through it, so nothing is left unfiled and Harold is saved and pushed."
---

# Harold: done

The close-out is `bin/harold close --final`. The rule is in AGENTS.md, "Start and End Every Session": Harold's close-out saves and pushes Harold and lists anything left unfiled, and you fix what it lists. Do not work from memory.

## 1. Close out

- **Workspace checked out** (a folder holding `AGENTS.md` and `bin/harold`; `bin/harold root` prints it): if Harold has not booted this session, run `bin/harold boot` first. Then file what the session learned (the daily note, people, companies, projects, tasks) and run `bin/harold close --final` from the workspace root. Read what it prints, fix anything it lists, and run it again until it is clean. Also push every other repository you changed.
- **No workspace found:** say so in one line. Never improvise Harold's procedure from memory.

## 2. Notes for this skill

- If the operator steps away ("taking a break", "back in a bit"), that is not the end of the session: the "Taking a Break" rule in the Always On list of `playbooks/README.md` applies instead.
- Report to the operator the way a chief of staff texts: what got done, what needs them, nothing else.
