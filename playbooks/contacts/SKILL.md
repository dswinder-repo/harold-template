---
name: contacts
description: "File every new or changed contact, and every interaction with one (its card updates, facts learned and the tasks its commitments create), on the person and company cards after a duplicate check. Use when a new name with business significance appears ('met [name]', 'add [name] to my contacts'), on any interaction with a contact (meeting, call, email, message), when another playbook hands over people or commitments, and on any correction to a contact's details. Always on: the operator never has to say 'add this contact'."
---
# Playbook: Contacts

The person and company cards are the contact records. This playbook is the one home for how a card, a commitment or a correction is filed; other playbooks hand people here rather than restating it.

## Steps

1. **Decide whether it fires.** It fires on names met in meetings, calls, emails or intros; names attached to an organization, title or role; names tied to deals, partnerships or investments; names from business cards, LinkedIn or event lists. It does not fire on casual mentions ("my friend John"), historical references with no current relevance, or a person merely mentioned in an article or source document (no card and no pipeline stage unless the operator wants to track them).
2. **Find the card first.**
   1. `harold_search` for "<name>" (catches `people/`, `companies/`, meeting notes and spelling variants), then `harold_related` for "<Name>" for their company and every note linking to them.
   2. Any contact list the project keeps in its `documents/`, and open tasks naming the person (`task_list`, or the operator's task manager when they use one).
   - **Card exists:** this is an interaction (step 5) or a correction (step 7); never a second card or duplicate tasks. Confirm in a few words: "Updated [Name]'s card: [what changed]."
   - **New contact:** check the spelling (ask the operator or search the web when unsure) and the organization's name, add the correct spelling and any common misspellings to `research/Terminology.md` (the one list of spellings; create it if missing, in the format of `formats/intel.md`, `type: durable`, `project: global`, with a Correct and Common Errors table under Detail), then go on to step 3.
3. **Classify a new contact.**
   - **Type** (exactly one): **Investor** (VC, PE, angel, family office, fund: anyone deploying capital); **Partner** (an organization or person the operator works with under an ongoing arrangement: a collaborator, co-delivery or channel partner, a government or program partner); **Founder** (runs or is starting a company, whatever else they are); **Team** (an employee or contractor of one of the operator's organizations); **Other** (advisor, introducer, prospect, general business contact). Between Partner and Other, default to Other unless there is an explicit ongoing collaboration or formal program; if truly ambiguous, ask one closed question: "Is [Name] at [Org] an investor, partner, founder, or general contact?" These types and their cascades are an example set; the operator replaces them with their own.
   - **Labels:** any number of extra tags (`government`, `board`), never a copy of the type.
   - **Warmth:** Hot, Warm, Lukewarm or Cold, only for an outside contact with a relationship to keep warm; otherwise blank. Team and internal people never get one. Never infer or adjust warmth from email tone or recency; a change needs explicit evidence.
   - **Priority:** High only when the source the contact came from marks it High or the operator is actively working with them now; never guess; otherwise Medium.
   - **Status:** Active (live dialogue, a meeting booked, an outreach task open; team always), Pending (added but not contacted, awaiting a reply, paused) or Cold (sequence ended with no reply, dormant 60+ days). If unsure, Pending.
   - **Pipeline, only with a reason.** One pipeline: Identified · Reached Out · In Conversation · Advancing · Committed · Active · Dormant. Set `stage` only when a conversation establishes a purpose, write the purpose and its project (from `harold_where`; when it is not confident, ask one closed question and add the answer as an alias) in Where Things Stand, move it when that changes, and set Dormant when it ends. Never place anyone automatically.
4. **Write the new card and run its type's cascade.** `people/<Full Name>.md` and its company card, every time, in the formats of `formats/person.md` and `formats/company.md`: type, labels, company link, role, location, contact details, warmth, priority, status, stage only if something is in motion, and Where Things Stand saying how they were met, with `[[wiki-links]]` to the company and the introducer.
   - **Investor:** a task "Research + outreach: [Name] ([Firm])" under the project, naming the person (due in 3 business days for High priority, 7 for Medium); the contact handed to `playbooks/analyst/SKILL.md`.
   - **Partner:** a task "Outreach: [Name] ([Org])" (due in 5 business days); the contact handed to the analyst, which also notes them on the project page.
   - **Founder:** what the company does, in Where Things Stand; the contact handed to the analyst.
   - **Team:** a card like anyone else's, no warmth; an onboarding task when onboarding is needed; the assignment handed to the analyst for the project page.
   - **Other:** what is known; a follow-up task only if one is owed. When an Other later shows investor, partner or founder context, change the type and run that cascade.
   - A meeting mentioned with the contact → `playbooks/meeting-prep/SKILL.md`. The new contact goes on the next morning brief's pipeline view through its card.
5. **File every interaction**, for every contact touched, in the same turn (`log_contact` with contact "<Name>", action `log_interaction` and a payload with the `subject` adds the Timeline line and sets `last_contact` in one go; the rest below is still written with `file_read` and `file_write`):
   1. **Frontmatter:** `last_contact` to the interaction's date; `next_followup` to the next agreed date (blank when nothing is owed); `warmth` and `stage` only when they changed by the rules in step 3; `last_updated` to today. Fields only the source evidences (a new title, organization, status).
   2. **Where Things Stand:** rewritten whole: open threads, what each side owes, the next step. Evolve the card, never append to it.
   3. **Timeline:** one line, newest first: `- **YYYY-MM-DD** — <one sentence: what happened and what was agreed> ([[YYYY-MM-DD Meeting Title]])`, linking the meeting note where there is one. Never a transcript or an email body: the source stays the source.
   4. **Facts learned** go where they belong, updating any entry they contradict rather than duplicating it: preferences ("morning calls", "email, not chat") and relationships ("knows Sam Lee at Globex") on the person cards (both, for a relationship); constraints ("no pre-revenue", "budget frozen until Q3") on the person or company card; a correct spelling on the card, and its misspellings in `research/Terminology.md`. Figures and market facts go to the analyst.
   5. **Company card:** its Where Things Stand and Timeline, when the interaction moves the organization, not just the person.
6. **Turn every commitment into a task**, automatically, never on request: something the operator said they would do, and something someone owes them.
   1. Check what is open first (`task_list`) so nothing is made twice.
   2. One task per commitment, in the operator's task manager if they use one, otherwise a card in `tasks/` (`task_create` with the title, project and `due` as YYYY-MM-DD; `formats/task.md`, "Where tasks live"): the operator's own to-dos as a plain action ("Send the case studies to Jane Doe"); things owed to them as "Follow up: <who> owes <what>"; the due date when stated or clearly implied ("by Friday"); the project from `harold_where` on the topic, or `global`; the person with `contact`; the source note under `source:`, which `task_create` has no field for, so set it on the card with `file_read` and `file_write`.
   3. Not tasks: a meeting itself (it lives on the calendar); a request someone made that the operator did not take on; other people's action items to each other, to third parties or for their own employer (the operator is not their assistant).
   4. Say what was created, one line per task: ID, title, due date.
7. **Corrections and changed details.** When a detail is corrected or learned to have changed outside an interaction (a name, title, employer, warmth, any field), fix the card first, then everything that repeats it (a task, a note, a project page). This is not an interaction: no Timeline line and no `last_contact` change.

## Rules That Apply Throughout

- **If data is missing:** file what is known and leave unknown fields blank; never guess a type, warmth or priority.
- Contacts cover the operator's whole working life, not one employer's.
- **If the operator keeps contacts in their own CRM** (`HAROLD_CONTACTS` in `office/settings` names it), the CRM holds contact details and deals, and the person and company cards hold the context (how they met, what was said, what matters) and link to the CRM record; reach the CRM through the tool's connector for it.
- **Gone cold:** `harold_status` (section `cold`) lists people with a warmth whose `last_contact` is older than their warmth allows. A card with no warmth, or no `last_contact`, is never counted.

## What Done Looks Like

Every person and organization touched has a current card (no duplicates), with today's interaction, facts and next step on it; every commitment is a task naming the person; and the type's cascade has run.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: contacts', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Duplicate check run before writing; no second card or duplicate task (step 2)
- [ ] Spelling and misspellings checked for a new contact (step 2)
- [ ] Type, labels, warmth, priority and status set by the rules; stage only with a reason (step 3)
- [ ] Card and company card written; the type's cascade run, including the analyst handoff (step 4)
- [ ] Frontmatter, Where Things Stand and one Timeline line current for each interaction; facts filed; company card updated where the organization moved (step 5)
- [ ] Every commitment a task, open tasks checked first; non-commitments left out; created tasks listed (step 6)
- [ ] Corrections and changed details fixed everywhere, with no Timeline line (step 7)
