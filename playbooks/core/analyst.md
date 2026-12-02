# Playbook: Analyst

**Purpose:** Cross-reference new intel against the whole knowledge base and apply it to every file it touches.
**Trigger:** New intel from a morning brief, meeting, market data, news, strategy session or team update; "analyze this", "what does this mean for us", "implications", "/analyst".

**Don't just mention it. Apply it.** The sweep runs by itself the moment substantial new intel arrives (a meeting, a strategy call, a debrief); never wait for the operator to ask.

---

## When to activate

Whenever any of these enter the system:
- **Morning brief intel** (the Step 1 analyst-mode 📌 callouts)
- **Meeting notes** (strategy sessions, partner debriefs, investor or customer calls)
- **Market data** (earnings, funding rounds, M&A, pricing moves)
- **External signals** (regulation, policy, competitor moves, partnership openings)
- **Team updates** (overnight messages, decisions, operational changes)

**Rule:** the moment you call something "relevant" or "worth noting", this playbook has fired.

---

## The process

### 1. Identify the insight
Name the signal precisely. Not "Acme Corp is using AI" but "Acme Corp moved its compliance review to an AI vendor — evidence that buyers in our segment will pay for agent-executed work."

### 2. Cross-reference against the full knowledge base

**Load `office/projects.md` first.** The project map, not this table, defines which projects, people and competitors are in scope today. Then check the insight against every row:

| Domain | What to check | Where / tools |
|--------|---------------|---------------|
| **Active projects** | Every project `bin/harold pulse` lists as active (a manager named on its page or recent activity): its `keywords`, `people` and folder | `office/projects.md`, `bin/harold where <topic>` |
| **Competitors** | The `competitors` line of each active entry | `office/projects.md` |
| **Upcoming events and meetings** | Who are we meeting, and about what? Does this change the conversation? | the calendar, the person's card (`bin/harold search "<name>"`) |
| **Blockers** | Does this resolve, worsen, or create a blocker? | open Blocker tasks (`bin/harold task list`, titles starting "Blocker:") |
| **Key relationships** | Does it touch an active contact, a pipeline entry, or a target? | `bin/harold search "<name or company>"`, the people cards (stage set) |
| **Investor narrative** | Does this strengthen or weaken the fundraise story? | the people cards of type investor, the project's strategy page |
| **Government-agency positioning** | Does this change how we pitch to partner organizations (government bodies, chambers, program partners)? | the people cards of type partner |
| **Product / offering** | Roadmap, priorities, pricing, competitive position | the relevant project folder |
| **Live tasks** | Does it change an open task (its timing, owner or approach)? | The task cards (`bin/harold task list`): open, overdue, due this week |
| **Recent calls and meetings** | Does it bear on something said or promised in the last few weeks? | each project's `meetings/` folder and `research/meetings/`, recent `daily/` notes, the meeting-notes tool |
| **Policies, markets and places** | Only those a project, task, person or event above names. There is no standing watchlist: if a policy or region matters, the item that makes it matter is where it is recorded | the item itself |
| **Current priorities** | Does it change what matters this week? | `bin/harold pulse`, `bin/harold alerts` and the project pages |
| **Personal context** | the operator's location, family, interests, upcoming travel | their card, `people/the operator.md` |

- *If the project map is missing or empty:* say so, run the rest of the table, and suggest `playbooks/core/project-intake.md` for the work the intel touches.

### 3. Apply the insight
For each real connection, update the file or system it touches:

| Where it's relevant | What to update | Task or card action |
|---------------------|----------------|------------|
| An upcoming meeting | Add a "Current events — talking points" section to the meeting prep | A task card: "Mention [intel] to [contact]" if actionable |
| Investor / buyer conversations | Talking points or objection handling in the project folder | A task card: "Reference [intel] in next touch with [contact]" if relevant |
| Strategy | Positioning, messaging or competitive analysis in the project's strategy page or folder | — |
| Product / roadmap | Flag it to whoever owns the roadmap (a task card) | — |
| A contact's situation changed (they raised, moved, got promoted) | Their `people/` profile (`last_updated`) | Update the card's Where Things Stand, maybe warmth |
| A company changed | `companies/<Company>.md` | — |
| A blocker | a Blocker task in `tasks/`, named in the held-up task's `blocked_by` (`bin/harold task create`, `update`, `done`) | — |
| A date or deadline | the calendar, the task card or project page it belongs to | — |
| Durable facts or numbers | the card or project page they concern | — |
| Current priorities | the project's page, or a task card | — |
| How a process should run | the relevant playbook | — |

Applying intel is not a conversation: never log it as a contact interaction. To pass intel on to a colleague, use a task.

### 4. Log the application
Append to today's `daily/YYYY-MM-DD-<slug>.md` (or `bin/harold file daily <slug> "<text>"`):

```
## Analyst intel applied — [source]
**Trigger:** [what surfaced it]

**Insights applied:**
1. [Insight] → [file/location] — [what was added or changed]
2. [Insight] → [file/location] — [what was added or changed]
```

**Durable insights** (still relevant beyond this week): merge them into the existing intel note on the topic, or create `research/<topic-slug>.md`, in the format of `playbooks/record-formats/intel.md`, with `[[wiki-links]]` to the projects, people and companies it touches, so it's findable with `bin/harold search`.

---

## Quality standards

- **Don't force it.** Apply only where the connection is real and actionable.
- **Look for second-order effects.** "A new trade bloc forms" → exporters in that bloc need new compliance help → that's a service line → relevant to partner conversations next week.
- **Think like a strategist, not a librarian.** The goal is surfacing angles, risks, opportunities and urgency the operator can act on, not filing information.
- **Preserve voice.** Talking points should be things the operator would actually say, not academic analysis.
- **Update the files, never suggest it.** When intel applies to a document, update the document directly: "don't make the suggestion... just do it".
- **Go deep on research.** The operator prefers exhaustive to surface-level ("I just want to make sure we actually went deep", 29 Jan 2026; the result was affirmed as "a standard of work that we should always strive for"). Run independent research streams in parallel workers, deliver more than a report (a tracker or spreadsheet and an action plan), model new systems on a proven one, keep the current priority visibly first, and check the depth before presenting; if the first pass looks shallow, redo it. When they ask for a long autonomous run, do not break it up or interrupt it.
- **Cross-reference news against partnerships and agreements:** report the connection, not just the news.
- **Be specific.** "Relevant to the fundraise" is useless. "Use this as a proof point when investors ask about reliability" is actionable.
- **High stakes, second opinion.** For investor materials, public writing or strategic decisions, fact-check key claims against the source (or a second model) before they go into a file.

---

## Integration with the morning brief

The 📌 callouts in the morning brief are the output of this playbook's steps 1-2. The brief is only the surface; the real work is updating the files so the insight persists.

After Step 1 of the brief:
- Apply every callout the operator confirms as relevant (step 3).
- Log all applications in today's daily note (step 4).
- If an insight creates work, create the task card (`bin/harold task create`), under its project.

---

## Completion checklist

- [ ] Insight stated specifically (signal + why it matters)
- [ ] `office/projects.md` loaded; every active project's keywords, people and competitors checked
- [ ] Events, blockers, relationships/pipeline, strategy and priorities checked
- [ ] Every real connection applied to its file; nothing forced
- [ ] Task cards created for any work the insight creates
- [ ] Application logged in today's `daily/` note
- [ ] `research/` note created if the insight is durable
- [ ] Gaps (missing map) stated, not skipped silently

