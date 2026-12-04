# Playbook: Setup

**Purpose:** Walk a new operator through choosing where Harold lives, making their own private copy, setting their name and time zone, saying where their tasks and contacts live, wiring their harness and running a first clean session, in conversation.
**Trigger:** "set up Harold", "install Harold", "help me get started with Harold", a first run in a fresh copy of the starter, or `bin/harold check` or boot saying `origin` is still the public starter or `HAROLD_TZ` is not set. Also when the operator points their harness at the starter repository and asks for Harold.

Harold is plain Markdown files in a git repository plus a small command-line program (`bin/harold`, Node, and `bin/harold-index`, Python standard library only). There is no database, no server and no account to create beyond git hosting.

---

## How to Run This Playbook

- **You do the work; the operator answers questions.** Ask for each detail in conversation, then write it into the files yourself. Never ask the operator to open or edit a file, and never guess a detail they have not given you.
- **One step at a time, in order.** Say what the step is for in one sentence, ask what you need, do it, confirm it in one line, and move on.
- **Say this early, in plain words:** Harold saves the operator's work by committing it with git and pushing it to their own private repository at the end of every turn. That repository will hold their working life (people, meetings, decisions), so it must be private, and it must be theirs.
- **If the operator stops partway,** the next session picks up where this one left off: `bin/harold check` names what is still missing, and this playbook resumes at the first unfinished step.
- **You need a shell.** Setup needs to run commands, on the operator's computer or in a cloud session. On a computer, git, Node 18 or newer and Python 3.8 or newer must be installed (help the operator install whichever is missing); cloud sessions usually have them. If your tool can only chat, say so and ask the operator to paste the same instruction into a harness that can run commands.

---

## Step 1: Where Harold Lives, and a Private Copy

**First, ask where the operator wants to keep Harold.** Explain the two ways in plain words and let them choose. They can change their mind later: either way, everything is in their private repository.

> **1. In the cloud.** Harold lives only in your private GitHub repository. You start a session in your harness's cloud from that repository, it copies Harold at the start and saves back at the end of every turn. Nothing stays on your computer, and you can pick up from any device. You need a harness that runs cloud sessions from a GitHub repository.
>
> **2. On your own computer.** Harold is a folder on your computer, which you open in your harness there. It is still saved to your private GitHub repository at the end of every turn. Your computer needs git, Node and Python.

Keep the folder out of synced folders (cloud drives) if you can: they can evict files.

**Make the copy.** Harold must never push to the public starter, and `bin/harold close` refuses to: while `origin` still points at it, close commits locally and stops with "NOT PUSHED: origin is the public Harold starter".

Ask whether the operator has a GitHub account (or another git host); if not, help them create one. Then either:

- **From the template (simplest).** With the GitHub CLI signed in (`gh auth login`), create the copy: `gh repo create <name> --private --template dswinder-repo/harold-template --clone`. Or on the starter's GitHub page choose **Use this template, Create a new repository**, set it to **Private** and give you its URL, then `git clone <URL> <folder>`.
- **From a clone you already have.** Ask the operator to create an empty **private** repository (no README, no licence) and give you its URL, then:
  ```bash
  git remote set-url origin <their private repository URL>
  git push -u origin HEAD
  ```

Check it with `git remote get-url origin`: it must be the operator's own repository. Work from that folder from now on.

## Step 2: Git Identity

Run `git config user.name` and `git config user.email`. If either is empty, ask which name and email to use and set them for this repository (`git config user.name "<name>"`, `git config user.email "<email>"`). Never invent one.

## Step 3: Name and Time Zone

Ask for the operator's name (as Harold should address them) and their time zone (a name such as `America/Chicago` or `Europe/London`; work it out from their city if they do not know it). Write both into `office/settings` yourself: uncomment `HAROLD_TZ` and `HAROLD_OPERATOR` and fill them in. Without a zone, Harold uses the time zone of whatever machine runs it, which in the cloud is usually UTC.

