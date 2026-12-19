// A small working Harold on top of seedHarold: tasks, people, a company, a meeting, research, daily notes and the Atlas page.
// "Today" in every test that uses it is Thursday 2026-12-17, 9:00 AM New York (14:00 UTC).

import { FakeGithub } from "./fakes.js";
import { PROJECT_TEMPLATE, mapEntry, personPage, projectPage, seedHarold } from "./harold-fixtures.js";
import { addDays } from "../../src/cards.js";

export const NOW = new Date("2026-12-17T14:00:00Z");
export const TODAY = "2026-12-17";

export interface TaskSpec { id: string; title: string; project: string; due?: string; urgency?: string; status?: string; created?: string; blocked_by?: string; people?: string; file?: string }
export function taskCard(t: TaskSpec) {
  return `---\ntags: [task]\nid: ${t.id}\ntitle: ${t.title.includes(":") || t.title.startsWith("[") ? `"${t.title}"` : t.title}\nproject: ${t.project}\ndue: ${t.due ?? ""}\nurgency: ${t.urgency ?? "medium"}\nstatus: ${t.status ?? "open"}\npeople: ${t.people ?? ""}\nsource:\n${t.blocked_by ? `blocked_by: ${t.blocked_by}\n` : ""}created: ${t.created ?? "2026-12-01"}\ncompleted:${t.status === "done" ? " 2026-12-05" : ""}\n---\n# ${t.title}\n\nNotes for ${t.id}.\n`;
}
export function putTask(gh: FakeGithub, t: TaskSpec, dir = "tasks") { gh.files.set(`${dir}/${t.file ?? t.title.replace(/[:\[\]]/g, "")}.md`, taskCard(t)); }

export function person(o: { warmth?: string; last_contact?: string; next_followup?: string; status?: string; aliases?: string; extra?: string; timeline?: string[] } = {}) {
  return `---\ntags: [person]\ntype: partner\nstatus: ${o.status ?? "active"}\nwarmth: ${o.warmth ?? ""}\nlast_contact: ${o.last_contact ?? ""}\nnext_followup: ${o.next_followup ?? ""}\naliases: ${o.aliases ?? ""}\nlast_updated: 2026-12-01\n---\n# Card\n\n## Who They Are\n\nText.\n\n## Where Things Stand\n\nText.\n\n## Timeline\n\n${(o.timeline ?? ["- **2026-11-01** — Intro call (call)"]).join("\n")}\n\n## Related\n\n- [[Atlas]]\n${o.extra ?? ""}`;
}

export const ATLAS_PAGE = projectPage({ waiting: "the vendor choice (H-3, asked 15 Dec)" }).replace("status: active", "status: active\nmanager: pm-atlas\nnext_step: Close the loan");

export function seedWork(gh: FakeGithub) {
  seedHarold(gh);
  gh.files.set("formats/task.md", "---\ntags: [task]\nid:\ntitle:\n---\n# {{Title}}\n");
  gh.files.set("formats/project.md", PROJECT_TEMPLATE);
  gh.files.set("formats/role.md", "# Role: {{Title}}\n\n## Who This Role Is\n\n{{x}}\n\n## What It Owns\n\n- {{x}}\n\n## Steps\n\n### 1. {{Duty}}\n\n1. {{x}}\n\n## Rules That Apply Throughout\n\n- {{x}}\n\n## Completion Checklist\n\n- [ ] {{x}}\n\n<!-- FORMAT: role. Copy only the skeleton above, never this block. -->\n");
  gh.files.set("formats/playbook.md", '---\nname: {{kebab}}\ndescription: "{{x}}"\n---\n# Playbook: {{Title}}\n\n## Steps\n\n1. **{{x}}.** {{x}}\n\n## Rules That Apply Throughout\n\n- {{x}}\n\n## What Done Looks Like\n\n{{x}}\n\n## Completion Checklist\n\n- [ ] {{x}}\n\n<!-- FORMAT: playbook. Copy only the skeleton above, never this block. -->\n');
  gh.files.set("office/settings", 'HAROLD_TZ="America/New_York"\nHAROLD_AGENTS_BUDGET="13000"\n# HAROLD_PULSE_DAYS="14"\n');
  gh.files.set("projects/Acme/Atlas/Atlas.md", ATLAS_PAGE);
  putTask(gh, { id: "H-1", title: "Call the bank", project: "Atlas", due: "2026-12-10", urgency: "high" });
  putTask(gh, { id: "H-2", title: "Send deck", project: "Atlas", due: "2026-12-17" });
  putTask(gh, { id: "H-3", title: "[desk-question] Which vendor?", project: "Atlas", due: "2026-12-20", file: "desk-question Which vendor" });
  putTask(gh, { id: "H-4", title: "Blocker: waiting on Sam Lee for H-1", project: "Atlas", created: "2026-12-01", file: "Blocker waiting on Sam Lee" });
  putTask(gh, { id: "H-5", title: "Old thing", project: "Acme", status: "done" });
  putTask(gh, { id: "H-6", title: "Plan Q1", project: "global", status: "in progress" });
  putTask(gh, { id: "H-9", title: "Archived thing", project: "Acme", status: "done" }, "archive/tasks");
  gh.files.set("people/Sam Lee.md", person({ warmth: "Hot", last_contact: "2026-11-01", next_followup: "2026-12-10", aliases: "[Sammy]" }));
  gh.files.set("people/Jane Doe.md", personPage({ head: "---\ntags: [person]\ntype: partner\nstatus: active\nwarmth: Warm\nlast_contact: 2026-12-10\nlast_updated: 2026-12-10\n---\n" }));
  gh.files.set("companies/Acme Corp.md", "---\ntags: [company]\ntype: customer\nlast_updated: 2026-12-01\n---\n# Acme Corp\n\n## Facts\n\nF.\n\n## Where Things Stand\n\nW.\n\n## People\n\n- [[Sam Lee]]\n\n## Timeline\n\n- **2026-12-01** — Hello\n\n## Related\n\n- [[Atlas]]\n");
  gh.files.set("meetings/2026-12-15 Atlas kickoff.md", "---\ntags: [meeting]\nproject: Atlas\ndate: 2026-12-15\nlast_updated: 2026-12-15\n---\n# Atlas kickoff\n\n## Summary\n\nWe discussed the construction loan guarantee with [[Sam Lee]].\n\n## Action Items\n\n- Send the revised deck (H-2)\n- Call the lender about the guarantee\n\n## Key Points\n\n- Loan covers 75%.\n\n## Related\n\n- [[Atlas]]\n");
  gh.files.set("research/Loan structures.md", "---\ntags: [intel]\nproject: Atlas\nlast_updated: 2026-12-12\n---\n# Loan structures\n\n## Summary\n\nA guarantee backs the construction loan; fee is 1%.\n\n## Detail\n\nText.\n\n## What It Means for Us\n\nText.\n\n## Sources\n\nText.\n\n## Related\n\n- [[Atlas]]\n");
  gh.files.set("daily/2026-12-16 Harold - Chief of Staff.md", "---\ntags: [daily]\ndate: 2026-12-16\nsession: Harold - Chief of Staff\nproject: Atlas\n---\n# 2026-12-16 — Harold - Chief of Staff\n\n## What Was Done\n\n- Filed things.\n\n## Contacts Touched\n\n- none\n\n## Files Changed\n\n- none\n\n## Next\n\n- none\n");
}

