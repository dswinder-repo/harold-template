---
name: state-of-play-review
description: "A monthly check of Harold against the outside world: every supported harness against its maker's current documentation, new harnesses worth adding, the operator's main harness's settings and the models it offers, and Harold's folders and records against the standard layout and the public starter, ending in a short list of proposals for the operator. Use on the first Monday of each month (when the operator has scheduled it) and when the operator says 'review Harold'. Changes nothing without their yes."
---
# Playbook: State of Play Review

Advice first: this playbook changes nothing in how Harold works until the operator says yes to a proposal. The Chief of Staff runs it; a research worker gathers the evidence.

## Steps

1. **Brief one research worker** on a model the Chief of Staff chooses, named at launch with its reason (`AGENTS.md` → "The right model for every job"), with a self-contained brief covering steps 2-5 and these rules: every finding cites the maker's current documentation or release notes, with a link and its date; nothing from memory; it changes no file; it returns findings, not a report.
2. **Each supported harness against its maker's current documentation.** For each harness on the operator's list (Claude Code, Codex, Antigravity, Grok Build, Qwen Code, Kimi Code, Amp, Hermes Agent, OpenClaw), compare `office/harness-wiring.md` with the maker's current documentation and release notes: where it reads settings and skills, how start-up and close-out connect (its hook events and whether their output reaches the model), and whether it was renamed, merged or retired. Each difference is a finding.
3. **New harnesses.** Which agent harnesses individuals are adopting that are not on the list, each with evidence of adoption and a recommendation to add it or not, and why.
4. **The operator's main harness.** Its current settings, hooks, skills and memory features against how Harold uses them (its wiring file in `office/harness-wiring.md`, the playbook wiring), and the models it currently offers, so the Chief of Staff can recommend the right model for each kind of job (`AGENTS.md`, "The right model for every job").
5. **Harold against its own layout.** Its folders and records against the standard layout (`AGENTS.md`, "Where Things Live") and the formats in `formats/`, using `bin/harold check`; and anything newer in the public starter (`bin/harold update --dry-run`). A gap here is a proposal for their Harold, never applied without their yes.
6. **Check the evidence.** The Chief of Staff reads every finding against its cited source and Harold's own records before anything reaches the operator; drops what does not hold, and drops anything that only restates a decision they have already made.
7. **Write the proposals** into `research/State of Play.md` (project `global`), one note updated in place: each review replaces the last list whole and sets `date:` to the day of the review, and the run record in the daily note keeps the history: a short list, each proposal saying what changed, the evidence (source and date) and the fix. Then put each proposal that needs their call to them as a `[question]` task (`formats/task.md`), one question each, in plain words.
8. **Act only on their yes.** Each approved fix goes to a worker, and the records it touches (`office/harness-wiring.md` first) are updated with the new facts and their dates.

## Rules That Apply Throughout

- **If data is missing:** a harness whose documentation cannot be reached, or is silent on a point, is reported as unchecked on that point, never assumed.
- **Standing check:** Amp's documentation is silent on whether it follows the linked skills folder; the first run checks that, by the documentation or by trying it.
- A proposal names the smallest change that removes the problem, and is judged on reliability and usage only.

## What Done Looks Like

The operator has a short, checked list of proposals, each with what changed, the evidence and the fix, and one `[question]` task per decision; nothing in Harold has changed without their yes; and the review sits in `research/State of Play.md`, dated by its `date:`.

## Completion Checklist

When you finish, write this checklist into today's daily note under '## Playbook run: state-of-play-review', each item ticked or marked skipped with the reason, and where each result was filed.

- [ ] Research worker briefed on a chosen model with its reason, sources required (step 1)
- [ ] Every listed harness compared with its maker's current documentation (step 2)
- [ ] New harnesses assessed, each with a recommendation (step 3)
- [ ] The main harness's settings, hooks, skills, memory and models checked (step 4)
- [ ] Harold checked against its layout, formats and the public starter (step 5)
- [ ] Every finding checked by the Chief of Staff before reaching the operator (step 6)
- [ ] Proposals written and each decision put to them as a `[question]` task (step 7)
- [ ] Nothing changed without their yes (step 8)
