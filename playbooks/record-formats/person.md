---
tags: [person]
type:          # exactly one: investor | partner | founder | team | other. Older cards say `category:`; both are read
labels: []     # any number of extra tags, e.g. [government, board]. Never a copy of the type
company:       # [[Company]] link
role:
location:
email:
phone:
website:
crm:           # optional: the link to this person in the operator's own CRM, when contacts live there (HAROLD_CONTACTS)
region:         # e.g. East Coast, Pacific Northwest
investor_type:  # for investors: VC | PE | Family Office | Strategic | Other
priority:       # high | medium | low
warmth:        # Hot | Warm | Lukewarm | Cold, tracked for going cold; blank = not tracked. Team and other internal people: always blank
status:        # active | pending | cold | archived
last_contact:  # YYYY-MM-DD of the latest logged touchpoint
next_followup: # YYYY-MM-DD, or blank
stage:         # pipeline stage (Identified | Reached Out | In Conversation | Advancing | Committed | Active | Dormant), or blank
projects:      # [[links]], comma-separated: the projects they belong to
last_updated: {{date}}
---
# {{Full Name}}

**{{Role}}** at [[{{Company}}]] · {{Location}} · Met through {{how}}

## Who They Are

{{What they do, what they care about, how they work with the operator.}}

## Where Things Stand

{{The relationship now: open threads, what each side owes, the next step.}}

## Timeline

- **{{YYYY-MM-DD}}** — {{one sentence}} ([[meeting note]])

## Related

- {{[[Person or company or project]] — why}}

<!-- FORMAT: person card. Copy only the skeleton above, never this block.

Sections, in this order:
- Identity line: role, company, location, how the operator knows them. Replaced when any changes (corrections follow
  playbooks/core/contacts.md).
- Who They Are (max about 100 words): stable facts and preferences. Rewritten, not appended to.
- Where Things Stand (max about 60 words): REPLACED WHOLE after each interaction. Pipeline purpose and stage only
  if a conversation established one.
- Timeline: one line per touchpoint, newest first, one sentence, linked to the meeting note where there is one.
  Detail lives in the meeting note, not here. Past about 15 lines, condense lines older than 12 months to one per
  quarter and move the full lines word for word to archive/people/<slug>.md.
- Related: one line each, with a few words on why; no duplicates; projects and companies included.

Frontmatter carries the contact facts (warmth, stage, last_contact, next_followup, company, projects); the Timeline
carries the touchpoints. Warmth: anyone with a warmth is tracked for going cold (bin/harold cold); no
warmth means not tracked; team members and other internal people get no warmth. One card per person: never a separate "dossier" or second card. Longer research on a person goes in an intel note
linked from Related. Whole card: aim for under 50 lines.

Example:

# Jane Doe

**Partner** at [[Acme Ventures]] · Denver · Met through [[Sam Lee]], Oct 2026

## Who They Are
Leads Acme's regional seed investments, mainly fintech and logistics. Prefers short written updates to calls.

## Where Things Stand
Reviewing the deck; promised a reply after Acme's partner meeting on 12 Dec. Next: The operator checks in on 15 Dec.

## Timeline
- **2026-11-20** — First call: liked the corridor thesis, asked for unit economics ([[2026-11-20-jane-doe]]).
- **2026-10-30** — Intro from Sam Lee by email.
-->
