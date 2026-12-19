// desk_snapshot: everything the desk's first screen needs, in one call, from the one repository snapshot every reading tool
// shares (1 GitHub call warm, 2 cold). The counts come from the same functions harold_status and task_list use (alerts,
// pulse, task grouping), so the desk's numbers cannot drift from theirs.

import { addDays, computeAlerts, inDir, isDeskQuestion, loadProjects, normName, openTasks, peopleCards, taskCards, archivedTaskCards, type Files, type TaskCard } from "./cards.js";
import { deskQuestionLines } from "./desk.js";
import { ownerName, zoneOf } from "./owner.js";
import { isOrg, orgKids, pulse, settingsOf } from "./status.js";

export const DESK_LIST_MAX = 50, FINISHED_DAYS = 7, FINISHED_SHOWN = 8, EARLIER_BRIEFS = 30;
const BRIEF = /^office\/briefs\/(\d{4}-\d{2}-\d{2})\.md$/;

const short = (t: TaskCard) => ({ ref: t.ref, title: t.title, project: t.project, due: t.due, file: t.file });

export function deskSnapshot(files: Files, today: string) {
  const s = settingsOf(files);
  const live = taskCards(files), open = openTasks(live);
  const alerts = computeAlerts(live, peopleCards(files), today);
  const tasksDue = alerts.filter(a => a.kind === "task");
  const refOf = new Map(live.map(t => [t.ref, t]));
  const overdue = tasksDue.filter(a => a.state === "overdue").map(a => refOf.get(a.ref)!).filter(Boolean);
  const soon = tasksDue.filter(a => a.state !== "overdue").map(a => refOf.get(a.ref)!).filter(Boolean);

  // Follow-ups past their date, in the alerts' order (oldest date first, then by name)
  const followUps = alerts.flatMap(a => (a.kind === "follow-up" ? [{ name: a.name, due: a.due, days_overdue: a.days, source: a.source, ref: null }] : []));

  // Desk questions, in the order alerts gives them (due first, then by ref)
  const questions = alerts.filter(a => a.kind === "decision").map(a => {
    const t = refOf.get(a.ref)!;
    return { path: t.file, ref: t.ref, title: a.title, ...deskQuestionLines(t.text), due: t.due || null, project: t.project };
  });

  // Recently finished: done in the last seven days, live or archived, newest first (task_list's closed order)
  const from = addDays(today, -FINISHED_DAYS), seen = new Set<string>();
  const finished = [...live, ...archivedTaskCards(files)].filter(t => t.status === "done" && t.completed && t.completed >= from && t.completed <= today && !seen.has(t.ref) && seen.add(t.ref))
    .sort((a, b) => b.completed.localeCompare(a.completed) || Number(b.ref.slice(2)) - Number(a.ref.slice(2)));

  // Projects as harold_status's pulse sees them, with their organization and open work (desk questions apart, as projectView)
  const projects = loadProjects(files), pl = pulse(files, today, s);
  const orgOf = new Map<string, string>();
  for (const o of projects.filter(isOrg)) for (const k of orgKids(o, projects)) if (!orgOf.has(k.name)) orgOf.set(k.name, o.name);
  const openWork = (name: string) => open.filter(t => !isDeskQuestion(t) && normName(t.project) === normName(name)).length;
  const projectRows = pl.projects.map(p => ({ name: p.name, org: orgOf.get(p.name) ?? null, status: p.status, manager: p.manager, next_step: p.next_step, open_tasks: openWork(p.name),
    page: p.page, last_activity: p.last ? { date: p.last.date, kind: p.last.label, title: p.last.title } : null }));
  const organizations = pl.organizations.map(o => {
    const kids = projectRows.filter(r => r.org === o.name);
    return { ...o, open_tasks: openWork(o.name) + kids.reduce((n, r) => n + r.open_tasks, 0) };
  });

  // Briefs: office/briefs/<YYYY-MM-DD>.md
  const dates = inDir(files, "office/briefs").map(([p]) => BRIEF.exec(p)?.[1]).filter((d): d is string => !!d).sort().reverse();
  const brief = { today: { found: dates.includes(today), date: today, path: `office/briefs/${today}.md` }, earlier: dates.filter(d => d < today).slice(0, EARLIER_BRIEFS) };

  return {
    today, tz: zoneOf(s).tz, operator: ownerName(s) || null,
    counts: {
      decisions: questions.length, overdue: overdue.length, due_soon: soon.length,
      follow_ups: followUps.length,
      logged_today: live.filter(t => t.status === "done" && t.completed === today).length,
    },
    desk_questions: questions,
    overdue: overdue.slice(0, DESK_LIST_MAX).map(short),
    due_soon: soon.slice(0, DESK_LIST_MAX).map(short),
    follow_ups: followUps.slice(0, DESK_LIST_MAX),
    projects: projectRows, organizations, brief,
    finished: { count: finished.length, recent: finished.slice(0, FINISHED_SHOWN).map(t => ({ ref: t.ref, title: t.title, project: t.project, completed: t.completed })) },
  };
}
