// A small synthetic Harold: the formats, settings, constitution, map, roles and playbooks the new tools read at run time.
// The headings and labels mirror the real formats/ so the checks are exercised the way they run; the prose is made up.

import { createApp } from "../../src/app.js";
import { HaroldRepo } from "../../src/github.js";
import type { ToolDeps } from "../../src/tools.js";
import { resetInstructionsCache } from "../../src/instructions.js";
import { mintPat } from "../../src/pat.js";
import { tokenKey } from "../../src/config.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { FakeGithub } from "./fakes.js";
import { OWNER } from "./env.js";

export const PAGE = "projects/Acme/Atlas/Atlas.md";
export const LABELS = ["Where it stands", "Just finished", "Running", "Waiting on Jordan", "Next step", "Detail", "Paused work"];

const STATUS_SKELETON = LABELS.map(l => `- **${l}:** {{${l}}}`).join("\n");
export const PROJECT_TEMPLATE = `---
tags: [project]
status: active
folder: {{path}}
last_updated: {{date}}
---

# {{name}}

{{One paragraph.}}

## Goal

{{One line.}}

## Current Status

_Updated {{YYYY-MM-DD HH:MM}} UTC by {{who}}_

${STATUS_SKELETON}

## Details

### {{Topic}}

{{Plain sentences.}}

## People and Links

- {{[[Person]]}}

## History

- **{{DD Mon}}** — {{one sentence}}

<!-- FORMAT: project card. Copy only the skeleton above, never this block. -->
`;

const tpl = (type: string, headings: string[]) => `---\ntags: [${type}]\nlast_updated: {{date}}\n---\n# {{Name}}\n\n${headings.map(h => `## ${h}\n\n{{text}}\n`).join("\n")}\n<!-- FORMAT: ${type}. Copy only the skeleton. -->\n`;

export const HOUSEKEEPING = {
  size_budgets: { project_page: { status_chars: 700, status_warn_chars: 900, status_bullets: 7, details_chars: 6000, page_chars: 12000, lines: 120, status_hard_chars: 1400, details_hard_chars: 9000, page_hard_chars: 18000 } },
  close_checks: {
    page_status_bullets: "block", page_appended: "block", page_status_hard: "block", page_details_hard: "block", page_hard: "block",
    page_status_size: "warn", page_details_size: "warn", page_size: "warn", page_archive_first: "block", format_sections: "block",
    format_frontmatter: "block", format_block: "block", waiting_task: "block",
  },
};

export const AGENTS = "# Harold\n\nHarold is the office Jordan's agents live in, and their second brain.\n\n## Start and End Every Session\n\n- Start with `bin/harold boot`.\n";

export function mapEntry(name: string, f: Record<string, string>) { return `## ${name}\n${Object.entries(f).map(([k, v]) => `- ${k}: ${v}`).join("\n")}\n`; }

export const MAP = `# Harold Project Map\n\n*The live registry.*\n\n---\n\n${[
  mapEntry("Acme", { folder: "projects/Acme", type: "organisation", aliases: "Acme, the company", keywords: "SECRETKEYWORD one, two", routes: "documents → ROUTESTEXT", card: "projects/Acme/Acme.md" }),
  mapEntry("Atlas", { folder: "projects/Acme/Atlas", type: "venture", aliases: "Atlas, the game", keywords: "game, loans", people: "[[Sam Lee]]", card: "projects/Acme/Atlas/Atlas.md", notes: "NOTESTEXT" }),
  mapEntry("Old Thing", { folder: "projects/Acme/archive/Old Thing", status: "archived", type: "workstream", aliases: "old" }),
].join("\n")}`;

/** The original deployment's own records, in their shape: the About Me opening line names the owner (no HAROLD_OPERATOR
 *  in office/settings), and office/settings names the time zone. */
export const ABOUT_ME = "# About Me\n\n_Who Jordan is and how to work with them. harold_start_here hands this page over in full._\n\n## Who I Am\n\nJordan runs a small studio and likes short, plain answers.\n";
export const SETTINGS = 'HAROLD_TZ="America/New_York"\nHAROLD_AGENTS_BUDGET="13000"\n';

