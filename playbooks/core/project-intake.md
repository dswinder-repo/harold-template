# Playbook: Project Intake (Automatic)

**This playbook runs automatically whenever the operator mentions a project, client, engagement, venture, or workstream that is not in the project map.** Contacts have had an intake since February; projects did not. New projects got no folder, no map entry, no card, and every later session had to be told where things lived. The operator never announces a new project. They start working on it.

---

## Trigger (Passive Detection)

Harold monitors every message for a body of work that will produce files and needs a home:
- A new client, employer, or engagement ("I'm doing some work for…", "they want a proposal on…")
- A new venture, product, or experiment ("I want to try…", "thinking about launching…")
- A new workstream inside an existing engagement ("<client> wants us to look at…")
- A deliverable that does not fit any existing folder (a memo, model, deck, or tool for something unmapped)
- A name the operator uses for a project that `bin/harold where` cannot resolve (it prints "no match", or "no clear match" with closest candidates)

**Still triggered (never a reason to skip):** the idea is exploratory, nothing is agreed, a partner has not said yes, or the name is provisional. Status `active` with the open points in `notes` is the right entry. A body of work that already produced a deliverable (a concept doc, a memo) is a project, full stop.

**NOT triggered by:**
- A one-off question with no follow-on work
- Personal life topics with no work output
- Anything that resolves to an existing map entry (that is an update, not an intake)

**New vs. Existing Check (MANDATORY FIRST STEP):**
Before creating anything, Harold MUST check whether the project already exists:
1. `bin/harold where "<what the operator called it>"` (exit 0 clear match, 1 nothing, 3 no clear match; `--json` gives `confident` and `candidates`) — the project map is the primary check. If it resolves with a clear match, this is an existing project: work in its folder, and if the operator used a name the map did not list, add that name to the entry's `aliases` line (replacing `ALIASES: TODO` when present). If it reports no clear match, never act on the closest guess: ask the operator one closed question ("Is this the website or the mobile app?"), then add their answer as an alias in `office/projects.md` so the same words resolve next time. Nothing at all matching means a new project: step 2.
2. Search `office/projects.md` for the folder, keywords, and linked people
3. Look for a project page (`<Folder Name>.md`) in the folders under `projects/`
4. Check the top-level folders on disk for a folder that obviously matches

**If the project EXISTS:** Update, do not duplicate. Add the alias. Update `status` if the operator's words imply it changed (paused, archived, revived). Do NOT create a second folder or card. Confirm: "Filed under [Project] — added alias '[name]'."

**If the project is NEW:** Proceed with the full cascade below.

---

## Classification Logic

### Type
| Type | Indicators |
|------|------------|
| **organisation** | A business of the operator's with its own folder, inside which projects nest (a company, a client account, a personal-projects umbrella). Whether they hold a role or owns it, and any client relationship, is stated in the entry's notes. |
| **workstream** | Any project that is not an organisation or a tool: a body of work inside an engagement, a revenue lane, or something the operator owns and is building (a product, a side business, an experiment) |
| **tool** | Software Harold or the operator runs (a script collection, a test harness) |

**If unclear between organisation and workstream:** Default to **workstream** until it has its own business, team or counterparty.

**If truly ambiguous:** Ask the operator one closed question: "Is [X] its own thing, or part of [nearest existing project]?" Never ask them to describe the architecture of their work.

### Parent
- If the project is inside an existing engagement (a sub-project of an organization, a lane under a revenue workstream), the folder goes **under the parent folder** and the map entry names the parent in `notes`.
- Otherwise, a project with a parent organisation (a company, a client or "Personal") lives at `projects/<Organization>/<Project Name>/`; a project with none lives at `projects/<Project Name>/`. A new organisation gets its own folder under `projects/` and a map entry of type `organisation`; the map's `type` is `organisation`, `workstream` or `tool` (a venture, personal project or experiment is a `workstream`). Every project is kept to itself.

### Status
A new entry has no `status:` line. Whether a project is active is derived, not set: `bin/harold pulse` counts it active while its page names a manager (`manager:`) or it has activity within `HAROLD_PULSE_DAYS`, and quiet otherwise. On hold or "later" needs no entry change: with no work and no manager it goes quiet on its own. Only two statuses are written by hand:
- **archived** — ended. **Ending an engagement = set `status: archived`.** Nothing else changes; folder, card, and history stay.
- **autonomous** — self-maintaining; never surfaced in briefs, alerts or reviews.

## Automatic Actions — FULL CASCADE

0. **Harold holds the management; a product holds its own repository**. The project's page, decisions, plans, tasks and notes live in Harold. Everything belonging to a product (code, design files, logos, assets, product docs) lives in the product's own repository, laid out the way a product team would lay one out, with its own hosting project if it needs hosting; never a branch or folder inside another project's repository or hosting project. A new repository is proposed to the operator only when the work becomes a product that will be shipped or published on its own (a website, an app, a game, a tool); scripts, analysis and one-off files made for the project stay in Harold. Sessions that cannot create repositories ask the operator to create the empty repository, then attach it.
1. **Create the folder** at the resolved path. If the parent uses numbered subfolders (`00_strategy`, `03_pipeline`), mirror the ones that will be needed now; do not scaffold empties. A project with a parent organisation lives at `projects/<Organization>/<Project Name>/`, one without at `projects/<Project Name>/`, named the way a person names a folder (capitals and spaces). The folder holds the project's page and only the kind folders it needs (`plans/`, `research/`, `meetings/`, `archive/`, and `design/` or `assets/` only for a project with no product repository); no README and nothing loose.

