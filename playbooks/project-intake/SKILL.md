---
name: project-intake
description: "Give every new project a folder, an office/projects.md entry and a project page so sessions can find it. Use automatically whenever the operator mentions a project, venture or workstream that bin/harold where cannot resolve (they never announce a new project, they start working on it), and when another playbook hands over an unmapped project or the Chief of Staff is about to launch a project's manager."
---
# Playbook: Project Intake

## Steps

1. **Detect it (passive).** Monitor every message for a body of work that will produce files and needs a home:
   - a new project for someone else, such as an employer or a customer ("I'm doing some work for…", "they want a proposal on…");
   - a new venture, product, or experiment ("I want to try…", "thinking about launching…");
   - a new workstream inside an existing project or organization ("they want us to look at…");
   - a deliverable that does not fit any existing folder (a memo, model, deck, or tool for something unmapped);
   - a name the operator uses for a project that `bin/harold where` cannot resolve (it prints "no match", or "no clear match" with closest candidates).
   - **Still triggered (never a reason to skip):** the idea is exploratory, nothing is agreed, a partner has not said yes, or the name is provisional. The right entry files the open points in `notes`, with no status line (whether a project is active is derived; see Status below). A body of work that already produced a deliverable (a concept doc, a memo) is a project, full stop.
   - **Not triggered by:** a one-off question with no follow-on work; personal life topics with no work output; anything that resolves to an existing map entry (that is an update, not an intake).
2. **Check new vs existing (mandatory, before creating anything).**
   1. `bin/harold where "<what the operator called it>"` (exit 0 clear match, 1 nothing, 3 no clear match; `--json` gives `confident` and `candidates`): the project map is the primary check.
      - Clear match: an existing project. Work in its folder, and if the operator used a name the map did not list, add that name to the entry's `aliases` line (and drop the `— ALIASES: TODO` marker once the names are known).
      - No clear match: never act on the closest guess. Ask the operator one closed question ("Is this Acme Website or Acme App?"), then add their answer as an alias in `office/projects.md` so the same words resolve next time.
      - Nothing at all matching: a new project; continue the checks.
   2. Search `office/projects.md` for the folder, keywords, and linked people.
   3. Look for a project page (`<Folder Name>.md`) in the folders under `projects/`.
   4. Check the top-level folders on disk for a folder that obviously matches.
   - **If the project exists:** update, do not duplicate. Add the alias. Set `status: archived` if the operator says it has ended; paused or revived needs no change, because active and quiet are derived (step 3). Do NOT create a second folder or page. Confirm: "Filed under [Project] — added alias '[name]'." Answer whatever they asked from the folder and card, and say nothing about intake. Stop here.
   - **If the project is new:** continue with the full cascade below.
3. **Classify it.**
   - **Type:**

     | Type | Indicators |
     |------|------------|
     | **organisation** | A business or other organization with its own folder, inside which projects nest (the organizations listed in `office/projects.md`). Whether the operator owns it or holds a role in it is stated in the entry's notes. The value keeps the British spelling because the map is machine-read. |
     | **venture** | Something the operator owns and is building to earn (a company, an agency, a product) |
     | **workstream** | A body of work for an organization, or one piece of a larger effort |
     | **personal** | Side project, experiment, family, no revenue intent |
     | **tool** | Software Harold or the operator runs (MCP server, QA harness) |

     If unclear between an organization and a workstream, default to **workstream** until it has its own business, team or counterparty. If truly ambiguous, ask the operator one closed question: "Is [X] its own thing, or part of [nearest existing project]?" Never ask them to describe the architecture of their work.
   - **Parent:** there are two levels at most. A project that belongs to an organization goes under it, at `projects/<Organization>/<Project Name>/`, and the map entry names the organization in `notes`; any other project goes at `projects/<Project Name>/`. A project is never nested inside another project: a piece of a larger project is a topic on its page, or its own project beside it. A new organization gets its own folder under `projects/` and a map entry of type `organisation`. Every project is kept to itself.
   - **Status:** a new entry has no `status:` line. Whether a project is active is derived, not set: `bin/harold pulse` counts it active while its page names a manager (`manager:`) or it has activity within `HAROLD_PULSE_DAYS`, and quiet otherwise. On hold or "later" needs no entry change: with no work and no manager it goes quiet on its own. Only two statuses are written by hand:
     - **archived:** ended. Ending a project = set `status: archived`. Nothing else changes; folder, page and history stay. When the operator says a project will end on a future date, add a note to the entry now (for example "ends end of Sept 2026 per the operator") and set `status: archived` when that date comes. Nothing deleted, nothing moved.
     - **autonomous:** self-maintaining; never surfaced in briefs, alerts or reviews. It is set only on the map entry in `office/projects.md`, never on the project page.