export function seedHarold(gh: FakeGithub) {
  gh.files.set("office/about-me.md", ABOUT_ME);
  gh.files.set("office/settings", SETTINGS);
  gh.files.set("AGENTS.md", AGENTS);
  gh.files.set("office/projects.md", MAP);
  gh.files.set("roles/chief-of-staff.md", "# Role: Chief of Staff\n\n## Who This Role Is\n\nThe Chief of Staff is Jordan's single point of contact and runs their management layer the same way in any AI tool. It answers to Jordan.\n\n## Steps\n\n1. Do things.\n");
  gh.files.set("roles/project-manager.md", "# Role: Project Manager\n\n## Who This Role Is\n\nA project manager owns one project's plan, page and workers.\n");
  gh.files.set("roles/README.md", "# Roles\n");
  gh.files.set("playbooks/morning-brief/SKILL.md", '---\nname: morning-brief\ndescription: "Brief Jordan on their day. Use at the start of the day or when they ask what is going on."\n---\n# Playbook: Morning Brief\n');
  gh.files.set("playbooks/meeting-prep/SKILL.md", "---\nname: meeting-prep\ndescription: Prepare them for a meeting. Use when a meeting is coming up.\n---\n# Playbook: Meeting Prep\n");
  gh.files.set("formats/project.md", PROJECT_TEMPLATE);
  gh.files.set("formats/person.md", tpl("person", ["Who They Are", "Where Things Stand", "Timeline", "Related"]));
  gh.files.set("formats/company.md", tpl("company", ["Facts", "Where Things Stand", "People", "Timeline", "Related"]));
  gh.files.set("formats/intel.md", tpl("intel", ["Summary", "Detail", "What It Means for Us", "Sources", "Related"]));
  gh.files.set("formats/meeting.md", tpl("meeting", ["Summary", "Action Items", "Key Points", "Related"]));
  gh.files.set("tools/jobs/housekeeping.json", JSON.stringify(HOUSEKEEPING));
}

export const TASK = (id = "H-1", status = "open") => `---\ntags: [task]\nid: ${id}\ntitle: A task\nproject: Atlas\nstatus: ${status}\n---\n# A task\n\nDo it.\n`;

export function personPage(over: { headings?: string[]; head?: string } = {}) {
  const headings = over.headings ?? ["Who They Are", "Where Things Stand", "Timeline", "Related"];
  return `${over.head ?? "---\ntags: [person]\ntype: partner\nlast_updated: 2026-12-16\n---\n"}# Jane Doe\n\n${headings.map(h => `## ${h}\n\nText.\n`).join("\n")}`;
}

/** The seven Current Status bullets, each filled with `fill(label)`; "Waiting on Jordan" stays "nothing" unless given. */
export const bulletsOf = (fill: (label: string) => string, waiting = "nothing") => LABELS.map(l => `**${l}:** ${l === "Waiting on Jordan" ? waiting : fill(l)}`);

export interface PageOpts { bullets?: string[]; stamp?: string; details?: string; history?: string[]; waiting?: string; status?: string; lastUpdated?: string; extra?: string }
export function projectPage(o: PageOpts = {}) {
  const bullets = o.bullets ?? LABELS.map(l => `**${l}:** ${l === "Waiting on Jordan" ? (o.waiting ?? "nothing") : "short"}`);
  const history = o.history ?? ["**16 Dec** — Filed the page."];
  return `---\ntags: [project]\nstatus: ${o.status ?? "active"}\nfolder: projects/Acme/Atlas\nlast_updated: ${o.lastUpdated ?? "2026-12-16"}\n---\n\n# Atlas\n\nA game.\n\n## Goal\n\nShip it.\n\n## Current Status\n\n${o.stamp ?? "_Updated 2026-12-16 10:00 UTC by the PM_"}\n\n${bullets.map(b => `- ${b}`).join("\n")}\n\n## Details\n\n${o.details ?? "### Financing\n\nLoans reach 75% of cost once a plant earns.\n\nThe seed is two million dollars.\n"}\n## People and Links\n\n- [[Sam Lee]] — lead\n\n## History\n\n${history.map(h => `- ${h}`).join("\n")}\n${o.extra ?? ""}`;
}

export interface Harness { gh: FakeGithub; client: Client; branches: string[] }

export async function connectHarold(gh: FakeGithub, base = "https://harold-connector.example.com"): Promise<Harness> {
  resetInstructionsCache();
  return connectHaroldKeepCache(gh, base);
}

/** connectHarold without clearing the server-instructions cache (to test the cache itself). */
export async function connectHaroldKeepCache(gh: FakeGithub, base = "https://harold-connector.example.com"): Promise<Harness> {
  const branches: string[] = [];
  const tools: ToolDeps = {
    repoFor: ctx => {
      const r = new HaroldRepo(String((ctx.http?.authInfo?.extra as { gh: string }).gh), "owner-login/harold", "main", gh.fetch);
      const wb = r.withBranch.bind(r);
      r.withBranch = (b: string) => { branches.push(b); return wb(b); };
      return r;
    },
  };
  const app = createApp({ fetch: gh.fetch, tools });
  const pat = mintPat(tokenKey(), { name: "t", days: 1, login: OWNER.login, uid: OWNER.id, gh: "tok-owner" }).token;
  const client = new Client({ name: "harold-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    fetch: async (u, init) => app.fetch(u instanceof Request ? u : new Request(u, init)),
    requestInit: { headers: { Authorization: `Bearer ${pat}` } },
  }));
  branches.length = 0; // the handshake read the playbooks for the server instructions; count only what tools do
  return { gh, client, branches };
}

export type Result = { structuredContent?: Record<string, any>; content?: { type: string; text: string }[]; isError?: boolean };
export const caller = (client: Client) => async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })) as Result;
