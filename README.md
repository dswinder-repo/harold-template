# Harold: a framework for running your work with AI agents

Harold is a way of organizing the AI agents you work with so that they behave like a team with one shared memory. It is a framework: a structure, two roles, a set of playbooks and a plain-Markdown record of your working life, kept in your own private GitHub repository and reached from any AI tool through your own connector.

## Get Harold

Start at **[harold.works/setup](https://harold.works/setup/)**. It walks you through four steps, and you leave it only for GitHub's and Vercel's own screens:

1. **A GitHub account** (free). Your Harold lives there, privately.
2. **Deploy Harold on Vercel** (free). This button copies this starter into a private repository in your GitHub account, puts your connector online and gives it private storage for its keys:

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdswinder-repo%2Fharold-template%2Ftree%2Fsetup-flow&repository-name=harold&project-name=harold&stores=%5B%7B%22type%22%3A%22blob%22%2C%22access%22%3A%22private%22%7D%5D)

   Your connector's own page then creates your Harold GitHub App and lets it into your new repository. You never see or type a key.
3. **Add Harold to your AI tool.** Paste your connector's address (it ends in `/mcp`) where your AI tool adds a custom connector, and sign in with GitHub.
4. **Start.** In a new chat, say "Set up Harold". Harold asks who you are, how you like to work and what your projects are, and files it all. That chat is your Chief of Staff from then on.

Full documentation: [harold.works/docs](https://harold.works/docs).

## How It Works

- **One way in.** Every AI tool reads and writes Harold only through your connector. Its first tool, `harold_start_here`, loads who you are, your projects and how you work at the start of every conversation, and every write is checked against Harold's filing rules as it is made. Nothing is installed on your computer.
- **Records.** `people/`, `companies/`, `tasks/`, `meetings/`, `research/` and `daily/` are shared homes; `projects/` holds one folder per project (its page, `documents/`, `assets/` and `archive/`). `office/` holds your About Me page, settings and the project map.
- **Roles.** `roles/` says what each standing session is and does. The **Chief of Staff** is your single point of contact: it keeps the whole picture, starts a **project manager** for each project, and checks their work. Managers hand any job of more than a couple of steps to a **worker** on the model that fits it.
- **Playbooks.** `playbooks/<name>/SKILL.md` says how each kind of recurring work is done (a meeting debrief, a new contact, the morning brief). The connector tells every AI tool which playbooks exist and when to use each, so there is nothing to upload.
- **Formats and the constitution.** `formats/` gives each kind of record its shape; `AGENTS.md` says how every session works within Harold.
- **Yours to change.** The roles, playbooks, formats and settings are a starting point. The Chief of Staff changes them when you say so, and never otherwise.

## What Else Is Here

- `connector/` is your connector's code, with its tests and `ARCHITECTURE.md`, and `vercel.json` tells Vercel how to build it. A change that touches only your records does not rebuild it.
- `tools/jobs/` holds the prompts for optional scheduled jobs (the clean-up audit and the morning brief), which you can set up as scheduled tasks in an AI tool that runs them.
- `tools/tests/` checks the starter's own rules; contributors run it with `node --test tools/tests/*.test.js`.

MIT licensed. See `CONTRIBUTING.md`.