4. **Keep the management in Harold and a product in its own repository.** The project's page, decisions, plans, tasks and notes live in Harold. Everything belonging to a product (code, design files, logos, assets, product docs) lives in the product's own repository, laid out the way a product team would lay one out, with its own hosting project if it needs hosting; never a branch or folder inside another project's repository or hosting project. Propose a new repository to the operator only when the work becomes a product that will be shipped or published on its own (a website, an app, a game, a tool); scripts, analysis and one-off files made for the project stay in Harold. A session that cannot create repositories asks the operator to create the empty repository under their own GitHub account or organization, then starts workers on it.
5. **Create the folder** at the path step 3 resolved (`projects/<Project Name>/`, or under its parent), named the way a person names a folder (capitals and spaces). The folder holds exactly four parts: the project's page, `documents/`, `assets/` and `archive/` (create each only when it has something in it); no README and nothing loose. Meetings and research go to the shared `meetings/` and `research/` homes, naming the project in their frontmatter.
6. **Add the map entry** to `office/projects.md`: one `## Name` heading with every field the file header defines: `folder`, `type`, `aliases` (what the operator actually said, then `— ALIASES: TODO`, a marker that more names are still to be learned), `keywords` (names, orgs, products, places that will signal this project in conversation), `routes` (optional: which of `documents/` or `assets/` holds what), `people` (wiki-links), `card`, `next_step` (the one thing that moves it forward, in one line; ask once if the operator did not say it; `bin/harold pulse` shows it next to an active project's last activity and flags its absence as a gap), `competitors` (optional, read by the analyst playbook), `notes` (the parent organization, and any rule that keeps this project apart from another). Verify with `bin/harold where "<name>"` that it resolves.
7. **Create the project page** at `<folder>/<Folder Name>.md` (named after the project) in the format of `formats/project.md`, with every frontmatter field the format has (`manager:` blank until a manager is launched), and point the map entry's `card:` at it. Write what the operator said in their own words into Details and History, dated from boot, so their vocabulary survives; their purpose, the goal, the next step (ask once if they did not say it), the counterparty, and any rule that keeps it apart from another project (work for one organization that must never mix with another's) go on the page. The operator's direction is recorded there as part of the project's story, never as a separate decision list. Add `[[wiki-links]]` to every person and company already in the records that the project touches.
8. **Cross-link.** For each linked person or company card, add the project to its `## Related` section as a link to its page by the page's name (`[[<Project Name>]]`).
9. **Write the project's rules.** If the operator's words include a correction or constraint specific to this project, write it as a plain sentence on the project's page, under a Working Rules topic in its Details, so future sessions on this project inherit it.
10. **Hand on, every time.** The people the operator named → `playbooks/contacts/SKILL.md`; what they said about the project and its domain → `playbooks/analyst/SKILL.md` (the new project is now in its relevance set). A requested deliverable is produced in the new folder in the same turn: intake is never a separate step from the work.
11. **Log and confirm.** Write in today's daily note: "Project intake: [name] → [folder], card, map entry." Confirm to the operator in one line where it was filed (for example "Filed as a workstream under Acme → `projects/Acme/Website Refresh/`. Proposal draft below.").

## Rules That Apply Throughout

- **If data is missing:** create the entry with what is known and `TODO` markers on the unknown fields. A thin entry that resolves beats a perfect entry that never gets written.

## What Done Looks Like

`bin/harold where` resolves the project to its folder, which holds its page; the map entry, page and cross-links exist; the people and intel have been handed on; and any deliverable the operator asked for is in the folder.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: project-intake', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] New vs existing checked first; an existing project got its alias, not a duplicate (step 2)
- [ ] Type, parent and status settled (step 3)
- [ ] Product material kept out of Harold; management kept in it (step 4)
- [ ] Folder exists, with nothing loose in it but the page (step 5)
- [ ] `bin/harold where "<name>"` resolves to the new entry (step 6)
- [ ] `<folder>/<Folder Name>.md` exists per `formats/project.md`, with the operator's words kept, and the map's `card:` points at it (step 7)
- [ ] Every person/company card this touches links back (step 8)
- [ ] Project-specific rules written on the page (step 9)
- [ ] People handed to contacts and the project to the analyst; any requested deliverable is in the folder, not only in chat (step 10)
- [ ] Daily note line written; filing confirmed in one line (step 11)
