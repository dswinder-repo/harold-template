# Formats

Every record in Harold follows the format for its type, and every role and playbook follows its own, so a person or an agent can read any record at a glance (AGENTS.md → How Harold Writes, "Every record reads as a finished document"). Each template here is that format: the skeleton to copy, then a `FORMAT` block saying what each section holds, how long it runs and how it is updated, with a short example. **Copy only the skeleton; never copy the `FORMAT` block into a record.** These formats are a starting point: the operator changes them to suit their own work, and the Chief of Staff makes the change on their yes.

| Record | Lives in | Template |
|---|---|---|
| Project page | `projects/<Project>/<Project>.md` (or `projects/<Organization>/<Project>/<Project>.md` inside an organization), named after the project (the map entry's `card:`) | `project.md` |
| Person | `people/<Full Name>.md` | `person.md` |
| Company | `companies/<Name>.md` | `company.md` |
| Task (a blocker is a task too) | `tasks/<Short title>.md` | `task.md` |
| Meeting | `meetings/YYYY-MM-DD <Title>.md`, unique; `project:` names the main project and `projects:` any others | `meeting.md` |
| Research note | `research/<Topic>.md`; `project:` and `projects:` name the projects it serves | `intel.md` |
| Daily note | `daily/YYYY-MM-DD <Session Name>.md` | `daily.md` |
| Role (a standing identity's job description and rules) | `roles/<name>.md` | `role.md` |
| Playbook (how a kind of recurring work is done, whatever the role) | `playbooks/<name>/SKILL.md` | `playbook.md` |

Every record is named as written, the way a person would write its title (capitals, spaces and punctuation kept), with its date first where it has one: `meetings/2026-12-04 Northwind Pricing Call.md`, `research/Retention Benchmarks.md`, `daily/2026-12-04 Harold - Chief of Staff.md`. Never a lowercase-hyphen slug; files still under an old slug name are read the same. Characters a file name cannot safely hold are left out: a colon becomes " - ", and `< > " / \ | ? * # [ ] ^` each become a space, so the task titled `[question] Which vendor?` is the file `tasks/question Which vendor.md`.

## Rules for Every Record

1. **One record per thing.** Search first (`bin/harold search`, `bin/harold where`). If the record exists, update it; never start a second note, a "-v2", an "update" file or a dossier beside it.
2. **Update in place.** Rewrite the section so it states what is true now. Never append "Update:", "(replaced …)", dated sub-sections or a new paragraph per remark. A fact appears once, in the section whose job it is.
3. **Current sections are replaced; history sections are merged.** Sections like *Current Status* or *Where Things Stand* are rewritten whole. *Timeline* and *History* get one line per event, newest first; when they pass their length budget, the oldest lines are condensed (one line per week, then per month) and the full text moves word for word to `archive/<type>/<Name> YYYY-MM.md` (for a project page, to `archive/<Project> YYYY-MM.md` in the project's own folder), linked from the record. Nothing is deleted without being archived or recorded in the daily note.
4. **Finished prose.** Plain, complete sentences, never pasted dictation, chat fragments or tool output. What the operator asked for or set keeps their meaning exactly, with its date and source written into the sentence ("The operator set a 20% annual discount on 24 Nov").
5. **Stay within budget.** Each format gives section lengths. Detail beyond that lives in the project's own repo or files, linked by path; the record says where. A project page is measured in characters, per section (`project.md`: Current Status about 700 in seven bullets, Details up to 6,000, the whole page under 12,000), because a page packed into long lines passes a line count; close-out checks a changed page, sending the session back when a section is 50% over or lines were cut without first being archived, and the clean-up audit checks every active one (`bin/harold check --project-pages`).
6. **Frontmatter is the index.** Fill every field the template has; set `last_updated` on every edit; `project:` names a project from `office/projects.md` or `global`.
7. **What changed goes in the daily note,** not in the record. The record shows the result.
8. **No decision records.** There is no separate list or note of the operator's decisions: their direction is recorded in the record it belongs to (usually the project page) as part of its story, and no piece of their information ranks above another.
