---
name: end-of-day
description: "Close the day the way the morning brief opens it: what got done, what slipped, the loose ends from today's meetings and mail, tomorrow's shape and proposed top few, and proposed overnight work that starts only on the operator's yes, all saved so tomorrow's brief starts from it. Use when the operator says 'wrap up', 'end of day', 'close out the day', 'that's it for today' or 'good night', and when a scheduled evening run fires (if they have one on). Once a day unless they ask again."
---
# Playbook: End-of-Day Wrap-Up

It takes the operator two minutes. It pauses once, at the end, so they can agree or change tomorrow's top few and choose which overnight work, if any, to start. Harold proposes; they decide. Nothing runs overnight without their yes, because overnight work spends their AI usage. Everything is written to them, and saved, in the language they use.

## Steps

1. **Load the day.** Call `harold_start_here` (today's date and time zone come from it), then `harold_status` with section `alerts`. Read today's daily notes (`file_list` on `daily/` for today's date) and today's calendar through the AI tool's calendar connector, if one is connected.
2. **Done today.** From today's daily notes and `task_list` with `all` (tasks completed today), list what got done, one line each, grouped by project: tasks closed, meetings held, and what each manager finished. Say nothing about a project that had no activity.
3. **Slipped.** Every task due today or overdue that is still open, one line each, with a proposed new date or "keep". Change nothing until the operator answers in step 9.
4. **Loose ends from today.** For each meeting that ended today, check that its meeting note has a debrief; where one is missing, hand it to `playbooks/meeting-debrief/SKILL.md`. Turn every promise the operator made or received today, in a debrief, a daily note or what they tell you now, into a task (`task_create`) or a follow-up on the person's card (`playbooks/contacts/SKILL.md`). List what you filed.
5. **Replies owed.** If a mail connector is available, read today's mail and list only what needs an answer from the operator before tomorrow morning, by the test in `playbooks/email-triage/SKILL.md` (step 2), one line each with the sender and why it matters. Hand retained mail to that playbook.
6. **Tomorrow's shape.** Tomorrow's calendar, with travel and clashes, and the tasks due tomorrow. Note any meeting in the next 10 days whose meeting note has no complete prep; it becomes a proposal in step 8.
7. **Propose tomorrow's top few.** What must be achieved tomorrow, however many that is (never padded), each with a one-line reason drawn from steps 3 to 6.
8. **Propose overnight work.** List each piece of work that could be done before morning (meeting prep from step 6, drafts, research), one line each: what it is, who would do it (the project's manager named on its page, or a worker where no manager owns it) and why it helps tomorrow. Start none of it. Propose none when nothing is worth doing overnight.
9. **Ask "Does this look right for tomorrow, and which overnight work should I start?"** (closed) and stop. Apply their answer: move or keep each slipped task (`task_update`), take the top few as they leave them, and start only the overnight work they pick (the agent harness's message command to the manager, or a worker), each on the model the manager chooses, with its reason, per `AGENTS.md` → "The right model for every job". If they pick none, nothing runs.
10. **Save the handover.** Write `office/briefs/<today> wrap-up.md` with `file_write`: done, slipped and what was decided, loose ends filed, replies owed, tomorrow's top few as they confirmed them, and the overnight work they started and what they declined. The next morning's brief reads it first (`playbooks/morning-brief/SKILL.md`, Step 2).

## Rules That Apply Throughout

- **If data is missing:** never silently drop a source (a calendar, mail, a daily note). Say which one was unavailable, once, and carry on with the rest.
- Write to the operator as a chief of staff texts the person they work for: short, plain, in order, with no file paths or machinery.
- The wrap-up reports and proposes; it never closes, moves or cancels a task without their answer in step 9, except tasks they say are done, and starts no overnight work they did not pick.
- **When it runs on a schedule and the operator has stepped away:** the wrap-up still gathers the day and saves the handover, but nothing waits on them overnight and nothing is started. The top few and the overnight proposals are saved marked "proposed, not confirmed", and the next morning's brief asks about them first.

## What Done Looks Like

The operator has seen what got done, what slipped and what is owed, has agreed or changed tomorrow's top few, and every loose end from the day sits in a task, a person's card or a meeting note. Only the overnight work they picked is running, each piece with a named manager or worker, and tomorrow's morning brief starts from the saved handover.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: end-of-day', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] The day loaded: alerts, today's daily notes and calendar (step 1)
- [ ] Done today listed by project (step 2)
- [ ] Slipped tasks listed, none changed before their answer (step 3)
- [ ] Every meeting that ended today has a debrief or was handed to meeting-debrief; promises filed as tasks or follow-ups (step 4)
- [ ] Replies owed listed, or mail named as unavailable (step 5)
- [ ] Tomorrow's calendar checked; prep gaps noted (step 6)
- [ ] Tomorrow's top few proposed (step 7)
- [ ] Overnight work proposed, none started (step 8)
- [ ] Their answer applied: slipped tasks, top few, and only the overnight work they picked started; or marked unconfirmed if they had stepped away (step 9)
- [ ] Handover saved to office/briefs/<today> wrap-up.md (step 10)
