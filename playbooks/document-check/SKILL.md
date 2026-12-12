---
name: document-check
description: "Fact-check a final document before it leaves the building, and fix the knowledge base wherever it was wrong. Use when the operator signals a document is final or about to go outside the team: 'this is final', 'ready to send', 'lock it in', 'good to go', 'send this to [person]', 'finalize this', 'let's go with this one', and when the analyst routes a document that is going outside. Run it after the content is written and before anything is sent, published or distributed."
---
# Playbook: Document Check

Every final document is an audit: the knowledge base is not infallible, and checking against outside sources catches its errors at the moment they would cause harm, and fixes them at the source. Templates for this playbook's reports are in `playbooks/document-check/templates.md`.

## Steps

1. **Confirm it applies.** It applies to anything going to investors, partners, public bodies, customers or the public: Word documents, presentations, spreadsheets with external-facing data, PDFs, and email drafts to external parties. It does not apply to drafts under active editing, internal working documents, quick notes, or anything marked "draft" or "WIP".
2. **Structural check.** Format per its template (margins, fonts, spacing); no placeholder text ("[TBD]", "[INSERT]"); every referenced attachment present; author name and file properties right for the recipient; a date or version number where relevant. If anything fails, fix it (or tell the operator) before going on.
3. **Internal consistency.** Run `playbooks/pre-flight-checks/SKILL.md` over the document, then check it against the records:
   - people (names, spellings, titles, companies) against their cards, `research/terminology.md` and the investor or contact profiles in the project's `documents/`;
   - metrics and numbers against the company card and the project page; terminology and product names against `research/terminology.md`; dates against the calendar and project milestones;
   - positioning and team information against the project's own documents (`bin/harold where <project>`) and colleagues' cards (`type: team`);
   - historical claims ("we met in...", "they committed to...") against `meetings/`, `daily/` and the project pages (`bin/harold search "<claim>"`).
   Flag every discrepancy, without assuming the document is the one that is wrong: the records may hold a transcription error, an outdated or misheard value, or an unverified assumption. A number or person with no record is marked **unverified internally** and goes to step 4.
4. **External verification (the critical step).** Check each checkable fact against an authoritative outside source by web search (the source table is in `playbooks/document-check/templates.md`), and record the source for each.
   - **Priority:** any number an investor or funder will see; names and titles of the recipients; claims about third parties; dates that drive action; regulatory or compliance statements.
   - **Before investors or funders, always:** revenue, growth rates, customer counts, funding amounts (ours and comparables), market size, competitor information.
   - **Before partners or public bodies, always:** their organization's correct name, the contact's current title, claims about their programs, data about their region.
   - **For any external document:** the spelling of every proper noun, dates of upcoming events, any "as of [date]" statement.
   - A fact with no reachable source stays **unverified** in the report; the operator decides whether to send, soften or cut it.
5. **Resolve discrepancies.** Present each in the discrepancy format (`playbooks/document-check/templates.md`) with a recommendation and why that source is more authoritative. Where the records were wrong, fix them at the source, all places at once: a person's detail through `playbooks/contacts/SKILL.md` step 7 (corrections), a fact or figure in the card or project page it lives on, and any document it came from. If Harold introduced the error, or the operator had to correct it, hand it to `playbooks/pre-flight-checks/SKILL.md` step 9, which decides whether the Chief of Staff should propose a change to how Harold works. Update the document, and note each fix in today's daily note (`bin/harold file daily <slug> "Document QC: corrected [X] to [Y] in [files], source [citation]"`).
6. **Skeptical final review.** Launch a reviewer worker on a model the manager chooses, named at launch with its reason, with the reviewer brief in `playbooks/document-check/templates.md`. Fix every concern or record why it was dismissed. If no worker can be launched, do the pass yourself as a separate, deliberately adversarial read.
7. **Clearance.** Give the operator the clearance report (`playbooks/document-check/templates.md`), listing every unverified item. Clearance sends nothing: sending, publishing or posting is the operator's action, or needs their explicit yes.

## Rules That Apply Throughout

- **If data is missing:** an unverifiable fact is listed as unverified, never silently passed.
- The order is always: final version → document check → send, publish or distribute.

## What Done Looks Like

The document is structurally clean, every key fact is verified or listed as unverified, every error found is fixed in the document and at its source in the records, and the operator has the clearance report. Nothing has been sent.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: document-check', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Confirmed the document is final and in scope (step 1)
- [ ] Structural check passed (step 2)
- [ ] Pre-flight run; internal consistency checked against the records (step 3)
- [ ] Key facts verified against outside sources, with sources recorded (step 4)
- [ ] Unverified items listed in the report, never silently passed (steps 3-4)
- [ ] Discrepancies resolved; records corrected at the source; any Harold-made error handed to pre-flight step 9; fixes in today's daily note (step 5)
- [ ] Skeptical review done; every concern fixed or dismissed with a reason (step 6)
- [ ] Clearance report given; nothing sent without their yes (step 7)
