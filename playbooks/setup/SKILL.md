---
name: setup
description: "Stand up Harold's scaffolding for a new operator: choose where it lives, make their own private copy of the starter, set their name and time zone, say where their tasks and contacts live, wire the harnesses they use, run the first check and start the Chief of Staff session. Use when the operator says 'set up Harold', 'help me get started with Harold', a first run in a fresh copy of the starter, when `bin/harold check` or boot says `origin` is still the public starter or `HAROLD_TZ` is not set, or when the operator points their harness at the starter repository and asks for Harold."
---
# Playbook: Setup

Harold is a framework: records, roles, playbooks and a constitution, plus a small command-line tool (`bin/harold`, Node, and `bin/harold-index`, Python standard library only) that helps run them. There is no database, no server and no account to create beyond git hosting. Setup stands the scaffolding up; the operator then fills it in with their own details and changes whatever does not fit how they work.

## Steps

### How to Run This Playbook

- **You do the work; the operator answers questions.** Ask for each detail in conversation, then write it into the files yourself. Never ask the operator to open or edit a file, and never guess a detail they have not given you.
- **One step at a time, in order.** Say what the step is for in one sentence, ask what you need, do it, confirm it in one line, and move on.
- **Say this early, in plain words:** Harold saves the operator's work by committing it with git and pushing it to their own private repository at the end of every turn. That repository will hold their working life (people, meetings, decisions), so it must be private, and it must be theirs.
- **If the operator stops partway,** the next session picks up where this one left off: `bin/harold check` names what is still missing, and this playbook resumes at the first unfinished step.
- **You need a shell.** Setup needs to run commands, on the operator's computer or in a cloud session. On a computer, git, Node 18 or newer and Python 3.8 or newer must be installed (help the operator install whichever is missing); cloud sessions usually have them. If your harness can only chat, say so and ask the operator to paste the same instruction into a harness that can run commands.

### 1. Where Harold Lives, and a Private Copy

**First, ask where the operator wants to keep Harold.** Explain the two ways in plain words and let them choose. They can change their mind later: either way, everything is in their private repository.

> **1. In the cloud.** Harold lives only in your private GitHub repository. You start a session in your harness's cloud from that repository, it copies Harold at the start and saves back at the end of every turn. Nothing stays on your computer, and you can pick up from any device. You need a harness that runs cloud sessions from a GitHub repository.
>
> **2. On your own computer.** Harold is a folder on your computer, which you open in your harness there. It is still saved to your private GitHub repository at the end of every turn. Your computer needs git, Node and Python.

Keep the folder out of synced folders (cloud drives) if you can: they can evict files.

**What differs.** In the cloud, the operator's private copy is made on GitHub (from the template, below), and the operator then starts a cloud session in their harness from that new repository; steps 2-9 run in that session, not in this one, so tell them so, and tell them to say 'set up Harold' there; setup resumes at step 2. Stop here once the copy exists. On their own computer, the copy is cloned into a folder there, and steps 2-9 run in this session from that folder.

**Make the copy.** Harold must never push to the public starter, and `bin/harold close` refuses to: while `origin` still points at it, close commits locally and stops with "NOT PUSHED: origin is the public Harold starter".

Ask whether the operator has a GitHub account (or another git host); if not, help them create one. Then either:

- **From the template (simplest).** With the GitHub CLI signed in (`gh auth login`), create the copy: `gh repo create <name> --private --template dswinder-repo/harold-template --clone`. Or ask the operator to open the starter's GitHub page, choose **Use this template, Create a new repository**, set it to **Private** and give you its URL; then `git clone <URL> <folder>`.
- **From a clone you already have.** Ask the operator to create an empty **private** repository (no README, no licence) and give you its URL, then:
  ```bash
  git remote set-url origin <their private repository URL>
  git push -u origin HEAD
  ```

