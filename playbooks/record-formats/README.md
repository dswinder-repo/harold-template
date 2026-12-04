# Record formats

Every record in the vault follows the format for its type, so a person or an agent can read any record at a glance (AGENTS.md → How Harold Writes, "Every record reads as a finished document"). Each template here is that format: the skeleton to copy, then a `FORMAT` block saying what each section holds, how long it runs and how it is updated, with a short example. **Copy only the skeleton; never copy the `FORMAT` block into a record.**

| Record | Lives in | Template |
|---|---|---|
| Project page | `projects/<Organization>/<Project>/<Project>.md`, named after the project (the map entry's `card:`) | `project.md` |
| Person | `people/<Full Name>.md` | `person.md` |
| Company | `companies/<Name>.md` | `company.md` |
| Task (a blocker is a task too) | `tasks/<Short title>.md` | `task.md` |
| Meeting | `<project folder>/meetings/YYYY-MM-DD-<slug>.md` (`research/meetings/` when it belongs to no project) | `meeting.md` |
| Intel | `research/<topic-slug>.md` | `intel.md` |
| Daily note | `daily/YYYY-MM-DD-<slug>.md` | `daily.md` |

## Rules for Every Record

1. **One record per thing.** Search first (`bin/harold search`, `bin/harold where`). If the record exists, update it; never start a second note, a "-v2", an "update" file or a dossier beside it.
2. **Update in place.** Rewrite the section so it states what is true now. Never append "Update:", "(replaced …)", dated sub-sections or a new paragraph per remark. A fact appears once, in the section whose job it is.
3. **Current sections are replaced; history sections are merged.** Sections like *Current Status* or *Where Things Stand* are rewritten whole. *Timeline* and *History* get one line per event, newest first; when they pass their length budget, the oldest lines are condensed (one line per week, then per month) and the full text moves word for word to `archive/<type>/<slug>-YYYY-MM.md`, linked from the record. Nothing is deleted without being archived or recorded in the daily note.
4. **Finished prose.** Plain, complete sentences, never pasted dictation, chat fragments or tool output. What the operator asked for or set keeps their meaning exactly, with date and source.
5. **Stay within budget.** Each format gives section lengths. Detail beyond that lives in the project's own repo or files, linked by path; the record says where.
6. **Frontmatter is the index.** Fill every field the template has; set `last_updated` on every edit; `project:` names a project from `office/projects.md` or `global`.
7. **What changed goes in the daily note,** not in the record. The record shows the result.
8. **No decision records.** There is no separate list or note of the operator's decisions: their direction is recorded in the record it belongs to (usually the project card) as part of its story, and no piece of their information ranks above another.
