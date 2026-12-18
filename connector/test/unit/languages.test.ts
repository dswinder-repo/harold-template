// A record's prose may be in any language the owner uses; its structure (frontmatter fields, the section titles and
// labels the formats define, status values) stays as the formats write it. One Spanish and one French set of records
// (a project page, a task and a person) go through file_write's filing checks, search and harold_check.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { LABELS, caller, connectHarold, projectPage, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW, taskCard } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const personCard = (name: string, who: string, where: string, line: string) =>
  `---\ntags: [person]\ntype: partner\nstatus: active\nwarmth: Warm\nlast_contact: 2026-12-17\nnext_followup: 2027-01-10\nprojects: "[[Atlas]]"\nlast_updated: 2026-12-17\n---\n# ${name}\n\n**Socia** en [[Acme]]\n\n## Who They Are\n\n${who}\n\n## Where Things Stand\n\n${where}\n\n## Timeline\n\n- **2026-12-17** — ${line}\n\n## Related\n\n- [[Atlas]] — proyecto\n`;

const SETS = {
  es: {
    page: projectPage({ stamp: "_Updated 2026-12-17 13:00 UTC by the PM_", bullets: LABELS.map(l => `**${l}:** ${l.startsWith("Waiting on") ? "nada" : "el diseño está casi listo; falta la revisión del presupuesto"}`), details: "### Financing\n\nLoans reach 75% of cost once a plant earns.\n\nThe seed is two million dollars.\n\n### Financiación\n\nLos préstamos cubren el 75 % del coste cuando una planta genera ingresos.\n", history: ["**17 dic** — Se reescribió la página en español.", "**16 Dec** — Filed the page."] }),
    taskPath: "tasks/Revisar el presupuesto de diseño.md",
    task: taskCard({ id: "H-30", title: "Revisar el presupuesto de diseño con José", project: "Atlas", due: "2026-12-20" }) + "\nRevisar las cifras con José Núñez antes del viernes.\n",
    personPath: "people/José Núñez.md",
    person: personCard("José Núñez", "Dirige las compras de Acme en Madrid. Prefiere los correos breves.", "Esperando el presupuesto revisado; respondemos antes del 20 de diciembre.", "Llamada: pidió el desglose de costes."),
    search: ["presupuesto", "Núñez", "José"],
    unaccented: { nunez: "people/José Núñez.md", "jose nunez": "people/José Núñez.md", diseno: "tasks/Revisar el presupuesto de diseño.md" },
  },
  fr: {
    page: projectPage({ stamp: "_Updated 2026-12-17 13:00 UTC by the PM_", bullets: LABELS.map(l => `**${l}:** ${l.startsWith("Waiting on") ? "rien" : "la maquette est presque prête ; il reste l'élévation du budget"}`), details: "### Financing\n\nLoans reach 75% of cost once a plant earns.\n\nThe seed is two million dollars.\n\n### Financement\n\nLes prêts couvrent 75 % du coût dès qu'une usine génère des revenus.\n", history: ["**17 déc.** — Page réécrite en français.", "**16 Dec** — Filed the page."] }),
    taskPath: "tasks/Relire le devis d'Élodie.md",
    task: taskCard({ id: "H-31", title: "Relire le devis d'Élodie", project: "Atlas", due: "2026-12-21" }) + "\nVérifier les montants avec Élodie Durand avant vendredi.\n",
    personPath: "people/Élodie Durand.md",
    person: personCard("Élodie Durand", "Dirige les achats d'Acme à Lyon. Préfère les courriels courts.", "Attend le devis révisé ; réponse avant le 21 décembre.", "Appel : a demandé le détail des coûts."),
    search: ["devis", "Élodie", "révisé"],
    unaccented: { elodie: "people/Élodie Durand.md", "elodie durand": "people/Élodie Durand.md", revise: "people/Élodie Durand.md" },
  },
} as const;

describe.each(Object.entries(SETS))("records written in %s", (_lang, s) => {
  it("pass the filing checks on file_write", async () => {
    const cur = await call("file_read", { path: "projects/Acme/Atlas/Atlas.md" });
    for (const [path, text, sha] of [["projects/Acme/Atlas/Atlas.md", s.page, (cur.structuredContent as any).sha], [s.taskPath, s.task, undefined], [s.personPath, s.person, undefined]] as const) {
      const r = await call("file_write", { path, text, ...(sha ? { sha } : {}) });
      expect(r.isError, `${path}: ${r.content?.[0]?.text}`).toBeFalsy();
      expect((r.structuredContent as any).warnings ?? [], path).toEqual([]);
    }
  });

  it("are found by search with or without accents, by name with or without accents, related notes and task listing", async () => {
    gh.files.set(s.taskPath, s.task); gh.files.set(s.personPath, s.person);
    for (const q of s.search) {
      const r = (await call("harold_search", { query: q })).structuredContent as any;
      expect(r.results?.length ?? r.hits?.length ?? 0, q).toBeGreaterThan(0);
    }
    for (const [q, path] of Object.entries(s.unaccented)) {
      const r = (await call("harold_search", { query: q })).structuredContent as any;
      expect(r.hits.map((h: any) => h.path), q).toContain(path);
    }
    const plain = s.personPath.slice("people/".length, -3).normalize("NFD").replace(/\p{M}+/gu, "");
    expect(((await call("harold_related", { note_or_topic: plain })).structuredContent as any).note, plain).toMatchObject({ path: s.personPath, found_by: "name" });
    const name = s.personPath.slice("people/".length, -3);
    const rel = (await call("harold_related", { note_or_topic: name })).structuredContent as any;
    expect(JSON.stringify(rel)).toContain("Atlas");
    const tasks = (await call("task_list", { project: "Atlas" })).structuredContent as any;
    expect(JSON.stringify(tasks)).toContain(s.taskPath.slice("tasks/".length, -3).slice(0, 12));
  });

  it("leave harold_check with nothing unfiled about them", async () => {
    gh.files.set("projects/Acme/Atlas/Atlas.md", s.page); gh.files.set(s.taskPath, s.task); gh.files.set(s.personPath, s.person);
    gh.commitLog.push({ date: "2026-12-17T13:00:00Z", message: "H-30: records", paths: [s.taskPath, s.personPath, "projects/Acme/Atlas/Atlas.md"], files: [{ filename: s.taskPath, status: "added" }, { filename: s.personPath, status: "added" }, { filename: "projects/Acme/Atlas/Atlas.md", status: "modified" }] });
    const r = (await call("harold_check", {})).structuredContent as any;
    // The daily note and the contacts playbook record are owed for any change, whatever its language; everything else
    // about these records must pass.
    const about = [...r.problems, ...r.warnings].filter((f: any) => !["daily_note", "follow_through"].includes(f.check) && [s.taskPath, s.personPath, "projects/Acme/Atlas/Atlas.md"].some(p => JSON.stringify(f).includes(p)));
    expect(about).toEqual([]);
  });
});
