// A small working Harold on top of seedHarold: tasks, people, a company, a meeting, research, daily notes and the Atlas page.
// "Today" in every test that uses it is Thursday 2026-12-17, 9:00 AM New York (14:00 UTC).

import { FakeGithub } from "./fakes.js";
import { PROJECT_TEMPLATE, personPage, projectPage, seedHarold } from "./harold-fixtures.js";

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
