# Contributing to Harold

Thank you for helping improve Harold. This page covers how to report a problem and how to propose a change.

## Before You Start

- **Never paste your own Harold content.** Your Harold repository holds your notes, contacts and settings. An issue or pull request is public. Describe the problem in general terms, and strip names, keys and anything private from what you paste.
- **Keep to Harold's machinery.** A contribution changes how Harold works for everyone: its structure, roles, playbooks, formats, the constitution or the connector. Your own notes, settings and preferences stay in your own Harold repository.
- **Harold works the same in every AI tool, with whichever model it runs.** A change must not favor or assume one tool or model. General text says "AI tool" and names no product. Where products must be named, name every family in full and the same way, chat app then agent harness: Claude and Claude Code; ChatGPT and Codex; Gemini and Antigravity; Grok and Grok Build.
- **Only what every user needs.** A change goes in only if you can say why every Harold user needs it. Anything that only makes sense for one person's way of working belongs in that person's own copy.

## Report a Problem

Open an issue with the **Bug report** form. Say what you did, what you expected and what happened, and include what the connector said or what `harold_check` listed, with anything private removed.

## Propose a Change

1. Fork this repository and make the change on a branch of your fork. Never make it in your own Harold repository, which holds your private content.
2. Run the tests: `node --test tools/tests/*.test.js` for the starter's rules, and, for a change to the connector, `npm ci && npm test` in `connector/` (its unit tests, sign-in and filing included, are in `connector/test/unit/`; `connector/ARCHITECTURE.md` explains the two sign-in modes).
3. Open a pull request against `main`. Say what the change does and why every Harold user needs it.

Nothing reaches `main` except through a reviewed pull request. Changes to the documentation site are made separately; mention in your pull request if the docs would need to change too.

## Maintaining the Starter

The starter holds Harold's machinery and empty records, never anyone's content. Machinery flows one way, from a working Harold into the starter, and a user's own records never flow back. When you update the starter: copy only machinery (`AGENTS.md`, `roles/`, `playbooks/`, `formats/`, `tools/jobs/` prompts and the office reference pages), write rules for "the operator" rather than a named person, keep every model and AI tool choice a setting or an example rather than a rule, copy `connector/` from the connector's source unchanged, and run the tests before merging.
