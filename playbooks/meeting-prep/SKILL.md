---
name: meeting-prep
description: "Prepare for meetings and events before they arrive by writing the meeting's note with its prep, and make capture cheap on the day; the debrief then fills in the same note. Use when an event is less than 10 days out and its meeting note has no completed prep, a meeting is under 24 hours away with no prep, another playbook hands over an upcoming meeting, or the operator says 'prep me for [event]'."
---
# Playbook: Meeting Prep

A meeting is one record from prep to debrief: this playbook creates `meetings/YYYY-MM-DD <Title>.md` with its Prep section, and `playbooks/meeting-debrief/SKILL.md` fills in the same note afterwards.

## Steps

### Before

1. **Pull the event's context.** From the calendar (the only list of events): dates, location, format, attendees. From the event website or agenda when there is one; from the project (`harold_where` with the topic); and from the last edition's note if it is a repeat event (`harold_search` for the event name), including its Lessons for Next Time.
2. **Record the prep status.** Prep and the debrief afterwards are agent work, never tasks: no prep or debrief task is created. Prep status (Not Started, In Progress or Complete) is kept in the note's Prep section and on the project page's Current Status → Running bullet (not a new line). Set it to In Progress when you write the note (step 3), and say on the Running bullet that the debrief is due two days after the event ends.
3. **Write the meeting note** at `meetings/YYYY-MM-DD <Title>.md` (the meeting's date first, then its title as written) in the format of `formats/meeting.md`, with its Prep section: goals (business, content, relationships), agenda, people to find, logistics, content angles and, for a multi-day event, the daily rhythm. List what is not yet known under Gaps rather than waiting for it. Set `project:` and `projects:`, and link the note from the project page.
4. **Check the people.** For each person to find or meet, read their card (`harold_search` for the name) for warmth, history and any pipeline entry, and put it in the People to Find table. Hand anyone without a card to `playbooks/contacts/SKILL.md`.
5. **Hand what the prep found to `playbooks/analyst/SKILL.md`, every time**: the attendees' organizations, the agenda and any news or research gathered. The analyst decides what matters, writes the Talking Points into the note's Prep section and files any research.
6. **Check logistics and capture.** Travel, lodging, ground transport, confirmed meetings and materials go in the Logistics list; flag anything unconfirmed to the operator and never book or pay for anything. Note the capture setup: note-taking method, a way to capture contacts, recording or photo permissions.
7. **Verify and present.** Run `playbooks/pre-flight-checks/SKILL.md` over the note, then give the operator the prep in the conversation, not a file path.
8. **Mark it.** When the note and logistics are done, set prep status to Complete in the note and on the project page; otherwise leave it In Progress with the reason in the note's Gaps. An event under 10 days out whose note has no completed prep is found again from the calendar (the Chief of Staff's start-up and the morning brief check the calendar against the meeting notes), so unfinished prep is never lost. Note it in today's daily note ("Prep written for <event>; 3 meetings confirmed").

### On the Day

9. **Keep the note one search away** (`harold_search` for the event name).
10. **Capture quick notes** the operator sends ("met Sam Lee from Globex, wants a follow-up on pricing") in today's daily note (`file_read` it if it exists, then `file_write` it in `daily/`). Do not file them onto cards mid-event unless they ask; the debrief does that.
11. **Ask for the day's highlights** at the end of each event day, if the operator is in a session, and add them to the same daily note. Nothing runs this on a schedule.

### After

12. **Hand the meeting to `playbooks/meeting-debrief/SKILL.md`** when the operator says it is over, says "debrief [event]", or the calendar shows the event has ended and its note has no debrief (due two days after it ends). The debrief fills in this same note.

## Rules That Apply Throughout

- **If data is missing:** write the prep with what exists and list the gaps. An event with no dates cannot be scheduled against: ask the operator. An event with no project: resolve it with `harold_where`, or ask.
- **The calendar is the only list of events.** Read it through the calendar connector; never keep a copy in Harold, because a copy goes stale silently, and never hard-code events in a playbook. Everything else about a meeting lives in its note in `meetings/`, linked from its project page.
- **The meeting note is the record:** its Prep status says how far the prep has got, and a filled-in debrief says the meeting has been debriefed. No prep or debrief task is ever created.

## What Done Looks Like

The meeting has its note in `meetings/` with a complete Prep section that the operator has seen, its prep status is recorded in the note and on the project page with the debrief's due date, logistics gaps are flagged to them, and the analyst has had what the prep found.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: meeting-prep', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Context pulled from the calendar, the project and any last edition (step 1)
- [ ] Prep status set to In Progress in the note and on the project page, with the debrief's due date; no prep or debrief task created (step 2)
- [ ] Meeting note written in `meetings/` with its Prep section and linked from the project page (step 3)
- [ ] People checked against their cards; new people handed to contacts (step 4)
- [ ] Prep findings handed to the analyst (step 5)
- [ ] Logistics gaps flagged; nothing booked or paid; capture set up (step 6)
- [ ] Pre-flight run and the prep given to the operator (step 7)
- [ ] Prep status updated in the note and on the project page; daily note line written (step 8)
- [ ] Day-of notes captured in the daily note (steps 10-11)
- [ ] Debrief handed to the meeting-debrief playbook (step 12)
