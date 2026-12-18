# Harold Project Map

*The live registry of every project Harold routes work into. `harold_start_here` loads it; `harold_where` queries it; playbooks resolve folders through it instead of hardcoding paths. `playbooks/analyst/SKILL.md` cross-references new intel against the **active** projects (as `harold_status`'s pulse derives them), not against a static list.*

**Format is machine-read.** One `## ` heading per project. Fields are `- key: value` bullets directly under the heading. Keys: `folder`, `status` (only `archived` or `autonomous`, where `autonomous` is set only here, never on the project page, and `archived` may also be set on the page; leave it out otherwise), `type` (organization | venture | workstream | personal | tool, as `playbooks/project-intake/SKILL.md` defines them; an organization is a grouping such as a company or other organization, which pulse never counts as a project: it shows as active when any project inside it is active, and its own work belongs in a project under it), `parent` (the project or organization this one sits under, when it is not at the top level), `repo` (where the product's code lives, when it has its own repository), `naming` (a note on how the name is used, where it is easily confused), `upkeep` (how the project is kept up, where it runs itself), `competitors` (optional, read by the analyst playbook), `aliases` (comma-separated, what the operator actually calls it), `keywords` (comma-separated, terms that signal this project in conversation), `routes` (optional: which of the project's `documents/` and `assets/` holds what, `;`-separated), `people` (wiki-links to people cards), `card` (the project's page, `<folder>/<Folder Name>.md`; the key keeps an older name for the page), `notes`. The next step is never kept here: it lives on the project page (`formats/project.md`), and `harold_status`'s pulse reads it from there.

**Whether a project is active is derived, never written here.** `harold_status`'s pulse works it out: a project is active when its page names a manager (the `manager: <session id>` field in the page's frontmatter; blank means none) or it has activity within `HAROLD_PULSE_DAYS` days (default 14), and quiet otherwise. Quiet projects are listed plainly and never nagged; work there makes them active again on their own. The only hand-set statuses are the two that are never judged: `archived` (finished) and `autonomous` (self-maintaining, never surfaced). The live session list is the source of truth for who manages a project; the page's `manager:` field records it.

**Ending a project = set `status: archived`.** Nothing else changes; the folder, page and history stay.

**Aliases are how the operator actually refers to a thing out loud.** They are not fixed: when the operator calls something by a name that is not here, add it to that entry rather than asking for a list.

---

## Example Project
- folder: projects/Example Project
- type: workstream
- aliases: example, the sample project
- keywords: sample, demo, getting started
- routes: documents → plans, memos and documents; assets → files made elsewhere
- card: projects/Example Project/Example Project.md
- notes: A placeholder that shows the format. Delete this entry (and its folder) when your first real project is filed, or let the first intake replace it.
