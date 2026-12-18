---
name: project-intake
description: "Give every new project its whole folder, an office/projects.md entry, a project page, its manager and the tasks already mentioned for it, so sessions can find it and work starts at once. Use automatically whenever the operator mentions a project, client, engagement, venture or workstream that `harold_where` cannot resolve (they never announce a new project, they start working on it), and when another playbook hands over an unmapped project or the Chief of Staff is about to launch a project's manager."
---
# Playbook: Project Intake

## Steps

1. **Detect it (passive).** Monitor every message for a body of work that will produce files and needs a home:
   - a new project for someone else, such as an employer or a customer ("I'm doing some work for…", "they want a proposal on…");
   - a new venture, product, or experiment ("I want to try…", "thinking about launching…");
   - a new workstream inside an existing project or organization ("they want us to look at…");
   - a deliverable that does not fit any existing folder (a memo, model, deck, or tool for something unmapped);
   - a name the operator uses for a project that `harold_where` cannot resolve (it finds no match, or it is not confident and lists the closest `candidates`).
   - **Still triggered (never a reason to skip):** the idea is exploratory, nothing is agreed, a partner has not said yes, or the name is provisional. The right entry files the open points in `notes`, with no status line (whether a project is active is derived; see Status below). A body of work that already produced a deliverable (a concept doc, a memo) is a project, full stop.
   - **Not triggered by:** a one-off question with no follow-on work; personal life topics with no work output; anything that resolves to an existing map entry (that is an update, not an intake).
2. **Check new vs existing (mandatory, before creating anything).**
   1. `harold_where` with "<what the operator called it>" (`confident` is a clear match; not confident, with `candidates`, is no clear match; no match and no candidates is nothing): the project map is the primary check.
      - Clear match: an existing project. Work in its folder, and if the operator used a name the map did not list, add that name to the entry's `aliases` line if it points to this one project and no other (see step 6).
      - No clear match: never act on the closest guess. Ask the operator one closed question ("Is this Acme Website or Acme App?"), then add their answer as an alias in `office/projects.md` so the same words resolve next time.
      - Nothing at all matching: a new project; continue the checks.
   2. Search `office/projects.md` (`file_read`) for the folder, keywords, and linked people.
   3. Look for a project page (`<Folder Name>.md`) in the folders under `projects/` (`file_list`).
   4. Check the top-level folders (`file_list`) for a folder that obviously matches.
   - **If the project exists:** update, do not duplicate. Add the alias. Set `status: archived` if the operator says it has ended; on hold or revived needs no change, because active and quiet are derived (step 3). Do NOT create a second folder or page. Confirm: "Filed under [Project] — added alias '[name]'." Answer whatever they asked from the folder and card, and say nothing about intake. Stop here.
   - **If the project is new:** continue with the full cascade below.
3. **Classify it.**
   - **Type:**

     | Type | Indicators |
     |------|------------|
     | **organization** | A business or other organization with its own folder, inside which projects nest (the organizations listed in `office/projects.md`). Whether the operator owns it or holds a role in it is stated in the entry's notes. (The older spelling `organisation` is still read the same.) |
     | **venture** | Something the operator owns and is building to earn (a company, an agency, a product) |
     | **workstream** | A body of work for an organization, or one piece of a larger effort |
     | **personal** | Side project, experiment, family, no revenue intent |
     | **tool** | Software Harold or the operator runs (an MCP server, a QA tool) |

     If unclear between an organization and a workstream, default to **workstream** until it has its own business, team or counterparty. If truly ambiguous, ask the operator one closed question: "Is [X] its own thing, or part of [nearest existing project]?" Never ask them to describe the architecture of their work.
   - **Parent:** there are two levels at most. A project that belongs to an organization goes under it, at `projects/<Organization>/<Project Name>/`, and the map entry names the organization in `notes`; any other project goes at `projects/<Project Name>/`. A project is never nested inside another project: a piece of a larger project is a topic on its page, or its own project beside it. A new organization gets its own folder under `projects/` and a map entry of type `organization`. Every project is kept to itself.
   - **Status:** a new entry has no `status:` line. Whether a project is active is derived, not set: `harold_status` (section `pulse`) counts it active while its page names a manager (`manager:`) or it has activity within `HAROLD_PULSE_DAYS`, and quiet otherwise. On hold or "later" needs no entry change: with no work and no manager it goes quiet on its own. Only two statuses are written by hand:
     - **archived:** ended. Ending a project = set `status: archived`. Nothing else changes; folder, page and history stay. When the operator says a project will end on a future date, add a note to the entry now (for example "ends end of Sept 2026 per the operator") and set `status: archived` when that date comes. Nothing deleted, nothing moved.
     - **autonomous:** self-maintaining; never surfaced in briefs, alerts or reviews. It is set only on the map entry in `office/projects.md`, never on the project page.
