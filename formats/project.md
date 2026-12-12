---
tags: [project]
status:               # blank or archived; autonomous is set only in office/projects.md, never here. Pulse reads archived here (as in the project map) and never judges those projects; active or quiet is worked out from the manager and recent activity, never set by hand; a project on hold says so in Current Status
type:                 # organisation | venture | workstream | personal | tool
parent:               # name of the parent project or organization, if any
folder: {{path/relative/to/repository}}
owner: the operator
manager:              # session id of the project's manager, e.g. session_...; blank when none
aliases: []
started: {{YYYY-MM}}
last_updated: {{date}}
next_step:            # one line, the same as Current Status → Next step
---

# {{name}}

{{One paragraph: what it is, who is on the other side, why it exists.}}

**Project home:** `{{folder}}/` · **Repo:** {{owner/repo or none}} · **Map entry:** `office/projects.md` → `## {{name}}`

## Goal

{{One line.}}

## Current Status

_Updated {{YYYY-MM-DD HH:MM}} UTC by {{who}}_

- **Where it stands:** {{one or two sentences}}
- **Just finished:** {{latest finished work}}
- **Running:** {{work in progress, or "nothing"}}
- **Waiting on the operator:** {{each item with its open task number and the date asked or due, e.g. "the vendor choice (H-123, asked 9 Dec)"; or "nothing"}}
- **Next step:** {{one line}}
- **Detail:** {{path to the file with the detail}}
- **Paused work:** {{what was left mid-way when the last manager stopped, and where to pick it up; or "none"}}

## Details

### {{Topic}}

{{How this part of the project works now, in plain sentences, with the date and source of anything the operator asked for or set written into the sentence.}}

## People and Links

- {{[[Person]] — role on this project}}

## History

- **{{DD Mon}}** — {{one sentence: what was achieved that day, and what the operator asked for or set}}

<!-- FORMAT: project page. Copy only the skeleton above, never this block.

The page tells the project's story: what it is, where it stands, how it works now and what has happened. The operator's
direction is part of that story, recorded where it belongs, never as a separate list of decisions and never ranked
above other information. The operator may think out loud: only a clear yes or a clear instruction
changes the page; a question, idea or passing remark does not.

Sections, in this order, and nothing else:
- Title paragraph (max 80 words): what it is, for whom, why. Rewritten when the project's nature changes.
- Links line(s): project home, repo, map entry. Replaced when a link changes.
- Goal: one line. Replaced.
- Frontmatter `manager:` names the project's manager session, set when it is launched and cleared when it is archived. The live session list is the source of truth for who is running; there is no roster.
- Current Status: exactly the seven bullets, about 700 characters in all (the check warns over 900 characters, and blocks when
  there are more or fewer than seven bullets). "Paused work" says what the last manager left
  mid-way and where to pick it up, so a new manager starts from it. REPLACED WHOLE by every heartbeat, with a fresh
  "_Updated" stamp; never a second status block, never dated sub-sections, never a bullet of dated progress ("Merged
  9 Dec ...", "Decided ...": that goes to the day's History line). Close-out sends back a session whose change appends. "Waiting on the operator" carries every open question for them, each
  naming its open task card by number (H-123; close-out checks the task exists and is open); when they
  answer, the answer goes where it belongs (Details, or the day's History line) and the item leaves this list.
- Details: how the project works now (scope, design, terms, money, roles, rules), under 3-8 ### topic headings,
  in plain sentences. Each fact once, rewritten in place when it changes (the old version goes to the archive
  file in the project folder's archive/, the change to the day's History line); never "(replaced ...)" or dated update paragraphs. Up to about
  60 lines and 6,000 characters; past that, the detail lives in a file in the project's documents/ folder and Details
  summarizes and links it.
- People and Links: one line per person or company, with their role here. Merged; duplicates removed.
- History: one line per working day for the last 30 days, newest first, max one sentence each. Each heartbeat
  rewrites TODAY's line (merging the day's finished work into one sentence), never adds a second line for the day.
  Lines older than 30 days are condensed to one line per week; older than 6 months, one per month. The full
  heartbeats live word for word in the project folder's archive/<Project> YYYY-MM.md (written with each heartbeat), linked
  under the History heading.

The project's folder holds exactly four parts, all made when the project is filed: this page, documents/ (plans, memos
and documents, whether in progress or finished), assets/ (files made elsewhere) and archive/ (the page's trimmed history
and anything retired). Text cut from the page goes word for word to archive/<Project> YYYY-MM.md in that folder.

Not on the page: test numbers, commit hashes, session IDs (other than `manager:`), branch names, long specs (they go in files in the project's folder;
"Detail" and Details point there; code details stay with the code). Whole page: under 12,000 characters and about
120 lines.

Budgets: characters are what count, since a page packed into long lines passes a line count.
bin/harold-format-check measures each page against them (the numbers are set under "size_budgets" → "project_page"
in tools/jobs/housekeeping.json; change them there to suit you). Close-out checks a page the session changed. It sends
the session back to fix it, after the work is saved and pushed, when Current Status is not exactly the seven bullets or
was appended to, when a section is 50% over its budget (Current Status over 1,400 characters, Details over 9,000, the
page over 18,000), or when lines were cut from the page (outside Current Status) without first being copied word for
word to the project folder's archive/<Project> YYYY-MM.md, or into the document in its documents/ folder the text now
belongs to: archive before cutting. Near
the budget (900, 6,000 and 12,000) it only warns. Which findings block is set under "close_checks" in the same file.
The clean-up audit runs `bin/harold check --project-pages` over every active page and has any page over budget
rewritten to this format.

Example:

## Current Status

_Updated 2026-11-24 23:32 UTC by the Acme Launch PM_

- **Where it stands:** The pricing page is built and merged; it is being click-tested before the operator's full review.
- **Just finished:** Test round 5 reviewed: no blockers, six faults (the annual discount shows 15% where the operator set 20%).
- **Running:** Fixes for the six faults, then the full test round.
- **Waiting on the operator:** go-ahead for the full review (H-88, asked 24 Nov).
- **Next step:** merge the fixes and ask for the review.
- **Detail:** documents/Work Log.md in the project's folder
- **Paused work:** none

## Details

### Pricing
Plans are billed monthly or annually. The annual plan takes 20% off the monthly price (the operator set this on
24 Nov); trials last 14 days, and enterprise quotes are handled by hand, never on the page.

## History

Full heartbeats: [[projects/Acme Launch/archive/Acme Launch 2026-11]]

- **24 Nov** — Pricing page built and merged; discount fixed. The operator set a 20% annual discount and a 14-day trial.
- **Week of 9 Nov** — Sign-up flow phases A, B and C released.
-->
