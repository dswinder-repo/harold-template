# Contributing to Harold

Thank you for helping improve Harold. This page covers how to report a problem, how to ask for wiring for another harness and how to propose a change.

## Before You Start

- **Never paste your own Harold content.** Your Harold repository holds your notes, contacts and settings. An issue or pull request is public. Describe the problem in general terms, and strip names, keys and anything private from logs.
- **Keep to Harold's machinery.** A contribution changes how Harold works for everyone: its structure, playbooks, boot and close, the checks, or the harness wiring. Your own notes, settings and preferences stay in your own Harold repository.
- **Harold works the same in every supported harness, with whichever model it runs.** A change must not favour or assume one harness or model. Name a harness only where it is wiring, listed alongside the others Harold supports.
- **Only what every user needs.** A change goes in only if you can say why every Harold user needs it. Anything that only makes sense for one person's way of working belongs in that person's own copy.

## Report a Problem

Open an issue with the **Bug report** form. Say what you ran, what you expected and what happened, and include the output of `bin/harold check`, with anything private removed.

## Ask for Wiring for Another Harness

Harold is wired for nine harnesses: Claude Code, Codex, Antigravity, Grok Build, Qwen Code, Kimi Code, Amp, Hermes Agent and OpenClaw (the table is in `office/harness-wiring.md`). To ask for another harness, open an issue with the **Harness or tool request** form and link the tool's documentation for session hooks or plugins.

## Propose a Change

1. Fork this repository and make the change on a branch of your fork. Never make it in your own repository, which holds your private content.
2. Run the tests: `node --test tools/tests/*.test.js` and `python3 -m unittest discover -s tools/tests -p 'test_*.py'`.
3. Open a pull request against `main`. Say what the change does and why every Harold user needs it.

Nothing reaches `main` except through a reviewed pull request. Changes to the documentation site are made separately; mention in your pull request if the docs would need to change too.

## Maintaining the Starter

The starter holds Harold's machinery and empty records, never anyone's content. Machinery flows one way, from a working Harold into the starter, and a user's own records never flow back. When you update the starter: copy only machinery (`bin/`, `tools/`, `roles/`, `playbooks/`, `formats/` and the harness wiring) and `AGENTS.md`, which is each operator's own once copied: `bin/harold update` never overwrites it and writes the starter's version beside it as `AGENTS.md.upstream` to merge by hand, write rules for "the operator" rather than a named person, keep every model and tool choice a setting rather than a rule, add the new machinery paths to `tools/update-manifest.txt`, and run the whole test suite and `bin/harold check` from a fresh clone before merging.

## Writing Style

Harold's playbooks and instructions are read by AI agents and by people. Write plain, short sentences, use the same name for the same thing every time (a playbook is a "playbook"), and edit a rule where it lives instead of appending a dated note.
