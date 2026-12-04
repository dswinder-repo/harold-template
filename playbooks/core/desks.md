# Playbook: Desks

**Purpose:** Let the operator work in batches. Each manager posts its questions to its desk and reads the operator's answers, notes and standing orders there, instead of asking in chat.
**Trigger:** A manager has a question for the operator; a manager starts work after a gap of an hour or more, or is about to ask the operator something new; the operator says "I left notes" or "check your desk"; a new manager starts.

## The Desks

A desk is a view of Harold's task cards, never a separate store: every question and answer is a card in `tasks/`, so an answer given anywhere is the same answer.

- **Chief of Staff view:** every open question from every manager, what finished since the operator's last visit, and all open tasks (`bin/harold task list`).
- **Project view:** each project's own questions and tasks (`bin/harold task list --project <project>`).

If you build a page or app that shows the desk, it reads the same cards; a manager never republishes a page to change what it says.

## Posting a Question

A question is one of the operator's tasks. Create it as a task card (`playbooks/record-formats/task.md`; `bin/harold task create`): project = the project, title = `[desk-question]` followed by the question in one plain sentence, due when there is one, urgency high only when it is urgent, and this body:

```
[desk-question]
Why now: what changes for them, in one or two plain sentences
Blocks: what waits on the answer
Recommendation: your recommendation and why
Options: First option || Second option (recommended) || Third option
Urgent: yes
Asked by: <Project> : PM
Asked: 2026-01-15T17:40Z
```

Leave out `Urgent` unless the question blocks work today or is due today. Only urgent questions may reach the operator outside their desk rounds, and then only as "one urgent question on your desk". Ask one thing per question, in the operator's own words. Keep working on everything that does not depend on the answer.

## Reading the Desk

Read your desk when you start work after a gap of an hour or more since your last message, and before you ask the operator anything new. Skip the read while the operator is talking to you directly, because answers then come in chat.

1. **Answers:** `bin/harold task list` for titles starting `[desk-question]`. An answered question has status done and an `Answer (<time>): <option>` line in its body, with an optional `Note:`. Act on it, and record it on the project page if it is a clear choice; a note that thinks aloud is not one.
2. **Notes** The operator leaves (a task titled `[desk-note]` in the project, with a kind in its body):
   - `decide`: their call. Act on it and record it on the project page.
   - `standing`: an order from now on. Follow it.
   - `thinking`: explore and report back, as a question or a line in your heartbeat. Change nothing and record no decision.
   Then mark the note read, with one plain line on what you did.
3. **Standing orders** override your defaults; re-read them at the same moments.

## Chief of Staff

Before writing to any desk or telling the operator that anything is open, read the desks' answers and notes first; never relay an ask already answered. At every check-in (`playbooks/core/chief-of-staff.md` -> The Check-In), read every desk: open questions and their age, unread notes. Flag any answer or note that contradicts what the project page records.

## Completion Checklist

- [ ] Every question for the operator is a `[desk-question]` task, none left in chat
- [ ] Every note read and marked with what was done
- [ ] Standing orders re-read at the same moments
