---
tags: [intel]
date: {{date}}
type:        # durable | timely   <- REQUIRED. durable = still true in a year; timely = expires
expires:     # timely only: YYYY-MM-DD after which it is reviewed
status:      # active | superseded
superseded_by:
source:      # research | meeting | news | analysis
relevance:   # high | medium | low
project:     # main project from office/projects.md, or global
projects: [] # every project it bears on
last_updated: {{date}}
---
# {{Title: the topic}}

## Summary

{{Three sentences at most: what we learned, and the one thing it means for the operator.}}

## Detail

{{The findings, organized under short headings or bullets.}}

## What It Means for Us

- **[[{{project}}]]:** {{how this changes strategy, positioning or operations}}

## Sources

- {{Source, date, link}}

## Related

- {{[[people]], [[companies]], [[projects]], earlier research notes}}

<!-- FORMAT: research note. "Intel" is the older name for a research note, kept in this file's name and the
`tags: [intel]` line because the tooling reads them; the note lives in research/. Copy only the skeleton above, never this block.

One note per topic, named after the topic as written: `research/<Topic>.md` (for example `research/Retention
Benchmarks.md`), dated by `date:`. New information on a topic already covered is merged into the existing note (rewrite Summary,
fold the new facts into Detail, add the source), never a new note per article or meeting. A dated comparison that
is truly a separate snapshot may be its own note, linked from the earlier one.

Sections and length: Summary max 3 sentences; Detail up to about 120 lines, under headings, with every number or
claim traceable to Sources; What It Means for Us one bullet per affected project; Sources; Related. Raw source
material (full reports, transcripts) stays in its project's `assets/` or at the source, linked, never pasted.

Updated in place: changed facts are rewritten with their new source; timely notes are reviewed at expires and
either refreshed or set to status: superseded with a link to what replaced them.

Example:

# Two agent runtimes compared

## Summary
Both runtimes keep per-agent memory and run on a schedule; neither shares one memory across agents. The useful
idea to borrow is a standing per-agent schedule.

## What It Means for Us
- **[[Acme Launch]]:** keep the shared records as the difference; consider timed check-ins per project manager.
-->
