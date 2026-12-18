---
name: {{kebab-case-name, the same as the playbook's folder}}
description: "{{What the playbook does, in one sentence. Then when to use it: 'Use when ...', with the phrases and situations that fire it.}}"
---
# Playbook: {{Title}}

{{Optional: one or two lines of standing context, such as "Advice only: this playbook writes nothing."}}

## Steps

1. **{{Step name}}.** {{What to do, naming the file or record it writes to.}}
2. **{{Step name}}.** {{...}}

## Rules That Apply Throughout

- **If data is missing:** {{what to do when a source cannot be read.}}
- {{Rules that hold across every step.}}

## What Done Looks Like

{{Two or three sentences: the state of the records and what the operator has received when the playbook has run.}}

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: <playbook name>', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] {{One line per step or rule that can be checked}} (step 1)

<!-- FORMAT: playbook. Copy only the skeleton above, never this block.

A playbook is a kind of work any agent uses, whatever its role. It lives in its own folder,
`playbooks/<name>/SKILL.md`. Its
`description` is its only listing: every AI tool sees its "Use …" sentence (the trigger, cut to about 190 characters) in
the Harold connector's standing note, on every turn, and `harold_start_here` lists the playbook's name.

- Frontmatter: the standard SKILL.md format. `name` is the folder's name, in lowercase with hyphens. `description` is
  one paragraph, under about 600 characters, saying what the playbook does and then, in a sentence starting "Use", when
  to use it; any agent decides from it alone whether to load the playbook, so it carries the trigger phrases.
- Title: `# Playbook: <Title>`. There are no Purpose or Trigger lines: the description already says what the playbook
  does and when it fires. A playbook holds only how the work is done, never the history of why it is done that way
  (that goes in the daily note).
- Steps: numbered, in the order they are done; a long playbook may group them under `### 1. <Part>` headings. Every step
  names the file it writes to; a step that says "update the relevant systems" is not a step. Resolve project folders
  through `office/projects.md` (`harold_where`), never by hard-coded path.
- Rules That Apply Throughout: rules that hold across every step, including what happens when data is missing.
- What Done Looks Like: the end state in plain words, so the agent knows when to stop.
- Completion Checklist: one checkable line per step or rule, each naming the step it checks.
- Sections are titled exactly as above, whatever language the prose is in. Extra `##` sections are allowed where a playbook needs them (a
  template it fills in, a reference table) but are warned about, so they stay rare.
- About 250 lines at most; detail beyond that goes to a reference file in the playbook's own folder, linked.
- A new playbook is proposed to the operator first and written only on their yes (`AGENTS.md`, "Harold changes only when the operator decides").
  When a new or changed playbook is missing its frontmatter or a section, or has them out of order, the connector
  refuses the write (code `filing`) until it is fixed; anything else it only warns about.

Example (shortened):

---
name: where-things-stand
description: "A concise summary worked out from the cards: active projects, flags, stale relationships and upcoming deadlines. Use when the operator says 'status', 'where are we' or 'dashboard'. Advice only."
---
# Playbook: Where Things Stand

## Steps

1. **Read the alerts.** Call `harold_status` with section `alerts` and list the open Blocker tasks.
2. **Present a concise summary.**
-->
