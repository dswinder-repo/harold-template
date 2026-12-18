# Adding Harold's Connector to an AI Tool

Reference for how an AI tool reaches Harold, kept in `office/`. Every session, in every AI tool, reads and writes Harold only through its connector; nothing is copied onto a machine, and there are no start-up or close-out programs or hooks.

## The Connector

- **Address:** your connector's address, ending in `/mcp` (a remote MCP server, Streamable HTTP). Setup shows it at the end, on harold.works; it is your Vercel project's address followed by `/mcp`. Sign-in is through GitHub, and only the account that owns this Harold is accepted. Leave any optional OAuth client id and secret fields empty; the connector registers the app itself.
- **What it gives an AI tool:** `harold_start_here` (the first call of every conversation), the file tools (`file_list`, `file_read`, `file_read_many`, `file_write`, `file_remove`), the working tools (`harold_search`, `harold_related`, `harold_where`, `harold_status`, `harold_check`) and the card tools (`task_list`, `task_create`, `task_update`, `log_contact`).
- **How an AI tool knows Harold exists:** the start tool's name and description tell the AI tool to call it at the start of every conversation. Nothing is pasted into an AI tool's settings. In an AI tool with memory that does not call it on its own, tell it once to call Harold's start tool first in every conversation; it saves that itself. Where that is not enough, setup gives the one start-first line to keep in that tool's instructions box.
- **Every write is one commit, checked as it is made.** A write that breaks the filing rules is refused with code `filing` and a numbered list of what to fix; content that looks like a key or password is refused. `bin/`, `tools/`, `.github/` and `CLAUDE.md` cannot be written through the connector: they change only in a code session on Harold's repository.

## Adding It to an AI Tool

The step is the same everywhere: add a custom connector (or remote MCP server) with the address above, then sign in with GitHub. Only where the setting sits differs; harold.works/setup shows the clicks for each family of apps.

| AI tool | Where |
|---------|-------|
| Claude and Claude Code | Settings → Connectors → Add custom connector. A connector added to the Claude account reaches both. In Claude Code in a terminal, `claude mcp add --transport http harold <address>`, then `/mcp` to sign in. |
| ChatGPT and Codex | Two places: ChatGPT's connector settings, and Codex's own list (set once in ChatGPT's Codex settings, shared with Codex in the terminal and editor). |
| Gemini and Antigravity | Two places: Gemini's custom connectors, and Antigravity's own list. |
| Grok and Grok Build | Each one's own connector or MCP server settings. |
| Any other AI tool that takes a remote MCP server | Add a remote MCP server with the address above and OAuth sign-in, as that tool's own documentation says. |

## Playbooks in Each AI Tool

- **Every AI tool:** the connector's standing note, read when an AI tool connects and kept in view on every turn, carries the live list of playbooks with when to use each, and start-up lists their names. The session reads the one that fits with `file_read` (`playbooks/<name>/SKILL.md`) and follows it. Nothing is uploaded to any AI tool, and a new, changed or removed playbook reaches every AI tool at its next connection.

## Scheduled Jobs

A scheduled job (the clean-up audit, and the morning brief if the operator turns it on) runs as a scheduled task in an AI tool that can start one, as a session that has only the connector, with its prompt in `tools/jobs/`. The schedule is the gate; the prompt ends by writing the day's note and calling `harold_check`. None runs until the operator sets one up.

## When Something Fails

- **The start tool fails or is missing:** stop and say so; never work from memory. Check that the connector is added and signed in to in that tool.
- **The connector says Harold is not set up:** finish setup at harold.works/setup (the connector's own page at its address walks through the GitHub steps).
- **A write is refused:** `conflict` means someone changed the file (re-read, re-apply, write again once); `filing` lists what to fix; `forbidden` means the path is machinery or outside the writable folders.
