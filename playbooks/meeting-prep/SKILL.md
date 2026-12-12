---
name: meeting-prep
description: "Prepare for meetings and events before they arrive by writing the meeting's note with its prep, and make capture cheap on the day; the debrief then fills in the same note. Use when an event is less than 10 days out with its prep task open or missing, a meeting is under 24 hours away with no prep, another playbook hands over an upcoming meeting, or the operator says 'prep me for [event]'."
---
# Playbook: Meeting Prep

A meeting is one record from prep to debrief: this playbook creates `meetings/YYYY-MM-DD <Title>.md` with its Prep section, and `playbooks/meeting-debrief/SKILL.md` fills in the same note afterwards.

## Steps

### Before

1. **Pull the event's context.** From the calendar (the only list of events): dates, location, format, attendees. From the event website or agenda when there is one; from the project (`bin/harold where <topic>`); and from the last edition's note if it is a repeat event (`bin/harold search "<event name>"`), including its Lessons for Next Time.
2. **Create the tasks.** A prep task ("Prep for <event>", under its project, with its due date), marked started, and a debrief task due two days after the event ends, each in the operator's task manager if they use one, otherwise a task card (`bin/harold task create`; `formats/task.md`, "Where tasks live"). Prep status (Not Started, In Progress or Complete) is kept in one place, the note's Prep section; the prep task is simply open or done.
3. **Write the meeting note** at `meetings/YYYY-MM-DD <Title>.md` (the meeting's date first, then its title as written) in the format of `formats/meeting.md`, with its Prep section: goals (business, content, relationships), agenda, people to find, logistics, content angles and, for a multi-day event, the daily rhythm. List what is not yet known under Gaps rather than waiting for it. Set `project:` and `projects:`, and link the note from the project page.
4. **Check the people.** For each person to find or meet, read their card (`bin/harold search "<name>"`) for warmth, history and any pipeline entry, and put it in the People to Find table. Hand anyone without a card to `playbooks/contacts/SKILL.md`.
5. **Hand what the prep found to `playbooks/analyst/SKILL.md`, every time**: the attendees' organizations, the agenda and any news or research gathered. The analyst decides what matters, writes the Talking Points into the note's Prep section and files any research.
6. **Check logistics and capture.** Travel, lodging, ground transport, confirmed meetings and materials go in the Logistics list; flag anything unconfirmed to the operator and never book or pay for anything. Note the capture setup: note-taking method, a way to capture contacts, recording or photo permissions.
7. **Verify and present.** Run `playbooks/pre-flight-checks/SKILL.md` over the note, then give the operator the prep in the conversation, not a file path.
8. **Mark it.** When the note and logistics are done, set prep status to Complete and mark the prep task done; otherwise leave it In Progress with the reason in the prep task; the task stays open and shows as a task alert once its due date passes. Note it in today's daily note ("Prep written for <event>; 3 meetings confirmed").

### On the Day

9. **Keep the note one search away** (`bin/harold search "<event name>"`).
10. **Capture quick notes** the operator sends ("met Sam Lee from Globex, wants a follow-up on pricing") in today's daily note (`bin/harold file daily "<Session Name>" "<note>"`). Do not file them onto cards mid-event unless they ask; the debrief does that.
11. **Ask for the day's highlights** at the end of each event day, if the operator is in a session, and add them to the same daily note. Nothing runs this on a schedule.

### After

12. **Hand the meeting to `playbooks/meeting-debrief/SKILL.md`** when the operator says it is over, says "debrief [event]", or the debrief task comes due. The debrief fills in this same note.

## Rules That Apply Throughout

- **If data is missing:** write the prep with what exists and list the gaps. An event with no dates cannot be scheduled against: ask the operator. An event with no project: resolve it with `bin/harold where <topic>`, or ask.
- **The calendar is the only list of events.** Read it through the calendar connector; never keep a copy in the repository, because a copy goes stale silently, and never hard-code events in a playbook. Everything else about a meeting lives in its note in `meetings/`, linked from its project page.
- **The prep and debrief tasks are the record:** when the task is done, the step is done.

## What Done Looks Like

The meeting has its note in `meetings/` with a complete Prep section that the operator has seen, prep and debrief tasks exist with dates, logistics gaps are flagged to them, and the analyst has had what the prep found.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: meeting-prep', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Context pulled from the calendar, the project and any last edition (step 1)
- [ ] Prep and debrief tasks exist with dates and project; prep task started (step 2)
- [ ] Meeting note written in `meetings/` with its Prep section and linked from the project page (step 3)
- [ ] People checked against their cards; new people handed to contacts (step 4)
- [ ] Prep findings handed to the analyst (step 5)
- [ ] Logistics gaps flagged; nothing booked or paid; capture set up (step 6)
- [ ] Pre-flight run and the prep given to the operator (step 7)
- [ ] Prep status and prep task updated; daily note line written (step 8)
- [ ] Day-of notes captured in the daily note (steps 10-11)
- [ ] Debrief handed to the meeting-debrief playbook (step 12)