Check it with `git remote get-url origin`: it must be the operator's own repository. Work from that folder from now on. When setup starts in a cloud session that was begun from the operator's own copy, `origin` is already their private repository: step 1 is done, so carry on at step 2.

### 2. Git Identity

Run `git config user.name` and `git config user.email`. If either is empty, ask which name and email to use and set them for this repository (`git config user.name "<name>"`, `git config user.email "<email>"`). Never invent one.

### 3. Name and Time Zone

Ask for the operator's name (as Harold should address them) and their time zone (a name such as `America/Chicago` or `Europe/London`; work it out from their city if they do not know it). Write both into `office/settings` yourself: uncomment `HAROLD_TZ` and `HAROLD_OPERATOR` and fill them in. Without a zone, Harold uses the time zone of whatever machine runs it, which in the cloud is usually UTC.

Then make the operator's own person card, `people/<Their Name>.md`, in the format of `formats/person.md` (type `team`, no warmth), with their location and anything they say about how drafts should read. Other playbooks read it for the operator's own context and style rules.

Record the new card in today's daily note under `## Playbook run: contacts`, naming it, with the contacts playbook's completion checklist (`playbooks/contacts/SKILL.md`) ticked or marked skipped with the reason. For the operator's own card the duplicate check, the analyst handoff, the interaction, the commitments and the corrections do not apply: mark each of those items not applicable. Do the same for any person or company card setup makes directly rather than through the contacts playbook. Close checks that every new card was followed through, so the first close then passes clean.

### 4. Where Tasks and Contacts Live

Harold keeps tasks and contacts itself, as cards. Someone who already uses a task manager or a CRM should not end up with two lists, so ask once, in plain words:

- whether they already use a task manager (such as Asana or Todoist), or want Harold to manage their tasks;
- whether they already use a CRM (such as HubSpot), or want Harold to manage their contacts.

Write the answers into `office/settings` yourself: uncomment `HAROLD_TASKS` and `HAROLD_CONTACTS` and set each to `"harold"` or to the tool's name (for example `HAROLD_TASKS="Asana"`). Everyone else leaves both on `"harold"`.

- **A task manager** stays the only task list. Every task goes there, the questions Harold puts to the operator and the blockers included; agents create, update and read them through the connector their harness has for it, Harold makes no task cards, nothing is synced, and meeting notes and records link to the tool's tasks instead (`formats/task.md`, "Where tasks live").
- **A CRM** keeps contact details and deals. Harold's person and company cards still hold the context (how they met, what was said, what matters) and link to the CRM record.

**For each tool they name, check it is connected** in the harness they are using now: look for that tool's connector or integration among the tools you have. If it is there, say so in one line. If not, tell them how to add it in their harness (its connectors or integrations settings) and that Harold cannot read or update that tool until it is added; carry on with the rest of setup.

**Optional, once:** if they use a CRM and have exported their contacts (a CSV), offer to import it: file each row as a person card, and its company as a company card, through `playbooks/contacts/SKILL.md` (duplicate check first), with the CRM record's link on each. Never import without being asked, and never repeat it later.

### 5. Wire the Harnesses They Use

Ask which AI harnesses the operator works in. Harold supports nine: Claude Code, Codex, Antigravity, Grok Build, Qwen Code, Kimi Code, Amp, Hermes Agent and OpenClaw. Most are already wired by files in this repository (`office/harness-wiring.md` lists each harness, its wiring file and any one-time step, such as trusting the hooks or approving them once). Do the one-time step for each harness they named. Harnesses that read user-level config (Kimi Code, Hermes Agent) or need a plugin install (OpenClaw) have their snippets in `tools/harnesses/`. Each harness finds the playbooks in its own skills folder; run `node bin/harold-playbook-wiring.js sync` once so every folder is in step (on a machine that cannot make links, such as Windows without Developer Mode, sync writes stubs in the two link folders instead and says so; they work the same; tell the operator if it did). Where a harness cannot run a hook, `AGENTS.md`'s first instruction has the agent run `bin/harold boot` first and `bin/harold close` last. Harold lives in the operator's GitHub repository, so they can use it from any device their harness runs on.