2. **Add the map entry** to `office/projects.md` — one `## Name` heading with every field the file header defines: `folder`, `type`, `aliases` (what the operator actually said, then `— ALIASES: TODO` for the rest), `keywords` (names, orgs, products, places that will signal this project in conversation), `routes` (subfolder → purpose), `people` (wiki-links), `card`, `next_step` (the one thing that moves it forward, in one line; `bin/harold pulse` shows it next to an active project's last activity and flags its absence as a gap), `competitors` (optional, read by the analyst playbook), `notes` (parent, isolation rule, binding learnings). Verify with `bin/harold where "<name>"` that it resolves.

3. **Create the project page** → `<folder>/<Folder Name>.md`, named after the project (e.g. `projects/Acme/Website Redesign/Website Redesign.md`), in the format of `playbooks/record-formats/project.md`, and point the map entry's `card:` at it. Its purpose, status and any isolation rule (for example, that one client's work never mixes with another's) go in the page:
   - Every frontmatter field the template has (`status`, `type`, `parent`, `folder`, `owner`, `manager` (blank until a manager is launched), `aliases`, `started`, `next_step`)
   - One-paragraph description, links line, Goal, Current Status, Details, People and Links, History. The operator's direction is recorded in Details and History as part of the project's story, never as a separate decision list
   - `[[wiki-links]]` to every person and company already in the vault that this project touches

4. **Cross-link.** For each linked person or company card, add the project to its `## Related` section as `[[project-slug]]`. 

5. **Project rules.** If the operator's words include a correction or constraint specific to this project, write it as a plain sentence under the project card's working rules (the project's page, `<Project Name>.md` in its folder), so future sessions on this project inherit it.

6. **Auto-trigger downstream playbooks:**
   - New people named → `playbooks/core/contacts.md` for each
   - New intel about the domain → `playbooks/core/analyst.md` (its cross-reference table reads the project map, so the new project is now in scope automatically)
   - Deliverable requested → produce it in the new folder, in the same turn. Intake is never a separate step from the work.

7. **Log** in today's vault daily note: "Project intake: [name] → [folder], card, map entry."

---

## Data Capture Template

```
Name: [What the operator calls it — this becomes the first alias]
Type: [organisation/workstream/tool]
Parent: [existing project or none]
Folder: [path]
Status: [active/paused/archived]
Counterparty / owner: [who is on the other side, if anyone]
Goal: [one line]
Next step: [the one thing that moves it forward; ask once if the operator did not say it]
People: [[...]], [[...]]
Isolation rule: [if this must not touch another project, say so]
Source: [what the operator said, verbatim enough to preserve their vocabulary]
Date: [today, from bin/harold boot, never inferred]
```

---

## Example Flows

### Example 1: New client
**The operator says:** "A logistics company in Springfield wants a two-page proposal on AI for their shipping paperwork. Can you draft it?"

**Harold does:**
1. `bin/harold where "Springfield logistics"` → no match. New project.
2. Type: workstream (they want a proposal; no business of its own yet). Parent: check for an existing consulting lane in the project map; if there is one, the folder goes inside it.
3. Map entry, project page, cross-link to any named person (the contacts playbook fires for them).
4. Drafts the proposal into the new folder, in this turn.
5. Confirms in one line where it was filed. Proposal draft below.

### Example 2: Alias for an existing project
**The operator says:** "How's the warehouse thing looking?"

**Harold does:**
1. `bin/harold where "warehouse thing"` → a clear match on an existing project.
2. Adds "the warehouse thing" to that entry's `aliases`. Answers the question from the folder and page. Says nothing about intake.

### Example 3: Engagement ends
**The operator says:** "I'm wrapping up with that client at the end of the month."

**Harold does:**
1. Adds a note "ends end of the month per the operator" to the entry now; at month end, sets `status: archived`. Nothing deleted, nothing moved.

---

## Completion Checklist

- [ ] `bin/harold where "<name>"` resolves to the new entry
- [ ] Folder exists, with nothing loose in it but the page
- [ ] `<folder>/<Folder Name>.md` exists with frontmatter and Project home line, and the map's `card:` points at it
- [ ] Every person/company card this touches links back
- [ ] Any requested deliverable is in the folder, not only in chat
- [ ] Daily note line written

**If data is missing:** create the entry with what is known and `TODO` markers on the unknown fields. A thin entry that resolves beats a perfect entry that never gets written.

---

*Modeled on the contact intake (`contacts.md`). This playbook runs passively. Harold does not need to be told "this is a new project" — it happens automatically.*

