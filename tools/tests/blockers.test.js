#!/usr/bin/env node
/*
 * Blocker tasks, blocked_by between tasks, the alerts worked out from the cards, the project view of boot, and the
 * settings that were retired on 2 Dec 2026.
 *
 *   - a blocker is a task titled "Blocker: waiting on <who/what> for <task>"; there is no blocker command or card
 *   - blocked_by on a task names any H-ref task; a closed or missing one is warned
 *   - alerts list Blocker tasks open over 7 days and events under 10 days out whose prep is not complete
 *   - bin/harold boot --project <name> prints that project only; plain boot stays the full view
 *   - HAROLD_BRIEF_TIME, HAROLD_CHECKS, the roster, the schedule file and the trigger log are gone
 *
 * Each test builds a small workspace from this repository's own machinery, with HOME pointed at an empty directory.
 *
 *   node --test tools/tests/blockers.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = (() => { let d = __dirname; while (!fs.existsSync(path.join(d, 'bin', 'harold-layout.json')) && path.dirname(d) !== d) d = path.dirname(d); return d; })();
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION', 'HAROLD_JOB'];
const NOW = '2026-11-18T09:00:00';   // wall-clock time in HAROLD_TZ: today is 2026-11-18
function run(w, args, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  Object.keys(clean).filter(k => k.startsWith('HAROLD_PATH_')).forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'UTC', HAROLD_NOW: NOW, ...env },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const put = (w, rel, text) => { const f = path.join(w.ws, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const copy = (rel, w) => { const src = path.join(REPO, rel); if (fs.existsSync(src)) fs.cpSync(src, path.join(w.ws, rel), { recursive: true, filter: s => !/(^|\/)(search\.db|node_modules|\.git)$/.test(s) }); };

const PROJECTS = `# Project map

## Alpha Launch
- folder: projects/Alpha
- card: projects/Alpha/Alpha.md
- status: active
- type: venture
- aliases: Alpha, the launch

## Beta Studio
- folder: projects/Beta
- status: active
- type: venture
- aliases: Beta
`;
const ALPHA = `---
tags: [project]
status: active
folder: projects/Alpha
last_updated: 2026-11-17
manager: session_alpha
---

# Alpha Launch

## Goal

Launch it.

## Current Status

_Updated 2026-11-17 by the manager_

- **Where it stands:** CURRENT-STATUS-MARKER going well, talking to [[Cold Carl]] and [[Fresh Fay]].
- **Next step:** ship.

## Details

DETAILS-MARKER
`;
const person = (name, warmth, last) => `---\ntags: [person]\nstatus: active\nwarmth: ${warmth}\nlast_contact: ${last}\n---\n# ${name}\n`;
const T = (id, title, o = {}) => `---\ntags: [task]\nid: ${id}\ntitle: ${title}\nproject: ${o.project || 'Alpha Launch'}\ndue: ${o.due || ''}\nurgency: medium\nstatus: ${o.status || 'open'}\npeople: ${o.people || ''}\ncreated: ${o.created || '2026-11-18'}\ncompleted:\nblocked_by: ${o.blocked_by || ''}\n---\n# ${title}\n`;

function workspace(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-blk-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(ws); fs.mkdirSync(home);
  const w = { dir, ws, home, g: (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' }) };
  for (const rel of ['bin', 'roles', 'playbooks', 'formats', 'AGENTS.md', 'CLAUDE.md', 'office/settings', 'office/fixes.md', 'tools/jobs', 'tools/upstream.json', 'tools/update-manifest.txt']) copy(rel, w);
  put(w, 'office/projects.md', PROJECTS);
  put(w, 'projects/Alpha/Alpha.md', ALPHA);
  put(w, 'projects/Beta/Beta.md', '---\ntags: [project]\nstatus: active\nmanager:\n---\n# Beta Studio\n\nBETA-MARKER\n');
  put(w, 'people/Cold Carl.md', person('Cold Carl', 'Hot', '2026-09-01'));
  put(w, 'people/Fresh Fay.md', person('Fresh Fay', 'Hot', '2026-11-17'));
  put(w, 'people/Other Olly.md', person('Other Olly', 'Hot', '2026-01-01'));
  put(w, 'people/No Warmth Walt.md', person('No Warmth Walt', '', '2026-01-01'));
  put(w, 'daily/2026-11-17-start.md', '---\ntags: [daily]\ndate: 2026-11-17\nproject: Alpha Launch\n---\n\n# Start\n');
  for (const [rel, text] of Object.entries(extra)) put(w, rel, text);
  w.g('init', '-q', '-b', 'main'); w.g('config', 'user.email', 'test@example.com'); w.g('config', 'user.name', 'Test');
  w.g('add', '-A'); w.g('commit', '-qm', 'init');
  return w;
}

test('a Blocker task older than 7 days is an alert and shows in boot; a young one only in the open list', () => {
  const w = workspace({
    'tasks/Blocker old.md': T('H-1', 'Blocker: waiting on Sam for the logo', { created: '2026-11-05' }),
    'tasks/Blocker new.md': T('H-2', 'Blocker: waiting on Kim for the copy', { created: '2026-11-16' }),
    'tasks/Ship.md': T('H-3', 'Ship the logo', { blocked_by: 'H-1' }),
  });
  const al = JSON.parse(run(w, ['alerts', '--json']).out);
  const b = al.alerts.filter(a => a.kind === 'blocker');
  assert.deepStrictEqual(b.map(a => [a.ref, a.days, a.waiting_on]), [['H-1', 13, 'Sam for the logo'.replace(/ for .*/, '')]]);
  const boot = run(w, ['boot'], { HAROLD_SESSION_ID: 'blk-1' });
  assert.strictEqual(boot.code, 0, boot.out);
  assert.match(boot.out, /## Open Blocker tasks \(2\)\n- H-1 \(13d\) Blocker: waiting on Sam for the logo/);
  assert.match(boot.out, /Blocker tasks open over 7 days \(1\)\n- H-1 \(13d, since 2026-11-05\)/);
  assert.doesNotMatch(boot.out, /## Scheduled work|file trigger/);
  assert.doesNotMatch(run(w, ['check']).out, /WARN.*blocked_by/);
});