### 6. Record the Update Baseline, then Check It

Run `bin/harold update` once. On a fresh copy it brings Harold's machinery up to the starter and records the starter version this copy now matches in `tools/upstream.json`; every later update compares against that record, so a playbook or role the operator deletes is never put back. Skip it when `tools/upstream.json` already has a `commit`.

Then run `bin/harold check`. It should end with `RESULT: PASS` and no warning about the time zone or `origin`. Fix anything it lists. Then run `bin/harold boot` and read its output.

### 7. The First Projects and People

Ask the operator which one to three projects they are working on now, and who the key people are. File each through `playbooks/project-intake/SKILL.md` and `playbooks/contacts/SKILL.md`, and delete the `Example Project` entry and folder once a real project exists. A project lives at `projects/<Project Name>/`, or at `projects/<Organization>/<Project Name>/` when it belongs to an organization the operator has filed. Skip anything they do not want to give yet; Harold learns the rest as they work.

### 8. Make It Theirs

The scaffolding now stands. Tell the operator, in a few plain lines, that everything they see is a starting point:

- the roles in `roles/`, the playbooks in `playbooks/` and the formats in `formats/` are examples to keep, change or delete, and new ones can be added when a kind of work recurs;
- the morning brief's configuration table, the contact types and the check lists inside the playbooks are placeholders for their own choices, which they can give as they go;
- they only have to say what they want changed; the Chief of Staff makes the change and writes it down, and never changes the roles, playbooks or formats on its own.

Optional extras they can ask for later: a scheduled morning brief (`playbooks/morning-brief/SKILL.md`, `.github/workflows-optional/`), and updates to the supporting tooling (`bin/harold update --dry-run`).

### 9. Start the Chief of Staff

Run `bin/harold close` once: it commits and pushes the setup to the operator's private repository. Tell them in one line what was set up and where Harold lives. Then tell them to start a new session named "Harold : Chief of Staff" and to choose its model. Say exactly this about the choice: "We suggest the model you normally use for complex, judgment-heavy work. The Chief of Staff and its managers, which run on the same model, plan the work, choose a model for each worker, check the workers' results and keep the whole picture in view. The managers choose a model for each worker: never more model than the work needs, never less than it deserves."

## Rules That Apply Throughout

- **If data is missing:** never guess a detail the operator has not given; leave the setting commented out and say what is still open.
- Setup never changes the roles, playbooks, formats or `AGENTS.md`; only the settings and the operator's own records.

## What Done Looks Like

`origin` is the operator's own private repository and a push to it worked; their name, time zone and tool choices are in `office/settings`; their harnesses are wired; `bin/harold check` passes; their first projects and people are filed; they know the scaffolding is theirs to change; and they have been told to start the "Harold : Chief of Staff" session and how to choose its model.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: setup', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] `origin` is the operator's own private repository, and a push to it worked (step 1)
- [ ] Git name and email set (step 2)
- [ ] `HAROLD_TZ` and the operator's name written to `office/settings`, and the operator's person card made and recorded under `## Playbook run: contacts` (step 3)
- [ ] `HAROLD_TASKS` and `HAROLD_CONTACTS` set, and any named tool's connector checked (step 4)
- [ ] The operator's harnesses wired with their one-time steps done, and the playbook folders synced (step 5)
- [ ] `bin/harold update` run once, so `tools/upstream.json` records the baseline (step 6)
- [ ] `bin/harold check` ends in `RESULT: PASS` with no warning about the time zone or `origin` (step 6)
- [ ] First projects and people filed, example removed (step 7)
- [ ] The operator told the scaffolding is theirs to change (step 8)
- [ ] First close pushed; the operator told to start "Harold : Chief of Staff" and how to choose its model (step 9)
