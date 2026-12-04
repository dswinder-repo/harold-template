# Playbook: Email Triage — Selective Filing of Consequential Email

**Purpose:** Turn significant email into durable Harold knowledge - decisions, commitments, and relationship context - without copying the inbox into memory.
**Trigger:** A pass over recent mail by an agent with mail access (none runs it on a schedule today). Also on demand: "file my email", "anything important in my inbox". Never the whole inbox: this playbook exists because full ingestion would swamp the knowledge base without a triage tier.

---

## What counts as consequential

Defined by **what changes**, not who sent it. Being from an external contact is not enough on its own.

**Retain an exchange when it contains:**
1. An actual decision (their or someone's).
2. A commitment - something they owe someone, or someone owes them.
3. A material change to an active opportunity, project or relationship (scope, terms, timing, status).
4. Relationship context likely to affect a future conversation (a preference, a constraint, a personal fact worth knowing next time).
5. A first substantive exchange with a new contact who has business significance (that also triggers `playbooks/core/contacts.md`).

**Skip:** newsletters and digests (they keep their separate digest treatment), banking and money alerts (standing preference), receipts, automated notifications, marketing, and pure scheduling logistics. A calendar confirmation needs no note unless it changes something important.

**Family and school mail:** routine announcements and pure scheduling logistics skip. Family or school mail CAN qualify when it carries an actual decision, commitment or material change (a new pickup arrangement, a school decision, a family fact worth knowing next time). File the durable fact only - the proactive watch owns the timely reminder, and this playbook never duplicates it.

**Internal-team threads** are filed like any other: the conversation goes on the person's card, a real project decision a colleague emailed is filed as a decision or intel note, and its commitments get tasks.

## What gets written (and what does not)

For each retained exchange, write a **concise account of what changed, who owes what, and the source reference** (subject + date + participants). Then:

1. **Interaction:** set `last_contact` to the email's date and add one Timeline line on the person's card (`playbooks/core/contacts.md`). **Never infer or adjust warmth from email tone or recency alone** - warmth changes need explicit evidence.
2. **Card fields:** update only fields the email itself evidences (title, org, status), rewrite Where Things Stand and set `last_updated`. Update the EXISTING card; do not create a new note per reply.
3. **Commitments → task cards:** only actual commitments (their to-dos and what others owe them), each with its project (and a due date when it has one). Not every request someone makes. No tasks for scheduled meetings (the absolute rule).
4. **Durable intel:** anything with lasting value beyond the thread (a market signal, a decision, a preference) → append to the relevant vault note or a `research/` note, cross-linked to the person and project.
5. **Daily note:** one consolidated entry in today's `daily/` note listing what was filed from email, not one entry per thread.

Do NOT copy email bodies into the knowledge base. The account of what changed is the artifact; the mailbox remains the source.

## Steps

1. **Gather:** list the threads since the last pass (default: since yesterday's pass; state the window used). Skip already-filed threads (check today's and yesterday's daily notes).
2. **Triage:** apply the criteria above. Most mail is skipped; that is the design.
3. **People:** for each retained thread, check for the card first (`bin/harold search "<name>"`). New name with business significance → `playbooks/core/contacts.md`. Team type/label → filed per the team rule above.
4. **File:** the five writes above, per thread.
5. **Record:** the consolidated daily-note entry, saying the window covered and, when it ran as a scheduled task, that it ran or why it was skipped.
6. **Report:** one short summary to the operator: threads reviewed, threads filed, anything ambiguous left for them.

**Missing data:** if the mail source itself is unreachable, stop and say so - never reconstruct an exchange from memory.


## Completion checklist

- [ ] Window stated; threads since last pass reviewed
- [ ] Triage criteria applied; skips outnumber filings
- [ ] External contacts: interaction logged, card updated from evidence only (no inferred warmth)
- [ ] Team threads: decisions and commitments filed
- [ ] Commitments became tasks with due dates; requests did not
- [ ] Consolidated daily-note entry written
- [ ] Summary reported to the operator
