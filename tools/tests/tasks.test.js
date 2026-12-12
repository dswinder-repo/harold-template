#!/usr/bin/env node
/*
 * Tests for Harold's task list as cards: bin/harold task list|create|start|done|cancel|reopen|update|conflicts read and
 * write one card per task in tasks/ (frontmatter `id: H-n`), boot's Tasks section comes from the cards, and close
 * warns about open cards with no project (or one that is not in the project map).
 *
 *   node --test tools/tests/tasks.test.js
 *
 * Each workspace is a throwaway copy of this repository (its own git repo), HOME an empty directory.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { SRC } = require('./fixture');
if (!SRC) return;   // the starter commit is not in this clone: skipped, with the reason (tools/tests/fixture.js)
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

const NOW = '2026-11-18T09:00:00'; // wall-clock time in HAROLD_TZ: today is 2026-11-18
const PROJECTS = `# Harold Project Map

---

## Alpha Launch
- folder: projects
- status: active
- type: workstream
- aliases: alpha, the launch
- keywords: rollout

## Beta Studio
- folder: projects
- status: active
- type: workstream
- aliases: beta
- keywords: studio
`;

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-tasks-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  fs.writeFileSync(path.join(ws, 'office/projects.md'), PROJECTS);
  fs.rmSync(path.join(ws, 'tasks'), { recursive: true, force: true });
  fs.mkdirSync(path.join(ws, 'tasks'));
  fs.writeFileSync(path.join(ws, 'people/Jane Doe.md'), '---\ntags: [person]\ntype: partner\nlabels: []\nwarmth: Warm\nstatus: active\nlast_updated: 2026-11-01\n---\n# Jane Doe\n\n## Timeline\n\n## Related\n');
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
  g('add', '-A'); g('commit', '-qm', 'init');
  return { dir, ws, home, g };
}
const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION'];
function run(w, args, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'America/New_York', HAROLD_NOW: NOW, ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', all: (r.stdout || '') + (r.stderr || '') };
}
const card = (w, ref) => {
  const dir = path.join(w.ws, 'tasks');
  const f = fs.readdirSync(dir).find(x => new RegExp(`^id: ${ref}$`, 'm').test(fs.readFileSync(path.join(dir, x), 'utf8')));
  return f ? { file: f, text: fs.readFileSync(path.join(dir, f), 'utf8') } : null;
};
const put = (w, name, fm, body = 'Do it.') => fs.writeFileSync(path.join(w.ws, 'tasks', `${name}.md`), `---\ntags: [task]\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n# ${fm.title}\n\n${body}\n`);
const T = (id, title, o = {}) => ({ id, title, project: 'Alpha Launch', due: '', urgency: 'medium', status: 'open', people: '', source: '', created: '2026-11-01', completed: '', ...o });

test('create, list, start, update, done, cancel and reopen edit the card; the project is stored by its canonical name', () => {
  const w = workspace();
  const c = run(w, ['task', 'create', 'Send the deck', '--project', 'the launch', '--due', '2026-11-20', '--priority', 'high', '--contact', 'Jane Doe', '--desc', 'To Jane, by Friday.']);
  assert.strictEqual(c.code, 0, c.all);
  assert.match(c.out, /created H-1 "Send the deck" \(Alpha Launch, due 2026-11-20, high\)/);
  let t = card(w, 'H-1');
  assert.ok(t, 'a card with id H-1 exists in tasks/');
  assert.match(t.text, /^project: Alpha Launch$/m);
  assert.match(t.text, /^urgency: high$/m);
  assert.match(t.text, /^people: \[\[Jane Doe\]\]$/m);
  assert.match(t.text, /^created: 2026-11-18$/m);
  assert.match(t.text, /# Send the deck\n\nTo Jane, by Friday\./);
  assert.match(run(w, ['task', 'create', 'Second one']).out, /created H-2 /, 'the next free ref');
  assert.match(run(w, ['task', 'start', 'H-1']).out, /H-1 "Send the deck" → in progress/);
  assert.match(card(w, 'H-1').text, /^status: in progress$/m);
  const u = run(w, ['task', 'update', 'h-1', '--due', '2026-11-25', '--priority', 'low', '--project', 'beta', '--title', 'Send the new deck', '--desc', 'Revised.']);
  assert.strictEqual(u.code, 0, u.all);
  assert.match(u.out, /updated H-1 "Send the new deck" \[in progress, due 2026-11-25, Beta Studio\]/);
  t = card(w, 'H-1').text;
  assert.match(t, /^due: 2026-11-25$/m); assert.match(t, /^urgency: low$/m); assert.match(t, /^title: Send the new deck$/m); assert.match(t, /# Send the new deck\n\nRevised\.\n$/);
  run(w, ['task', 'update', 'H-1', '--due', 'none']);
  assert.match(card(w, 'H-1').text, /^due:$/m);
  run(w, ['task', 'done', 'H-1']);
  t = card(w, 'H-1').text;
  assert.match(t, /^status: done$/m); assert.match(t, /^completed: 2026-11-18$/m);
  run(w, ['task', 'reopen', 'H-1']);
  t = card(w, 'H-1').text;
  assert.match(t, /^status: open$/m); assert.match(t, /^completed:$/m);
  run(w, ['task', 'cancel', 'H-2']);
  assert.match(card(w, 'H-2').text, /^status: cancelled$/m);
  assert.strictEqual(run(w, ['task', 'done', 'H-99']).code, 2);
  assert.strictEqual(run(w, ['task', 'update', 'H-1']).code, 2, 'nothing to update');
  assert.match(run(w, ['task', 'conflicts']).out, /No conflicts/);
});

test('create refuses an unknown project (with close matches), a secret, a bad date, a bad priority and an unknown contact; a duplicate returns the existing task', () => {
  const w = workspace();
  const bad = run(w, ['task', 'create', 'X', '--project', 'Zeta']);
  assert.strictEqual(bad.code, 2); assert.match(bad.err, /no project matches "Zeta"/);
  assert.strictEqual(run(w, ['task', 'create', 'Use key sk-ant-api03-abcdefghijklmnopqrstuvwxyz']).code, 2);
  assert.strictEqual(run(w, ['task', 'create', 'X', '--due', '2026-02-31']).code, 2);
  assert.strictEqual(run(w, ['task', 'create', 'X', '--priority', 'urgent']).code, 2);
  assert.strictEqual(run(w, ['task', 'create', 'X', '--contact', 'Nobody At All']).code, 2);
  assert.strictEqual(fs.readdirSync(path.join(w.ws, 'tasks')).length, 0, 'nothing was written');
  assert.match(run(w, ['task', 'create', 'Same title', '--project', 'alpha']).out, /created H-1/);
  assert.match(run(w, ['task', 'create', 'Same title', '--project', 'alpha']).out, /H-1 already open/);
  assert.strictEqual(fs.readdirSync(path.join(w.ws, 'tasks')).length, 1);
  assert.match(run(w, ['task', 'create', 'Global thing', '--project', 'global']).out, /created H-2 .*\n?/);
  assert.match(card(w, 'H-2').text, /^project: global$/m);
});

test('list groups by due date in HAROLD_TZ, shows the contact, filters by project, and --all adds the closed ones', () => {
  const w = workspace();
  put(w, 'a', T('H-1', 'Overdue thing', { due: '2026-11-10', people: '[[Jane Doe]]' }));
  put(w, 'b', T('H-2', 'Today thing', { due: '2026-11-18', project: 'Beta Studio', urgency: 'high' }));
  put(w, 'c', T('H-3', 'This week thing', { due: '2026-11-22' }));
  put(w, 'd', T('H-4', 'Working on it', { status: 'in progress' }));
  put(w, 'e', T('H-5', 'Someday'));
  put(w, 'f', T('H-6', 'Finished', { status: 'done', completed: '2026-11-15' }));
  const j = JSON.parse(run(w, ['task', 'list', '--json']).out);
  assert.strictEqual(j.source, 'cards'); assert.strictEqual(j.total, 5);
  assert.deepStrictEqual(j.counts, { 'Overdue': 1, 'Due today': 1, 'Due this week': 1, 'In progress': 1, 'Later or undated': 1 });
  assert.strictEqual(j.groups['Overdue'][0].contact, 'Jane Doe');
  const txt = run(w, ['task', 'list']).out;
  assert.match(txt, /### Overdue \(1\)[\s\S]*H-1 \| Overdue thing \| Alpha Launch \| Jane Doe \| open \| 2026-11-10/);
  assert.doesNotMatch(txt, /Finished/);
  const p = JSON.parse(run(w, ['task', 'list', '--project', 'beta', '--json']).out);
  assert.strictEqual(p.total, 1); assert.strictEqual(p.groups['Due today'][0].ref, 'H-2');
  const all = JSON.parse(run(w, ['task', 'list', '--all', '--json']).out);
  assert.deepStrictEqual(all.closed.map(t => t.ref), ['H-6']);
});

test('boot prints a Tasks section from the cards (counts, overdue and due-today rows), and none of it reads tasks/All tasks.md', () => {
  const w = workspace();
  put(w, 'a', T('H-1', 'Overdue thing', { due: '2026-11-10' }));
  put(w, 'b', T('H-2', 'Today thing', { due: '2026-11-18' }));
  put(w, 'c', T('H-3', 'Later thing'));
  fs.writeFileSync(path.join(w.ws, 'tasks/All tasks.md'), '# stale snapshot\n\n- **H-77** · Ghost · Alpha Launch\n');
  const boot = run(w, ['boot', '--full']);
  assert.strictEqual(boot.code, 0, boot.all);
  assert.match(boot.out, /## Tasks \(cards in tasks\/\) — 3 open/);
  assert.match(boot.out, /Overdue 1 · due today 1 · due this week 0 · in progress 0 · later or undated 1/);
  assert.match(boot.out, /- H-1 \[open, due 2026-11-10, medium\] Overdue thing \(Alpha Launch\)/);
  assert.match(boot.out, /- H-2 \[open, due 2026-11-18, medium\] Today thing/);
  assert.doesNotMatch(boot.out, /Ghost|H-77/);
});

test('`harold where` answers only on a clear match: a name or alias as a whole phrase; otherwise it lists candidates and exits 3', () => {
  const w = workspace();
  const proj = n => `\n## ${n[0]}\n- folder: projects\n- type: workstream\n- aliases: ${n[1]}\n- keywords: ${n[2]}\n`;
  fs.writeFileSync(path.join(w.ws, 'office/projects.md'), '# Harold Project Map\n\n---\n' + [
    ['Mobile App', 'the hosted app', 'product'], ['Web Dashboard', 'dash', 'web app, app'],
    ['Harbor Partnership', 'harbor', 'investment, memo, partnership'], ['Puzzle Game', 'the puzzle game', 'riddle, game'],
    ['Garden Studio', 'Garden, GS', 'athens'],
  ].map(proj).join(''));
  for (const q of ['app', 'investment memo', 'Riddle']) {
    const r = run(w, ['where', q]);
    assert.strictEqual(r.code, 3, `${q}: ${r.out}`);
    assert.match(r.out, new RegExp(`no clear match for "${q.toLowerCase()}"; closest: `));
    const j = JSON.parse(run(w, ['where', q, '--json']).out);
    assert.strictEqual(j.confident, false); assert.strictEqual(j.project, null); assert.ok(j.candidates.length >= 1);
  }
  const ok = run(w, ['where', 'Garden']);
  assert.strictEqual(ok.code, 0, ok.out);
  assert.match(ok.out, /^Garden Studio/);
  const j = JSON.parse(run(w, ['where', 'garden', '--json']).out);
  assert.strictEqual(j.confident, true); assert.strictEqual(j.project, 'Garden Studio'); assert.ok(j.candidates.includes('Garden Studio'));
  assert.strictEqual(run(w, ['where', 'zzzz qqqq']).code, 1);
});

test('the project is resolved as `harold where` does; a tie is refused and both are listed', () => {
  const w = workspace();
  assert.match(run(w, ['where', 'the launch']).out, /^Alpha Launch/);
  assert.match(run(w, ['task', 'create', 'Launch task', '--project', 'the launch']).out, /created H-1/);
  assert.match(card(w, 'H-1').text, /^project: Alpha Launch$/m, 'the canonical name is stored');
  fs.appendFileSync(path.join(w.ws, 'office/projects.md'), '\n## Alpha Labs\n- folder: projects\n- status: active\n- type: workstream\n- aliases: alpha\n- keywords: lab\n');
  const amb = run(w, ['task', 'create', 'Ambiguous', '--project', 'alpha']);
  assert.strictEqual(amb.code, 2, amb.all);
  assert.match(amb.err, /more than one fits equally.*Alpha (Launch|Labs); Alpha (Launch|Labs)/);
  assert.match(run(w, ['task', 'create', 'Exact', '--project', 'alpha labs']).out, /created H-2/, 'an exact name settles it');
});

test('boot lists open tasks with no project, and shows nothing when every task has one', () => {
  const w = workspace();
  put(w, 'a', T('H-7', 'Tied'));
  put(w, 'b', T('H-9', 'Loose one', { project: '' }));
  put(w, 'c', T('H-12', 'Loose two', { project: '', due: '2026-12-01', urgency: 'high' }));
  put(w, 'd', T('H-13', 'Loose but done', { project: '', status: 'done', completed: '2026-11-01' }));
  const boot = run(w, ['boot', '--full']);
  assert.strictEqual(boot.code, 0, boot.all);
  assert.match(boot.out, /Tasks with no project \([^)]*\): H-9, H-12\n/);
  assert.doesNotMatch(boot.out, /no project[^\n]*H-7/);
  const w2 = workspace();
  put(w2, 'a', T('H-7', 'Tied')); put(w2, 'b', T('H-8', 'Global one', { project: 'global' }));
  const ok = run(w2, ['boot', '--full']);
  assert.doesNotMatch(ok.out, /Tasks with no project/);
});

test('close warns about open task cards with no project, or a project missing from the map, and does not block', () => {
  const w = workspace();
  run(w, ['boot', '--full']);
  put(w, 'a', T('H-9', 'Loose one', { project: '' }));
  put(w, 'b', T('H-7', 'Tied'));
  put(w, 'c', T('H-8', 'Stray', { project: 'Nonexistent Venture' }));
  put(w, 'd', T('H-10', 'Global', { project: 'global' }));
  const c = run(w, ['close']);
  assert.match(c.all, /Tasks with no project \([^)]*\): H-9\b/);
  assert.doesNotMatch(c.all, /H-9[^\n]*H-7/);
  assert.match(c.all, /not in office\/projects\.md[^\n]*H-8 \(Nonexistent Venture\)/);
  assert.doesNotMatch(c.all, /H-10/);
  fs.rmSync(path.join(w.ws, 'tasks/a.md')); fs.rmSync(path.join(w.ws, 'tasks/c.md'));
  const ok = run(w, ['close']);
  assert.doesNotMatch(ok.all, /Tasks with no project|not in office\/projects/);
});

test('there is no replay or queue command, and the help does not mention them', () => {
  const w = workspace();
  assert.strictEqual(run(w, ['replay']).code, 2);
  assert.strictEqual(run(w, ['queue']).code, 2);
  const help = run(w, ['help']).out;
  assert.doesNotMatch(help, /replay|queue|database/i);
  assert.match(help, /cold \[--json\]/);
});

// ── duplicate task ids: two sessions picked the same next id from their own stale copies ──
// A bare origin and two clones of the workspace (A and B), each with its own HOME. No network.
function twoClones() {
  const w = workspace();
  const bare = path.join(w.dir, 'origin.git');
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
  fs.writeFileSync(path.join(w.ws, 'tasks/.gitkeep'), ''); w.g('add', '-A'); w.g('commit', '-qm', 'tasks dir');
  w.g('branch', '-M', 'main'); w.g('remote', 'add', 'origin', bare); w.g('push', '-q', '-u', 'origin', 'main');
  const mk = name => {
    const ws = path.join(w.dir, name), home = path.join(w.dir, `home-${name}`);
    fs.mkdirSync(home);
    spawnSync('git', ['clone', '-q', bare, ws]);
    const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
    g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
    return { dir: w.dir, ws, home, g };
  };
  return { a: mk('a'), b: mk('b'), bare };
}
const saveAndPush = (c, msg) => { c.g('add', '-A'); c.g('commit', '-qm', msg); return c.g('push', '-q', 'origin', 'main'); };

test('check fails on two cards with one task id and names both files; boot still runs and shows it', () => {
  const w = workspace();
  put(w, 'First card', T('H-5', 'First card'));
  put(w, 'Second card', T('H-5', 'Second card'));
  const c = run(w, ['check']);
  assert.strictEqual(c.code, 1, c.all);
  assert.match(c.out, /FAIL\s+duplicate task id H-5: /);
  assert.ok(c.out.includes('First card.md') && c.out.includes('Second card.md'));
  const b = run(w, ['boot']);
  assert.doesNotMatch(b.all, /BOOT REFUSED/);
  assert.match(b.all, /duplicate task id H-5/);
  fs.rmSync(path.join(w.ws, 'tasks/Second card.md'));
  assert.strictEqual(run(w, ['check']).code, 0);
});

test('task create pulls first, so a clone with a stale copy takes the id after the latest one', () => {
  const { a, b } = twoClones();
  const ca = run(a, ['task', 'create', 'From clone A', '--project', 'global']);
  assert.match(ca.out, /created H-1 /, ca.all);
  assert.strictEqual(saveAndPush(a, 'A adds H-1').status, 0);
  assert.ok(!card(b, 'H-1'), "B has not seen A's card yet");
  const cb = run(b, ['task', 'create', 'From clone B', '--project', 'global']);
  assert.match(cb.out, /created H-2 /, cb.all);
  assert.ok(card(b, 'H-1') && card(b, 'H-2'));
});

test('task create without a remote or upstream still works (the pull is skipped quietly)', () => {
  const w = workspace();
  put(w, 'x', T('H-3', 'Existing'));
  assert.match(run(w, ['task', 'create', 'Next', '--project', 'global']).out, /created H-4 /);
});

test('a task id kept in archive/tasks is never reused', () => {
  const w = workspace();
  const arch = JSON.parse(run(w, ['layout', '--json']).out).rows.find(r => r.key === 'archive').path;
  fs.mkdirSync(path.join(w.ws, arch, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(w.ws, arch, 'tasks/Old.md'), `---\ntags: [task]\nid: H-9\ntitle: Old\nstatus: done\n---\n# Old\n`);
  assert.match(run(w, ['task', 'create', 'New', '--project', 'global']).out, /created H-10 /);
});

test('close renumbers the card this session added when another clone already pushed the same id, and says so', () => {
  const { a, b, bare } = twoClones();
  put(a, 'From clone A', T('H-1', 'From clone A', { project: 'global' }));
  assert.strictEqual(saveAndPush(a, 'A adds H-1').status, 0);
  // B was stale: it wrote its own H-1 (and a card blocked by it) without seeing A's.
  run(b, ['boot']);
  put(b, 'From clone B', T('H-1', 'From clone B', { project: 'global' }));
  put(b, 'Held up', T('H-2', 'Held up', { project: 'global', blocked_by: 'H-1' }));
  const c = run(b, ['close']);
  assert.match(c.all, /task id H-1 was already taken on origin\/main by "From clone A": renumbered this session's "From clone B" \(tasks\/From clone B\.md\) to H-3/, c.all);
  assert.match(fs.readFileSync(path.join(b.ws, 'tasks/From clone A.md'), 'utf8'), /^id: H-1$/m, 'the card that exists upstream is never renamed');
  assert.match(fs.readFileSync(path.join(b.ws, 'tasks/From clone B.md'), 'utf8'), /^id: H-3$/m);
  assert.match(fs.readFileSync(path.join(b.ws, 'tasks/Held up.md'), 'utf8'), /^blocked_by: H-3$/m, 'a new card that named the old id follows it');
  { const ck = run(b, ['check']); assert.doesNotMatch(ck.out, /duplicate task id/, ck.out); }
  const fresh = path.join(b.dir, 'fresh'); spawnSync('git', ['clone', '-q', bare, fresh]);
  const ids = fs.readdirSync(path.join(fresh, 'tasks')).filter(f => f.endsWith('.md')).map(f => (fs.readFileSync(path.join(fresh, 'tasks', f), 'utf8').match(/^id: (H-\d+)$/m) || [])[1]).sort();
  assert.deepStrictEqual(ids, ['H-1', 'H-2', 'H-3'], 'it was pushed');
});

test('close reports a duplicate it cannot attribute instead of renaming anything', () => {
  const w = workspace();
  put(w, 'One', T('H-4', 'One'));
  put(w, 'Two', T('H-4', 'Two'));
  const c = run(w, ['close']);
  assert.match(c.all, /duplicate task id H-4: tasks\/(One|Two)\.md and tasks\/(One|Two)\.md; could not tell which one is newer/, c.all);
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks/One.md'), 'utf8'), /^id: H-4$/m);
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks/Two.md'), 'utf8'), /^id: H-4$/m);
});

test('task create warns, without failing, when tasks live in the operator\'s own task manager', () => {
  const w = workspace();
  const r = run(w, ['task', 'create', 'Send the deck'], { HAROLD_TASKS: 'Asana' });
  assert.strictEqual(r.code, 0);
  assert.match(r.err, /warning: HAROLD_TASKS says tasks live in Asana/);
  assert.match(r.out, /created H-1 /);
  const q = run(w, ['task', 'create', 'Another'], { HAROLD_TASKS: 'harold' });
  assert.doesNotMatch(q.err, /warning/);
});