test('there is no blocker command and no B-n handling', () => {
  const w = workspace();
  const r = run(w, ['blocker', 'list']);
  assert.notStrictEqual(r.code, 0);
  assert.doesNotMatch(r.out, /blocker cards|B-\d/);
  assert.ok(!fs.existsSync(path.join(w.ws, 'blockers')));
});

test('blocked_by takes any H-ref; a missing or closed blocking task is warned; create and update set it', () => {
  const w = workspace({
    'tasks/Blocker.md': T('H-1', 'Blocker: waiting on Sam for the logo'),
    'tasks/Plain.md': T('H-2', 'Plain task'),
  });
  assert.strictEqual(run(w, ['task', 'create', 'Ship logo', '--project', 'Alpha', '--blocked-by', 'H-1']).code, 0);
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks/Ship logo.md'), 'utf8'), /^blocked_by: H-1$/m);
  assert.strictEqual(run(w, ['task', 'update', 'H-2', '--blocked-by', 'H-3']).code, 0);   // H-3 is the task just created
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks/Plain.md'), 'utf8'), /^blocked_by: H-3$/m);
  const self = run(w, ['task', 'update', 'H-2', '--blocked-by', 'H-2']);
  assert.strictEqual(self.code, 2); assert.match(self.out, /cannot be blocked by itself/);
  assert.strictEqual(run(w, ['task', 'update', 'H-2', '--blocked-by', 'H-99']).code, 2);
  assert.doesNotMatch(run(w, ['check']).out, /WARN.*blocked_by/);
  // the blocker is cleared: every task it held up is warned until blocked_by is cleared
  assert.strictEqual(run(w, ['task', 'done', 'H-1']).code, 0);
  assert.match(run(w, ['check']).out, /H-3 says blocked_by H-1, which is done: clear blocked_by on the task/);
  assert.strictEqual(run(w, ['task', 'update', 'H-3', '--blocked-by', 'none']).code, 0);
  assert.doesNotMatch(run(w, ['check']).out, /WARN.*blocked_by/);
  assert.strictEqual(run(w, ['task', 'update', 'H-2', '--blocked-by', 'H-1']).code, 2);   // a closed task blocks nothing
  put(w, 'tasks/Ghost.md', T('H-9', 'Ghost', { blocked_by: 'H-77' }));
  assert.match(run(w, ['check']).out, /H-9 says blocked_by H-77, which is not a task card/);
});

test('an event under 10 days out with prep not complete is an alert', () => {
  const w = workspace({
    'office/events.md': '# Events\n\n## Upcoming Events\n\n| Event | Dates | Where | Who | Prep | Notes | Link |\n|---|---|---|---|---|---|---|\n| Big Expo | 2026-11-24 | NYC | me | not started | x | y |\n| Far Expo | 2026-12-30 | NYC | me | not started | x | y |\n| Done Expo | 2026-11-20 | NYC | me | complete | x | y |\n',
  });
  const al = JSON.parse(run(w, ['alerts', '--json'], { HAROLD_PATH_EVENTS: 'office/events.md' }).out);
  assert.deepStrictEqual(al.alerts.filter(a => a.kind === 'event').map(a => [a.title, a.days_out]), [['Big Expo', 6]]);
});

