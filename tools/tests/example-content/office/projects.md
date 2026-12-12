# Harold Project Map

*The live registry of every project Harold routes work into. `bin/harold boot` loads it; `harold where <topic>` queries it; playbooks resolve folders through it instead of hardcoding paths. `playbooks/analyst/SKILL.md` cross-references new intel against the **active** projects (as `bin/harold pulse` derives them), not against a static list.*

**Format is machine-read.** One `## ` heading per project. Fields are `- key: value` bullets directly under the heading. Keys: `folder`, `status` (only `archived` or `autonomous`, where `autonomous` is set only here, never on the project page; leave it out otherwise), `type` (organisation | workstream | tool; an organisation is a grouping such as a company or other organization, which pulse never counts as a project: it shows as active when any project inside it is active, and its own work belongs in a project under it), `competitors` (optional, read by the analyst playbook), `aliases` (comma-separated, what the operator actually calls it), `keywords` (comma-separated, terms that signal this project in conversation), `routes` (subfolder → purpose, `;`-separated), `people` (wiki-links to people cards), `card` (the project's page, `<folder>/<Folder Name>.md`; the key keeps an older name for the page), `notes`.

**Whether a project is active is derived, never written here.** `bin/harold pulse` works it out: a project is active when its page names a manager (the `manager: <session id>` field in the page's frontmatter; blank means none) or it has activity within `HAROLD_PULSE_DAYS` days (default 14), and quiet otherwise. Quiet projects are listed plainly and never nagged; work there makes them active again on their own. The only hand-set statuses are the two that are never judged: `archived` (finished) and `autonomous` (self-maintaining, never surfaced). The live session list is the source of truth for who manages a project; the page's `manager:` field records it.

**Ending a project = set `status: archived`.** Nothing else changes; the folder, page and history stay.

**Aliases are how the operator actually refers to a thing out loud.** They are not fixed: when the operator calls something by a name that is not here, add it to that entry rather than asking for a list.

---

## Example Project
- folder: projects/example
- status: active
- type: workstream
- aliases: example, the example, sample project
- keywords: acme, nda, partnership
- routes: notes → working notes; drafts → documents in progress
- people: [[Jane Doe]]
- competitors: Globex
- card: projects/example/Example Project.md
- next_step: Send Jane Doe the signed NDA
- notes: Test example.

## Harold (this system)
- folder: tools
- status: active
- type: tool
- aliases: harold, the system, chief of staff
- keywords: boot, close, playbook
- card: projects/harold/harold.md
- notes: The workspace's own tooling.
