---
name: meeting-debrief
description: "Capture a meeting's or event's outcomes in its one meeting note, then hand the people to the contacts playbook and the outcomes to the analyst so nothing is lost. Use when the operator says 'just finished [meeting]', 'debrief [name or event]', 'had a call with', 'meeting notes' or 'here's the transcript', pastes notes or a transcript, forwards an email from a meeting, mentions a completed meeting with a contact, or a meeting or event has ended with no debrief (the calendar lists what has ended, and the meeting note shows whether it has been debriefed)."
---
# Playbook: Meeting Debrief

The operator may give raw notes, a transcript from a meeting note-taker, a recording (transcribe it first), an unstructured dump or a forwarded email. Process whatever is given, then ask only for the gaps.

## Steps

1. **Find or open the meeting note.** One meeting is one record: if meeting prep wrote `meetings/YYYY-MM-DD <Title>.md`, fill in that note; a second debrief, transcript or follow-up email about the same meeting merges into it. Otherwise create it in the format of `formats/meeting.md` (named as written, date first; unique: on a collision add a clarifying word).
2. **Extract from the input.** Attendees, topics, decisions, action items and asks from both sides.
   - **Projects come from the conversation, never from who was on the call.** Read the whole conversation and list every project it actually discussed (`harold_where` for each topic, not each person). The main one is the note's `project:`; the rest are `projects:`.
   - **Reconcile every name and year** against the cards and human-written sources (emails, documents): AI transcription mangles product names, agency names and years.
   - **Keep the source safe:** the note carries the tool's full AI summary verbatim, and the transcript where the source exposes it (`formats/meeting.md`), so filing never depends on the tool keeping it.
3. **Ask only for the gaps.** Never re-ask what the input answers. The debrief questions: How did it go (good, meh or rough, plus a sentence or two)? What did you learn? What do they need from us? What do we need from them? What is the next step, and when? For an event, also: what stood out, what surprised you, who was interesting? Pull any day-of notes from that day's daily note.
4. **Write the meeting note** per `formats/meeting.md`: Summary, Action Items, Key Points and Related, with `[[wiki-links]]` to people, companies and projects. For an event, Key Points also carry **Content** (two or three pieces from the observations, each a topic, format and hook, plus quotes and data points with their source) and **Lessons for Next Time**, so the next edition's prep finds them.
5. **Hand the people to `playbooks/contacts/SKILL.md`**, every attendee and everyone met: it runs the duplicate check, creates cards for new people, files the interaction on each card (frontmatter, Where Things Stand, Timeline line linking this note, facts learned) and turns every commitment into a task.
6. **Write each task ID into the note's `## Action Items`**, one line per commitment: `- [ ] Send the case studies to Jane Doe, due 2026-10-10 (H-42)`. An item that is not a task says why: `(no task: their own action, not the operator's)` or `(no task: an idea, not a commitment)`. `harold_check` flags an item with neither.
7. **Hand the meeting to `playbooks/analyst/SKILL.md`, every time**, with the list of projects from step 2. The analyst decides what changes and applies it, including each discussed project's page (direction, decisions, progress, next step) and any research.
8. **Draft the follow-up, if one is owed.** Check first whether earlier outreach exists: a follow-up is built differently from a first contact. Use the templates in `playbooks/meeting-debrief/follow-up-emails.md`. Reference specific points from the conversation and the promised materials, end with a clear next step, use verified dates (never "last week"), follow the operator's style rules (on their person card) and use "we" only for who is actually attending. Run `playbooks/pre-flight-checks/SKILL.md` on it. **Draft only; the operator sends it.**
9. **Schedule the next touch.** A meeting agreed → the calendar invite. A dated reminder or deadline → a task with its due date (contacts step 6 creates it). After an event, thank-you notes are due within 48 hours and meeting requests within a week. The filled-in note is the record that the debrief is done; there is no debrief task.
10. **Log the session** in today's `daily/YYYY-MM-DD <Session Name>.md` (`file_read` it if it exists, then `file_write` it): who was met and what was filed where.

## Rules That Apply Throughout

- **If data is missing:** a meeting with no date or attendees cannot be filed: ask the operator. A source that cannot be read is named, never reconstructed from memory.
- Meetings are not tasks; attending one never gets a task (`formats/task.md`), and neither does preparing for or debriefing one.
- Harold does not read email on its own for this: it acts on what is pasted or forwarded.

## What Done Looks Like

The meeting has one note holding its prep and its outcome, with every action item carrying a task ID or a reason; every person's card shows the meeting; the analyst has run on it, so each project it discussed has a current page; and any follow-up is drafted for the operator to send.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: meeting-debrief', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] The meeting's one note found or created; no duplicate note (step 1)
- [ ] Projects listed from the conversation; names and years reconciled; the AI summary kept verbatim (step 2)
- [ ] Only the gaps asked about (step 3)
- [ ] Meeting note written per the format; event content and lessons captured (step 4)
- [ ] Every attendee handed to the contacts playbook (step 5)
- [ ] Every `## Action Items` line carries a task ID or a no-task reason (step 6)
- [ ] Analyst run on the meeting, with its projects (step 7)
- [ ] Follow-up drafted and pre-flight checked if owed; nothing sent (step 8)
- [ ] Next touch scheduled; the note shows the debrief done (step 9)
- [ ] Today's daily note updated (step 10)