const DESK_BODY = (i: number) => `Why now: the vendor holds the price until Friday (${i}).\nBlocks: the build plan\nRecommendation: take the cheaper one, it is good enough\nOptions: Vendor A || Vendor B (recommended) || Wait a month\n${i % 3 === 0 ? "Urgent: yes\n" : ""}Asked by: Atlas : PM\nAsked: 2026-12-16T10:0${i % 10}Z\n`;

/** A realistic office: 25 projects under 5 organizations, 200 tasks of every kind, people with follow-ups, briefs. */
export function seedOffice(g: FakeGithub) {
  const orgs = ["North", "South", "East", "West", "Home"];
  const entries: string[] = [];
  const projects: string[] = [];
  for (const [i, o] of orgs.entries()) {
    entries.push(mapEntry(o, { folder: `projects/${o}`, type: i % 2 ? "organization" : "organisation", aliases: o }));
    for (let k = 1; k <= 4; k++) {
      const name = `${o} ${k}`, folder = `projects/${o}/${name}`;
      projects.push(name);
      entries.push(mapEntry(name, { folder, type: "workstream", aliases: name, card: `${folder}/${name}.md`, ...(k === 4 && i === 4 ? { status: "archived" } : {}) }));
      const page = projectPage({ stamp: `_Updated 2026-12-${String(1 + ((i * 4 + k) % 16)).padStart(2, "0")} 10:00 UTC by the PM_` })
        .replace("folder: projects/Acme/Atlas", `folder: ${folder}`).replace("# Atlas", `# ${name}`)
        .replace("status: active", `status: active${k % 2 ? `\nmanager: pm-${name.toLowerCase().replace(/ /g, "-")}` : ""}\nnext_step: Next for ${name}`);
      g.files.set(`${folder}/${name}.md`, page);
    }
  }
  const map = g.files.get("office/projects.md")!;
  g.files.set("office/projects.md", `${map}\n${entries.join("\n")}`);
  const pool = ["Atlas", ...projects, "global"];
  const dueOf = (n: number) => [addDays(TODAY, -(1 + (n % 9))), TODAY, addDays(TODAY, 1), addDays(TODAY, 2), addDays(TODAY, 5), addDays(TODAY, 30), ""][n % 7];
  for (let n = 10; n < 210; n++) {
    const t: TaskSpec = { id: `H-${n}`, title: `Task number ${n}`, project: pool[n % pool.length], due: dueOf(n), urgency: ["high", "medium", "low"][n % 3] };
    if (n % 11 === 0) t.status = "in progress";
    if (n % 13 === 0) t.status = "done";
    if (n % 17 === 0) t.status = "canceled";
    if (n % 19 === 0) { t.title = `Blocker: waiting on Sam Lee for H-${n - 1}`; t.created = "2026-12-01"; }
    if (n % 23 === 0) { t.title = `[desk-question] Pick a vendor ${n}?`; t.file = `desk-question Pick a vendor ${n}`; }
    putTask(g, t);
    const p = `tasks/${t.file ?? t.title.replace(/[:\[\]]/g, "")}.md`;
    let text = g.files.get(p)!;
    if (t.status === "done") text = text.replace("completed: 2026-12-05", `completed: ${addDays(TODAY, -(n % 10))}`);
    if (n % 23 === 0) text = text.replace(/\n\nNotes for .*\n$/, `\n\n${DESK_BODY(n)}`);
    g.files.set(p, text);
  }
  for (let n = 0; n < 12; n++) g.files.set(`people/Person ${n}.md`, person({ warmth: "Warm", last_contact: "2026-11-20", next_followup: addDays(TODAY, n - 6), status: n === 1 ? "archived" : "active" }));
  for (const d of ["2026-12-17", "2026-12-16", "2026-12-14"]) g.files.set(`office/briefs/${d}.md`, `# Brief ${d}\n`);
  g.files.set("office/briefs/2026-12-16 wrap-up.md", "# Wrap-up\n");
  g.files.set("office/briefs/README.md", "# Briefs\n");
}
