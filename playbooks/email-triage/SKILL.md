---
name: email-triage
description: "Turn significant email into durable knowledge (decisions, commitments, relationship context) without copying the inbox into memory, by handing each retained thread to the contacts playbook and the analyst. Use on a pass over recent mail by an agent with mail access, when the morning brief hands over overnight mail, and when the operator says 'file my email' or 'anything important in my inbox'."
---
# Playbook: Email Triage

Never the whole inbox: this playbook exists because full ingestion would swamp the knowledge base. Most mail is skipped; that is the design.

## Steps

1. **Gather.** List the threads since the last pass (default: since yesterday's pass) and state the window used. Skip threads already filed (today's and yesterday's daily notes).
2. **Triage by what changes, not who sent it.** Being from an external contact is not enough on its own.
   - **Retain an exchange that holds:** an actual decision (their or someone's); a commitment (something they owe, or is owed); a material change to an active opportunity, project or relationship (scope, terms, timing, status); relationship context likely to matter in a future conversation (a preference, a constraint, a personal fact); or a first substantive exchange with a new contact of business significance.
   - **Skip:** newsletters and digests (they keep their own digest treatment), banking and money alerts (standing preference), receipts, automated notifications, marketing, and pure scheduling logistics (a calendar confirmation needs no note unless it changes something important).
   - **Family and school mail** skips when routine or pure logistics, and qualifies only for an actual decision, commitment or material change (a new pickup arrangement, a school decision). File the durable fact only: the proactive watch owns the timely reminder.
   - **Internal-team threads** are triaged like any other.
3. **Write a short account of each retained thread:** what changed, who owes what, and the source reference (subject, date, participants). Never copy an email body into the knowledge base: the account is the record and the mailbox stays the source.
4. **Hand each retained thread to `playbooks/contacts/SKILL.md`**, with its account, for every person in it: it finds or creates the cards, files the interaction (on evidence only: never warmth from tone or recency) and turns each commitment into a task. A request someone made is not a commitment.
5. **Hand each retained thread to `playbooks/analyst/SKILL.md`, every time**, with its account: it decides whether a decision, project change or market signal in it changes any record, and files it.
6. **Record** one consolidated entry in today's `daily/` note listing what was filed from email (not one per thread), with the window covered and, when it ran as a scheduled task, that it ran or why it was skipped.
7. **Report** to the operator in one short summary: threads reviewed, threads filed, anything ambiguous left for them.

## Rules That Apply Throughout

- **If data is missing:** if the mail source is unreachable, stop and say so; never reconstruct an exchange from memory.
- Update the existing card; never a new note per reply.

## What Done Looks Like

Every consequential thread in the window is on the right cards and tasks, its intel has been through the analyst, nothing was copied from the inbox, and the operator has one line on what was filed.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: email-triage', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Window stated; threads since the last pass reviewed; already-filed threads skipped (step 1)
- [ ] Triage applied; skips outnumber filings (step 2)
- [ ] An account written for each retained thread; no email bodies copied (step 3)
- [ ] Each retained thread handed to contacts (step 4) and to the analyst (step 5)
- [ ] Consolidated daily-note entry written (step 6)
- [ ] Summary reported to the operator (step 7)
