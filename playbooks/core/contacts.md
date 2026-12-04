# Playbook: Contacts

**Purpose:** File every new or changed contact, and every interaction with one, on the person and company cards, with tasks and the downstream playbooks, after a duplicate check. There is no separate CRM database: the cards are the contact records, unless the operator already uses a CRM (see below).
**Trigger:** A new name with business significance appears ("met [name]", "add [name] to my contacts"); any interaction with a contact (a meeting, call, email or message); any correction to a contact's details.

This playbook runs on its own: The operator never has to say "add this contact". Contacts cover their whole working life, not one employer's. Every contact, team included, is filed together with its company card, every time.

## What Fires It

Names with business significance: names met in meetings, calls, emails or intros; names attached to an organization, title or role; names tied to deals, partnerships or investments; names from business cards, LinkedIn or event lists.

**Not fired by:** casual mentions ("my friend John"), historical references with no current relevance.

## Step 1: Find the Card First

**If contacts live in the operator's own CRM** (`HAROLD_CONTACTS` in `office/settings`), it keeps their details and deals: create and update the contact there through the harness's connector, and keep the person and company card for context, linking to the CRM record. Tasks follow `HAROLD_TASKS` the same way (`playbooks/record-formats/task.md`). Do the duplicate check below in the CRM as well as on the cards.

Before anything else, check whether the contact exists:
1. `bin/harold search "<name>"` (catches `people/`, `companies/`, meeting notes and spelling variants). This is the main check.
2. `bin/harold related "<Name>"` shows their card, their company and every note that links to them.
3. The project's tracker sheet where it keeps one (an investor or partner list).
4. Open tasks for the person (`bin/harold task list`).

**If the card exists,** this is an update (Step 3): never a second card or duplicate tasks. Confirm in a few words: "Updated [Name]'s card: [what changed]."
**If the contact is new,** classify it (Step 2), write the card and run the cascade for its type.

Before writing a new card, check the spelling (ask the operator or search the web when unsure), check the organization's name, and add the name's common misspellings to the card and to `research/terminology.md`.

## Step 2: Classify a New Contact

**Type** (exactly one):

| Type | Indicators |
|------|------------|
| **Investor** | VC firm, PE firm, angel, family office, fund, anyone whose role is deploying capital |
| **Partner** | Chamber of commerce, regional development or trade office, embassy commercial section, government partner, program collaborator, co-delivery relationship, channel. Ecosystem relationships live here, with an `ecosystem` label when the relationship is ecosystem rather than commercial |
| **Founder** | Runs or is starting a company, whatever else they also are |
| **Team** | A team member or other internal person: an employee, contractor or regional director of one of the operator's organizations |
| **Other** | Business contact, advisor, introducer, prospect: fits none of the above |

Labels are any number of extra tags (`ecosystem`, `government`, `board`), never a copy of the type. Between Partner and Other, default to Other unless there is an explicit ongoing collaboration or formal program. If truly ambiguous, ask one closed question: "Is [Name] at [Org] an investor, partner, founder, or general contact?"

**Warmth**. Warmth is Hot, Warm, Lukewarm or Cold, and anyone with a warmth is tracked for going cold (`bin/harold cold`). A contact with no warmth is not tracked. Team members and other internal people never get a warmth. Give an outside contact a warmth only when there is a relationship to keep warm; otherwise leave it blank. Never infer or adjust warmth from email tone.

**Priority:** High only when the source tracker marks it High, or when the operator is actively working with them right now (an ongoing project, deal or collaboration). Never guess; otherwise Medium.

**Status:** Active (live dialogue, a meeting booked, an outreach task open; team members are always active), Pending (added but not contacted, awaiting a reply, paused) or Cold (an outreach sequence ended with no reply, dormant 60+ days, or marked dormant). If unsure, Pending.

**Pipeline, only when there is a reason.** A card is not a pipeline entry. Put someone in the pipeline when the operator is actively moving something with them, and write why in the card's Where Things Stand ("capital for the Acme deal", "first client for the pilot"). There is one pipeline, generic to their interests: Identified · Reached Out · In Conversation · Advancing · Committed · Active · Dormant. Set `stage` in the frontmatter and name the project from `office/projects.md` in Where Things Stand (resolve it with `bin/harold where`; on "no clear match", ask one closed question and add their answer as an alias). Someone in play for two reasons has both purposes written there. Never place a contact in the pipeline automatically: set the stage when the conversation establishes it, move it when that changes, and set Dormant when it ends.

## Step 3: Write the Card

Edit the card files directly, in the formats of `playbooks/record-formats/person.md` and `company.md`. One card per person.