test('boot --project prints that project only: Current Status, its tasks, open questions, cold contacts; plain boot stays full', () => {
  const w = workspace({
    'tasks/A1.md': T('H-1', 'Alpha work', { people: '[[Cold Carl]]' }),
    'tasks/A2.md': T('H-2', 'Blocker: waiting on Sam for Alpha work', { created: '2026-11-01' }),
    'tasks/A3.md': T('H-3', '[question] Which logo?'),
    'tasks/B1.md': T('H-4', 'Beta work', { project: 'Beta Studio' }),
    'tasks/A4.md': T('H-5', 'Alpha done', { status: 'done' }),
  });
  const b = run(w, ['boot', '--project', 'Alpha'], { HAROLD_SESSION_ID: 'proj-1' });
  assert.strictEqual(b.code, 0, b.out);
  assert.match(b.out, /# HAROLD BOOTED/);
  assert.match(b.out, /Your role: the Chief of Staff follows/);
  assert.match(b.out, /## Project view: Alpha Launch/);
  assert.match(b.out, /### Page: projects\/Alpha\/Alpha\.md \(manager session_alpha\)/);
  assert.match(b.out, /CURRENT-STATUS-MARKER/);
  assert.doesNotMatch(b.out, /DETAILS-MARKER/, 'only Current Status when the page has one');
  assert.match(b.out, /### Open tasks \(2\)[\s\S]*- H-1 [^\n]*Alpha work[\s\S]*- H-2 [^\n]*Blocker: waiting on Sam/);
  assert.doesNotMatch(b.out, /Beta work|Alpha done/);
  assert.match(b.out, /### Open questions \(1\)\n- H-3 Which logo\?/);
  assert.match(b.out, /### Contacts gone cold \(1\)\n- Cold Carl \[Hot\]/);
  assert.doesNotMatch(b.out.split('### Contacts gone cold')[1], /Fresh Fay|Other Olly/, 'only linked contacts that have gone cold');
  assert.doesNotMatch(b.out, /## Projects:|## Alerts|## Gone cold|Morning brief/, 'none of the full view');
  assert.ok(b.out.length < 9000, `${b.out.length} chars`);
  // a second boot right after still prints (the project view is never swallowed by the already-booted line)
  assert.match(run(w, ['boot', '--project', 'Alpha'], { HAROLD_SESSION_ID: 'proj-1' }).out, /## Project view: Alpha Launch/);
  const full = run(w, ['boot'], { HAROLD_SESSION_ID: 'proj-full' });
  assert.match(full.out, /## Projects:/);
  assert.match(full.out, /## Alerts/);
  assert.match(full.out, /## Gone cold/);
  assert.doesNotMatch(full.out, /## Project view/);
});

test('boot --project: a page with no Current Status gives its first lines; a manager-less page has no manager note; unknown names refuse', () => {
  const w = workspace();
  const b = run(w, ['boot', '--project', 'Beta Studio'], { HAROLD_SESSION_ID: 'proj-2' });
  assert.match(b.out, /### Page: projects\/Beta\/Beta\.md\n/);
  assert.match(b.out, /BETA-MARKER/);
  const none = run(w, ['boot', '--project', 'Nonexistent Thing'], { HAROLD_SESSION_ID: 'proj-3' });
  assert.strictEqual(none.code, 1);
  assert.match(none.out, /no project matches/);
});

test('people with no warmth are not tracked as gone cold', () => {
  const w = workspace();
  const j = JSON.parse(run(w, ['cold', '--json']).out);
  assert.deepStrictEqual(j.people.map(p => p.name).sort(), ['Cold Carl', 'Other Olly']);
});

test('retired settings: no brief time, no site check, no roster, schedule file, trigger log or blockers home', () => {
  const s = fs.readFileSync(path.join(REPO, 'office/settings'), 'utf8');
  for (const k of ['HAROLD_BRIEF_TIME', 'HAROLD_CHECKS', 'HAROLD_NO_CADENCE_TYPES', 'HAROLD_PATH_ROSTER', 'HAROLD_PATH_SCHEDULED_WORK', 'HAROLD_PATH_TRIGGER_LOG', 'HAROLD_PATH_BLOCKERS'])
    assert.doesNotMatch(s, new RegExp(`^${k}=`, 'm'), k);
  assert.doesNotMatch(s, /^HAROLD_SHARED_HOMES=.*blockers/m);
  for (const f of ['office/team.md', 'office/schedule.md', 'bin/harold-site-qa', 'blockers']) assert.ok(!fs.existsSync(path.join(REPO, f)), `${f} is retired`);
  const w = workspace();
  const st = run(w, ['brief', 'status']);
  assert.match(st.out, /The morning brief runs on its schedule/);
  assert.doesNotMatch(st.out, /HAROLD_BRIEF_TIME|due at \d\d:\d\d/);
  const boot = run(w, ['boot'], { HAROLD_SESSION_ID: 'ret-1' });
  assert.doesNotMatch(boot.out, /No daily note in \d+ days|## Scheduled work|roster/i);
  const f = run(w, ['file', 'trigger', 'x', 'ran', 'y']);
  assert.strictEqual(f.code, 2);
});