## Step 4: Where Tasks and Contacts Live

Harold keeps tasks and contacts itself, as cards. Someone who already uses a task manager or a CRM should not end up with two lists, so ask once, in plain words:

- whether they already use a task manager (such as Asana, Linear or Todoist), or want Harold to manage their tasks;
- whether they already use a CRM (such as HubSpot), or want Harold to manage their contacts.

Write the answers into `office/settings` yourself: uncomment `HAROLD_TASKS` and `HAROLD_CONTACTS` and set each to `"harold"` or to the tool's name (for example `HAROLD_TASKS="Asana"`). Everyone else leaves both on `"harold"`.

- **A task manager** stays the only task list. Agents create, update and read tasks in it through the connector their harness has for it; Harold makes no task cards, nothing is synced, and meeting notes and records link to the tool's tasks instead.
- **A CRM** keeps contact details and deals. Harold's person and company cards still hold the context (how they met, what was said, what matters) and link to the CRM record.

**For each tool they name, check it is connected** in the harness they are using now: look for that tool's connector or integration among the tools you have. If it is there, say so in one line. If not, tell them how to add it in their harness (its connectors or integrations settings) and that Harold cannot read or update that tool until it is added; carry on with the rest of setup.

**Optional, once:** if they use a CRM and have exported their contacts (a CSV), offer to import it: file each row as a person card, and its company as a company card, through `playbooks/core/contacts.md` (duplicate check first), with the CRM record's link on each. Never import without being asked, and never repeat it later.

## Step 5: Wire the Harness They Use

Ask which AI harnesses the operator works in. The supported ones are Claude Code, Codex, Grok Build (formerly Cursor), Antigravity, GitHub Copilot (CLI), Amp, Qwen Code, Kimi Code, goose, Hermes Agent and OpenClaw. Most are already wired by files in this repository (`playbooks/core/harness-wiring.md` lists each harness, its wiring file and any one-time step, such as trusting the hooks or approving them once). Do the one-time step for each harness they named, and for any other harness rely on the first instruction in `AGENTS.md`, which has the agent run `bin/harold boot` first and `bin/harold close` last. Harnesses that read user-level config (Kimi Code, Hermes Agent) or need a plugin install (OpenClaw) have their snippets in `tools/harnesses/`. Harold lives in the operator's GitHub repository, so they can use it from any device their harness runs on.

## Step 6: Check It

Run `bin/harold check`. It should end with `RESULT: PASS` and no warning about the time zone or `origin`. Fix anything it lists. Then run `bin/harold boot` and read its output.

## Step 7: The First Projects and People

Ask the operator which one to three projects they are working on now, and who the key people are. File each through `playbooks/core/project-intake.md` and `playbooks/core/contacts.md`, and delete the `Example Project` entry and folder once a real project exists. A project with a parent organisation lives at `projects/<Organization>/<Project Name>/`; one without lives at `projects/<Project Name>/`. Skip anything they do not want to give yet; Harold learns the rest as they work.

## Step 8: Start the First Session

Run `bin/harold close` once: it commits and pushes the setup to the operator's private repository. Tell them in one line what was set up, where Harold lives and how to start a session from now on (open the folder in their harness, or start a cloud session on the repository). Optional extras they can ask for later: a scheduled morning brief (`playbooks/core/morning-brief.md`, `.github/workflows-optional/`), and updates to Harold's own machinery (`bin/harold update --dry-run`).

---

## Completion Checklist

- [ ] `origin` is the operator's own private repository, and a push to it worked
- [ ] Git name and email set
- [ ] `HAROLD_TZ` and the operator's name written to `office/settings`
- [ ] `HAROLD_TASKS` and `HAROLD_CONTACTS` set, and any named tool's connector checked
- [ ] The operator's harness wired, with its one-time step done
- [ ] `bin/harold check` ends in `RESULT: PASS` with no warning about the time zone or `origin`
- [ ] First projects and people filed, example removed
- [ ] First close pushed