`bin/harold file crm '<json>'` can do the frontmatter and Timeline part. The JSON has `contact` (a card name), `action`, an optional `kind` (`person` or `company`) and a `payload` of keys per action; keys not listed here are silently ignored. `log_interaction`: `subject` (required), `type` (`call`, `email`, `meeting`, `note`, `linkedin`, `other`) and `occurred_at` (YYYY-MM-DD); it adds a Timeline line and sets `last_contact`. `upsert_contact`: `warmth`, `status`, `priority`, `email`, `phone`, `location`, `website`, `role`, `region`, `stage`, `investor_type`, `last_contact`, `next_followup`, `category` (or `type`), `org` (or `company`) and `labels`; it creates the card when missing, and `notes` is used only for a new card, so edit Where Things Stand by hand. `projects` and `summary` are not accepted: edit those on the card. `crm_task`: `title` (with `action` `create`, the default), or `action` `start`, `done`, `cancel`, `reopen` or `update` with `task_id`, plus `description`, `priority`, `due_date`, `project`.

**A new contact:** `people/<Full Name>.md` with type, labels, company link, role, location, email, phone, website, warmth (per Step 2), priority, status and stage only if something is in motion; Where Things Stand with how they were met and what was discussed, with `[[wiki-links]]` to their company card (create it where the company matters) and to the introducer. Then the cascade for the type:

- **Investor:** a task card under the project, "Research + outreach: [Name] ([Firm])", naming the person under `people:` (always created; due in 3 business days for High priority, 7 for Medium); the project's investor tracker updated in the same session where it keeps one; `playbooks/core/analyst.md` on whether the investor's portfolio, thesis or network opens angles; meeting prep (`playbooks/core/event-prep.md`) when a meeting is mentioned; a line in the next morning brief's pipeline health.
- **Partner:** a task card under the project, "Outreach: [Name] ([Org])" (always created; due in 5 business days); the project's partner tracker updated where it keeps one; the project page updated when the partner belongs to a specific project; `playbooks/core/analyst.md` for recent news on the place or organization; meeting prep when a meeting is mentioned.
- **Founder:** what the company does in Where Things Stand; a `stage` only if something is in motion (an investment, a partnership, a piece of work); `playbooks/core/analyst.md` on what the company changes about the operator's work.
- **Team:** internal team members are person cards like anyone else's, and their conversations are filed like anyone else's when Harold learns of them; no warmth. Update the project page when they are assigned to a project, and create an onboarding task when onboarding is needed.
- **Other:** whatever is known; a task card naming the person only if a follow-up is needed. If an Other later shows investor, partner or founder context, change the type and run that cascade.

**Every interaction**, for every contact touched, in the same turn:
1. **Frontmatter:** `last_contact` to the interaction's date; `next_followup` to the next agreed date (blank when nothing is owed); `warmth` and `stage` when they changed; `last_updated` to today.
2. **Where Things Stand:** rewritten whole (open threads, what each side owes, the next step).
3. **Timeline:** one line, newest first, linked to the meeting note where there is one.
4. **Company card:** its Where Things Stand and Timeline updated when the interaction moves the organization, not just the person.
5. **An owed follow-up** becomes a task card in `tasks/` naming the person under `people:`.

**Corrections:** when a detail is corrected (warmth, a name, a title, any field), fix the card first, then anything that repeats it (a task, a note, a project page). A correction is not an interaction: add no Timeline line.

## Gone Cold

`bin/harold cold` lists people with a warmth whose `last_contact` is older than their warmth allows, against today's date. Use it at session start and in the morning brief. A card with no warmth, or no `last_contact`, is never counted.

## Example Flows

- **"Had a good call with Sarah Chen from Northwind Capital today. She's interested in our expansion plans."** New name, VC firm: an investor. Write her card (warmth Warm, Where Things Stand: the call and her interest), a company card for Northwind Capital if missing, the investor tracker row, and a "Follow up: Sarah Chen (Northwind Capital)" task. Confirm in one line.
- **"Got a reply from David Kim at the Seattle trade office."** A partner with an `ecosystem` label. Update or write the card, update the partner tracker, and set a stage only if the operator is actually working something with him.
- **"Met Tom at the conference. He runs some kind of consulting firm that does industrial work."** Ambiguous: ask "Is Tom a potential partner, or a general contact to track?"

**If data is missing:** file what is known and leave unknown fields blank; never guess a type, warmth or priority.

## Completion Checklist

- [ ] Duplicate check run before writing; no second card or duplicate task
- [ ] Type, labels and warmth set per the rules (no warmth for internal people)
- [ ] `last_contact`, `next_followup`, warmth and stage current; `last_updated` today
- [ ] Where Things Stand rewritten; one Timeline line for an interaction (none for a correction)
- [ ] Company card updated where the organization moved
- [ ] The type's cascade run; an owed follow-up has a task card
