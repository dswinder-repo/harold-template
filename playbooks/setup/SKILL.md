---
name: setup
description: "Fill a new Harold with the operator's own working life through one friendly conversation: who they are and how they like to work, what their other AI tools already know about them, their projects and where each one's work lives, and where their tasks live. Then prove it works in a brand-new chat. Use when the operator says 'set up Harold' or 'help me get started with Harold', and when Harold's start-up (harold_start_here) reports that Harold is empty (no About Me page, no projects) and offers setup."
---
# Playbook: Setup

Harold is already deployed: the operator has a private copy of it in their GitHub account and their own connector, added to the AI tool they are talking to now. Setup fills that empty Harold with their working life, so every AI tool they connect from here on arrives already knowing it. You work only through the connector's tools (`file_read`, `file_write`, `file_list`, `task_create`, `harold_search`, `harold_where`, `harold_check` and the rest); there is no shell, no git and nothing to install. The conversation is the same in every AI tool.

## Steps

### How to Run This Playbook

- **You do the work; the operator answers questions.** Ask for each detail in conversation, then write it into Harold yourself. Never ask the operator to open, edit or copy a file, and never guess a detail they have not given you.
- **One question at a time.** Ask it in plain words, wait for the answer, confirm in one line what you filed, and ask the next. Never show a list of questions or a form.
- **Setup is offered, never forced.** Start-up on an empty Harold offers setup before anything else. If the operator says "not now", say it will be offered again next conversation and carry on with what they came for; nothing is filed. Offering again until setup is done is start-up's job, so never press.
- **Resume where it stopped.** Before asking anything, find out what already exists: `file_read` `office/about-me.md`, `office/projects.md` and `office/settings`, and `task_list`. Skip a step whose result is already there and tell the operator in one line ("Your About Me page is already in; next, your projects."). Setup is finished only when the check in step 6 has passed.
- **Never file what they have not confirmed.** Read back what you will write (the About Me page, each project's one-paragraph description) and write it on their yes. Anything pasted in from another AI tool is filed only line by line as they confirm it.
- **Credentials never go in Harold.** If the operator pastes a key, password or token, do not file it; say why and carry on. The connector refuses to save anything that looks like one.
- **Finished writing.** What they say is raw notes. Write it into the records as clear prose that keeps their meaning, in the operator's own English (American unless they say otherwise; record it in About Me), with section titles in Title Case; the filing rules in `formats/` apply and a badly filed write is refused with a numbered fix list: fix it and write again.
- **If a write fails:** `conflict` means re-read the file, re-apply the change and try once more; any other code, read its reason, fix what it names and retry. If it still fails, tell the operator in one plain line what is not saved yet.

### 1. Who They Are

Say in a sentence what setup is: "I'll ask you a handful of questions, one at a time, and write the answers into Harold. It takes about ten minutes, and you can stop whenever you like."

Ask, one at a time:

1. What they want Harold to call them, and where they live (a city is enough; work out their time zone from it, as a name such as `America/Chicago` or `Europe/London`, and confirm it in one line).
2. What they do: their work or business, and anything about their life they want every session to know (family, interests, tools they use). Only what they choose to say.
3. How they like to work with an assistant: how direct or detailed, what annoys them, what to do without asking and what to check first, how they like to be told things, spelling and tone, anything an assistant has got wrong before.

### 2. What Their Other AI Tools Already Know

Most people have already told one AI tool a great deal about themselves. Say so, and offer to start from it: "If you use other AI tools, they may already know a lot about you. Open any one you use, in a chat, ask it: *Write out everything you know about me and how I like to work, word for word.* Then paste the answer here. Do it for as many apps as you like."

- They may say "skip" or "I don't use one": move on.
- For each paste, read it and sort what is in it into who they are (facts) and how they like to work (preferences). Read back what you would keep, in a short plain list, and ask them to confirm, cut or correct it. File only what they confirm; leave out anything that looks stale, sensitive or that they say is wrong, and anything that is a credential.
- Where a pasted answer and what they told you in step 1 disagree, ask which is right.

### 3. Write the About Me Page

Write `office/about-me.md` (create it, or replace it with the `sha` from `file_read` if it exists). It is the one page start-up hands to every session in every AI tool, so keep it short, in the operator's voice, in this shape:

```
# About Me

_Who <the operator> is and how to work with them. harold_start_here, the step every session in every AI tool runs first, hands this page over in full. This is the only copy: change it here, and nothing else in any AI tool's settings needs to say it. Details live on the records linked below._

## Who I Am

- **<Name>**, <where they live and time zone>; <what they do, in a line>.
- **Family and people:** <only what they chose to say, each linked to its card when one exists>.
- **Tools and tastes:** <only what they chose to say>.

## How to Work With Me

- <One plain bullet per preference or rule they confirmed, in the first person.>
```

Read the page back to them and write it on their yes. Then make their own person card, `people/<Their Name>.md`, in the format of `formats/person.md` (type `team`, no warmth, no company), holding their location and anything they said about how drafts should read, and link it from the About Me page. Other playbooks read it for the operator's own context and style.

Write the name and time zone into `office/settings`: `file_read` it, uncomment `HAROLD_OPERATOR` and `HAROLD_TZ`, fill them in, and write the whole file back with its `sha`; change nothing else in it. Without a zone, Harold uses the zone of the machine that serves it, which is usually UTC.

### 4. Their Projects

Ask: "What are you working on right now? List your projects, one per line, as you'd say them out loud." Take the list as given; do not ask them to rank or describe them yet. Confirm the list back in one line ("Four projects: ...").

Then, one project at a time, ask where that project's work lives today, in their own words: a Drive or cloud folder, an email label or search, a code repository, a notes app, a chat channel, nothing yet. Ask one short follow-up only when the answer is too vague to find the work later (a folder name, a repository name, a label). Ask for a one-line purpose only if the name alone does not make it clear.

File each project through `playbooks/project-intake/SKILL.md`, which the connector lists with the other playbooks. In this setup:

- **Folder and page.** Create the folder whole as `projects/<Project Name>/` (or `projects/<Organization>/<Project Name>/` when it belongs to an organization they named), holding its page `<Project Name>.md` in the format of `formats/project.md`, plus `documents/`, `assets/` and `archive/`, each with an empty `.gitkeep` so the part exists. If the connector refuses an empty file, give that part a one-line placeholder note instead.
- **The sources.** Put where the work lives in the page's Details, under a "Where the Work Lives" topic, one line per source, in the operator's words with the link, name or label they gave. Setup records where things are; it does not read or copy them (a project manager reads them when it starts work).
- **Map entry.** Add a `## <Project Name>` entry to `office/projects.md` with the fields its header defines (`folder`, `type`, `aliases` as the operator said the name, `keywords`, `card`). Replace the placeholder `Example Project` entry and its folder with the first real project, and remove them with `file_remove` once the real ones are in. Check each with `harold_where "<name>"`: it must resolve.
- **Manager.** Leave `manager:` blank. Starting a manager for each active project is the Chief of Staff's job after setup, with the operator's yes.

### 5. Where Their Tasks Live, and the Open Ones

Ask once, in plain words: "Do you want Harold to keep your to-do list, or do you already keep it in a task manager you like?"

- **Harold's own list (the default).** Write `HAROLD_TASKS="harold"` in `office/settings`. Ask what is open right now, one thing at a time or all at once as they prefer, and create each with `task_create`, under its most specific project (or `global`), with a due date only when they gave one. Never invent a date or a priority.
- **A task manager they already use.** Name it in `HAROLD_TASKS` in `office/settings` (for example `HAROLD_TASKS="Todoist"`). Then it stays their only list: every task goes there through that tool's connector, Harold makes no task cards, and notes link to its tasks (`formats/task.md`, "Where tasks live"). Look among your tools for that tool's connector. If it is there, say so in one line and file their open tasks there. If it is not, say it is not added to this tool yet, that Harold cannot read or update it until it is, and that the connector is added in the tool's connectors or integrations settings; carry on, and leave `HAROLD_TASKS` on `"harold"` until it is connected so nothing is lost.

Tasks are only things the operator must do. Work an assistant or manager takes on goes on the project's page.

If they keep contacts in a CRM, set `HAROLD_CONTACTS` the same way. Ask about people only when they volunteer them; Harold learns the rest as they work, through `playbooks/contacts/SKILL.md`.

### 6. The Check: A Brand-New Chat

Say: "One last step, and it matters: let's make sure a brand-new chat knows you. Open a new chat in this same AI tool, with nothing else in it, and ask it something only Harold knows, such as *What are my projects?* or *How do I like to work?* Tell me what it said."

- **If it answers from Harold** (their projects, their preferences), setup is proven for this tool. Say so and go to step 7.
- **If it does not,** that tool is not calling Harold's start-up by itself. Give them the one line to keep, ready to paste:

  > At the start of every conversation, before anything else, call harold_start_here on the Harold connector.

  Tell them where it goes, in plain words: in the tool's instructions box (its custom instructions, system prompt or "personal preferences" setting) when it has one; where it has no box, saved to the tool's memory by telling it "remember this: ..." in a chat. Then they test again in another brand-new chat. Where the line sits in an instructions box, recommend turning off the tool's own automatic memory, so there is one memory (Harold) and nothing loads twice; they decide, and you never change an AI tool's settings yourself.
- **Each further AI tool** they connect later is checked the same way when first connected; moving to another AI tool means adding the connector there and running this one check.

Do not tell them to upload a skill or a playbook anywhere: playbooks reach every AI tool through the connector, and a new or changed playbook reaches every AI tool with no step.

### 7. This Chat Is the Chief of Staff

Tell them, in a few plain lines:

- The chat where they typed "Set up Harold" is now their Chief of Staff, their one point of contact, in whatever AI tool they want to use that way. `file_read` `roles/chief-of-staff.md` and follow it from here on; any other conversation in any AI tool can still reach Harold, and the Chief of Staff picks up from what is filed.
- Everything they see in Harold is a starting point: the roles, playbooks and formats are examples to keep, change or delete, and only the Chief of Staff changes them, and only when they say so.
- What happens next, with their yes: the Chief of Staff starts a manager for each active project, and the morning brief and other playbooks start working from what setup filed.

Then run `harold_check` and fix what it lists.

## Rules That Apply Throughout

- **If data is missing:** never guess a detail the operator has not given; leave that field blank or its setting commented out and say in one line what is still open. A thin page that is true beats a full one that is invented.
- **Setup changes only the operator's own records and settings:** `office/about-me.md`, `office/settings`, `office/projects.md`, their person card, project folders and pages, tasks and today's daily note. It never changes `AGENTS.md`, roles, playbooks or formats.
- **Never skip the check in step 6.** Setup that has not been proven in a brand-new chat is not done.
- **Talk like a chief of staff.** Short, plain, friendly; no file paths, tool names, error codes or machinery in what you say to the operator. Say what you filed and what is next.

## What Done Looks Like

Harold holds the operator's About Me page, their person card, a project folder and page and map entry for each project they named with where its work lives, their open tasks (in Harold's list or their task manager), and their name and time zone in the settings. A brand-new chat in their AI tool answered from Harold, or they have the one start-first line saved in that tool. They know this chat is their Chief of Staff, and a daily note records the setup.

## Completion Checklist

When you finish, write this checklist into today's daily note (`daily/<date> Harold - Chief of Staff.md`, in the format of `formats/daily.md`) under '## Playbook run: setup', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] What already existed was checked first, and finished steps were skipped (how to run)
- [ ] Name, location, work and how they like to work were asked one question at a time (step 1)
- [ ] The offer to paste from other AI tools was made, and only confirmed lines were filed (step 2)
- [ ] `office/about-me.md` written on their yes, their person card made, and `HAROLD_OPERATOR` and `HAROLD_TZ` set in `office/settings` (step 3)
- [ ] Each project has its whole folder, page with "Where the Work Lives", and a map entry that `harold_where` resolves; the example project is gone (step 4)
- [ ] Where tasks live asked and set in `office/settings`; their open tasks created in that place (step 5)
- [ ] The brand-new-chat check was run; the start-first line was given and placed if the chat did not answer from Harold (step 6)
- [ ] The operator was told this chat is their Chief of Staff and that everything is theirs to change (step 7)
- [ ] `harold_check` run and what it listed fixed (step 7)