4. **Keep the management in Harold and a product in its own repository.** The project's page, decisions, plans, tasks and notes live in Harold. Everything belonging to a product (code, design files, logos, assets, product docs) lives in the product's own repository, laid out the way a product team would lay one out, with its own hosting project if it needs hosting; never a branch or folder inside another project's repository or hosting project. Propose a new repository to the operator only when the work becomes a product that will be shipped or published on its own (a website, an AI tool, a game, a tool); scripts, analysis and one-off files made for the project stay in Harold. A session that cannot create repositories asks the operator to create the empty repository under their own GitHub account or organization, then starts workers on it.
5. **Create the folder whole** at the path step 3 resolved (`projects/<Project Name>/`, or under its parent), named the way a person names a folder (capitals and spaces). The folder is made whole, with exactly four parts: the project's page, `documents/`, `assets/` and `archive/`, each made now (a folder is made by writing a file into it with `file_write`), with an empty `.gitkeep` file in each part that has nothing in it yet so the folder exists; no README and nothing loose. Meetings and research go to the shared `meetings/` and `research/` homes, naming the project in their frontmatter.
6. **Add the map entry** to `office/projects.md`: one `## Name` heading with the fields the file header defines (the next step is not one of them: it lives on the project page): `folder`, `type`, `aliases` (names the operator actually uses that point to this one project and could not fit another or a future one: "the Acme website", never "the website" or "the company"), `keywords` (names, orgs, products, places that will signal this project in conversation), `routes` (optional: which of `documents/` or `assets/` holds what), `people` (wiki-links), `card`, `competitors` (optional, read by the analyst playbook), `notes` (the parent organization, and any rule that keeps this project apart from another). Verify with `harold_where` on "<name>" that it resolves.
7. **Create the project page** at `<folder>/<Folder Name>.md` (named after the project) in the format of `formats/project.md`, with every frontmatter field the format has (`manager:` is set in step 10, when the manager is launched), and point the map entry's `card:` at it. Write what the operator said in their own words into Details and History, dated from `harold_start_here`, so their vocabulary survives; their purpose, the goal, the next step (ask once if they did not say it), the counterparty, and any rule that keeps it apart from another project (work for one organization that must never mix with another's) go on the page; `harold_status`'s pulse reads the next step from there. The operator's direction is recorded there as part of the project's story, never as a separate decision list. Add `[[wiki-links]]` to every person and company already in the records that the project touches.
8. **Cross-link.** For each linked person or company card, add the project to its `## Related` section as a link to its page by the page's name (`[[<Project Name>]]`).
9. **Write the project's rules.** If the operator's words include a correction or constraint specific to this project, write it as a plain sentence on the project's page, under a Working Rules topic in its Details, so future sessions on this project inherit it.
10. **Launch the project's manager.** Start it the way `roles/chief-of-staff.md` → Start a PM describes (its model, its name and the fixed launch brief), and set `manager: <session id>` on the page in the same turn.
11. **Create the tasks the operator mentioned.** Each thing they asked for or that is owed on the project becomes a task (`task_create` with the title and project, and `due` when a date was given; in the operator's own task manager instead when `HAROLD_TASKS` names one), so none is left only in the conversation.
12. **Hand on, every time.** The people the operator named → `playbooks/contacts/SKILL.md`; what they said about the project and its domain → `playbooks/analyst/SKILL.md` (the new project is now in its relevance set). A requested deliverable is produced in the new folder in the same turn: intake is never a separate step from the work.
13. **Log and confirm.** Write in today's daily note: "Project intake: [name] → [folder], card, map entry, manager, tasks." Confirm to the operator in one line where it was filed (for example "Filed as a workstream under Acme → `projects/Acme/Website Refresh/`. Proposal draft below.").

## Rules That Apply Throughout

- **The Chief of Staff carries out intake.** Any other session that meets a new project hands it to the Chief of Staff, with what the operator said about it.
- **If data is missing:** create the entry with what is known and `TODO` markers on the unknown fields. A thin entry that resolves beats a perfect entry that never gets written.

## What Done Looks Like

`harold_where` resolves the project to its folder, which holds its page and its three other parts; the map entry, page and cross-links exist; its manager is running and named on the page; every task the operator mentioned is a task (a card, or in the operator's task manager); the people and intel have been handed on; and any deliverable the operator asked for is in the folder.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: project-intake', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] New vs existing checked first; an existing project got its alias, not a duplicate (step 2)
- [ ] Type, parent and status settled (step 3)
- [ ] Product material kept out of Harold; management kept in it (step 4)
- [ ] Folder exists with all four parts (a `.gitkeep` in each empty one) and nothing loose (step 5)
- [ ] `harold_where` on "<name>" resolves to the new entry (step 6)
- [ ] `<folder>/<Folder Name>.md` exists per `formats/project.md`, with the operator's words kept, and the map's `card:` points at it (step 7)
- [ ] Every person/company card this touches links back (step 8)
- [ ] Project-specific rules written on the page (step 9)
- [ ] Manager launched and `manager:` set on the page (step 10)
- [ ] Every task the operator mentioned is a task (a card, or in the operator's task manager) (step 11)
- [ ] People handed to contacts and the project to the analyst; any requested deliverable is in the folder, not only in chat (step 12)
- [ ] Daily note line written; filing confirmed in one line (step 13)
