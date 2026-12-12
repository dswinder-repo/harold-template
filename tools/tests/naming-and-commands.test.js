#!/usr/bin/env node
/*
 * Naming, frontmatter, search, help, close and boot behaviour, each held by a test:
 *   - one naming rule for every name the code makes (contacts, tasks, daily notes), safe on Windows too
 *   - task titles quoted in frontmatter when YAML needs it; blocked_by where the task format puts it
 *   - an unreadable interaction date is refused, never a crash
 *   - close lists each changed file once
 *   - search covers tasks/ and labels format templates
 *   - --help and -h exit 0; the playbook-wiring program prints its usage
 *   - the close commit label keeps a short session id whole
 *   - a new person card's identity line carries the location
 *   - file daily puts a "## Playbook run" section at the end of the note
 *   - boot says when the clean-up audit is due and nothing else will run it
 *   - where, on an unknown project, says to file it whole
 *
 *   node --test tools/tests/naming-and-commands.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { SRC } = require('./fixture'); // this repository, or in a workspace the starter's content with its machinery (tools/tests/fixture.js)
if (!SRC) return;   // the starter commit is not in this clone: skipped, with the reason (tools/tests/fixture.js)
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION', 'HAROLD_JOB', 'HAROLD_TASKS', 'HAROLD_CONTACTS'];
function run(w, args, env = {}, bin = 'bin/harold') {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  Object.keys(clean).filter(k => k.startsWith('HAROLD_PATH_')).forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, bin), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'UTC', ...env },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const put = (w, rel, text) => { const f = path.join(w.ws, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const read = (w, rel) => fs.readFileSync(path.join(w.ws, rel), 'utf8');

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-reaudit-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  put({ ws }, 'office/projects.md', '# Project map\n\n## Atlas\n- folder: projects/Atlas\n- card: projects/Atlas/Atlas.md\n- type: venture\n');
  put({ ws }, 'projects/Atlas/Atlas.md', '---\ntags: [project]\ntype: venture\nfolder: projects/Atlas\n---\n\n# Atlas\n');
  const w = { dir, ws, home, g: (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' }) };
  w.g('init', '-q', '-b', 'main'); w.g('config', 'user.email', 'test@example.com'); w.g('config', 'user.name', 'Test');
  w.g('add', '-A'); w.g('commit', '-qm', 'init');
  w.today = JSON.parse(run(w, ['check', '--json']).out).today.iso;
  return w;
}
const crm = (w, contact, action, payload = {}, extra = {}) => run(w, ['file', 'contact', JSON.stringify({ contact, action, payload, ...extra })]);

test('one naming rule: contact, task and daily names are made safe on every system, and a card is found again by its written name', () => {
  const w = workspace();
  assert.strictEqual(crm(w, 'Acme: Europe', 'upsert_contact', {}, { kind: 'company' }).code, 0);
  assert.ok(fs.existsSync(path.join(w.ws, 'companies/Acme - Europe.md')), 'colon-space becomes " - "');
  assert.match(read(w, 'companies/Acme - Europe.md'), /^# Acme: Europe$/m, 'the card keeps the name as written');
  assert.strictEqual(crm(w, 'Acme: Europe', 'log_interaction', { subject: 'Call about the pilot' }, { kind: 'company' }).code, 0, 'found again by its written name');
  assert.strictEqual(crm(w, 'Dr. Ann O?Neil', 'upsert_contact').code, 0);
  assert.ok(fs.existsSync(path.join(w.ws, 'people/Dr. Ann O Neil.md')), 'characters Windows refuses become spaces');
  assert.strictEqual(crm(w, 'Con', 'upsert_contact').code, 0);
  assert.ok(fs.existsSync(path.join(w.ws, 'people/Con_.md')), 'a name Windows reserves is changed');
  assert.strictEqual(crm(w, 'Acme Inc.', 'upsert_contact', {}, { kind: 'company' }).code, 0);
  assert.ok(fs.existsSync(path.join(w.ws, 'companies/Acme Inc.md')), 'no trailing dot');
  assert.strictEqual(run(w, ['task', 'create', 'Draft the Q1 plan: budget & hiring', '--project', 'Atlas']).code, 0);
  assert.ok(fs.existsSync(path.join(w.ws, 'tasks/Draft the Q1 plan - budget & hiring.md')), 'a task title follows the same rule');
  assert.strictEqual(run(w, ['file', 'daily', 'Ops: Review', 'Checked things.']).code, 0);
  assert.ok(fs.existsSync(path.join(w.ws, `daily/${w.today} Ops - Review.md`)), 'and a daily note');
});

test('a task title YAML would misread is quoted, read back whole, and blocked_by sits before created', () => {
  const w = workspace();
  run(w, ['task', 'create', 'First thing', '--project', 'Atlas']);
  assert.strictEqual(run(w, ['task', 'create', 'Draft the Q1 plan: budget & hiring', '--project', 'Atlas', '--blocked-by', 'H-1']).code, 0);
  const t = read(w, 'tasks/Draft the Q1 plan - budget & hiring.md');
  assert.match(t, /^title: "Draft the Q1 plan: budget & hiring"$/m);
  assert.ok(t.indexOf('blocked_by:') < t.indexOf('created:') && t.indexOf('created:') < t.indexOf('completed:'), 'the task format\'s order');
  assert.match(run(w, ['task', 'list']).out, /Draft the Q1 plan: budget & hiring/, 'read back without the quotes');
  assert.strictEqual(run(w, ['task', 'update', 'H-2', '--title', 'Say "yes": then go']).code, 0);
  assert.ok(!fs.existsSync(path.join(w.ws, 'tasks/Draft the Q1 plan - budget & hiring.md')), 'a renamed task\'s card is renamed with it');
  assert.match(read(w, 'tasks/Say yes - then go.md'), /^title: "Say \\"yes\\": then go"$/m);
  assert.match(run(w, ['task', 'list']).out, /Say "yes": then go/);
  assert.strictEqual(run(w, ['task', 'update', 'H-1', '--blocked-by', 'H-2']).code, 0);
  const t1 = read(w, 'tasks/First thing.md');
  assert.ok(t1.indexOf('blocked_by:') < t1.indexOf('created:'), 'an added blocked_by also goes before created');
});

test('an unreadable interaction date is refused, not a crash', () => {
  const w = workspace();
  crm(w, 'Ana Ruiz', 'upsert_contact');
  const r = crm(w, 'Ana Ruiz', 'log_interaction', { subject: 'Coffee', occurred_at: 'garbage' });
  assert.match(r.out, /unreadable date "garbage"/);
  assert.doesNotMatch(r.out, /Invalid time value/);
});

test('a new person card\'s identity line carries the location when one is given', () => {
  const w = workspace();
  crm(w, 'Sam Lee', 'upsert_contact', { role: 'Partner', company: 'Acme Ventures', location: 'Nairobi' });
  assert.match(read(w, 'people/Sam Lee.md'), /^\*\*Partner\*\* at \[\[Acme Ventures\]\] · Nairobi$/m);
  crm(w, 'Kim Ode', 'upsert_contact', { location: 'Lagos' });
  assert.match(read(w, 'people/Kim Ode.md'), /^# Kim Ode\n\nLagos\n/m);
});

test('file daily puts a "## Playbook run" section at the end of the note, after the format\'s sections', () => {
  const w = workspace();
  run(w, ['file', 'daily', 'Setup', 'Set Harold up.']);
  run(w, ['file', 'daily', 'Setup', '## Playbook run: contacts\n\n- [x] Operator card made']);
  const t = read(w, `daily/${w.today} Setup.md`);
  assert.ok(t.indexOf('## Next') < t.indexOf('## Playbook run: contacts'), 'after Next');
  assert.ok(t.indexOf('Set Harold up.') < t.indexOf('## Contacts Touched'), 'ordinary text still goes in What Was Done');
});

test('search covers tasks and labels format templates', () => {
  const w = workspace();
  run(w, ['task', 'create', 'Draft the sitemap', '--project', 'Atlas']);
  const r = run(w, ['search', 'sitemap']);
  assert.match(r.out, /tasks\/Draft the sitemap\.md/);
  assert.match(run(w, ['search', 'Jane Doe']).out, /formats\/person\.md.*a format template/);
});

test('--help and -h exit 0; an unknown command still exits 2; the wiring program prints its usage', () => {
  const w = workspace();
  for (const a of ['--help', '-h', 'help']) assert.strictEqual(run(w, [a]).code, 0, a);
  assert.strictEqual(run(w, ['no-such-command']).code, 2);
  const u = run(w, ['--help'], {}, 'bin/harold-playbook-wiring.js');
  assert.strictEqual(u.code, 0); assert.match(u.out, /usage: .*\[check \| sync\]/);
  assert.strictEqual(run(w, ['bogus'], {}, 'bin/harold-playbook-wiring.js').code, 2);
  assert.match(run(w, ['brief', 'nonsense']).out, /brief start \[--force\] \[--ignore-time\]/);
  // The two helper programs too: --help prints their usage and exits 0; anything unknown still exits 2.
  const auth = run(w, ['--help'], {}, 'bin/harold-agent-auth');
  assert.strictEqual(auth.code, 0, auth.out); assert.match(auth.out, /^harold-agent-auth — /);
  assert.strictEqual(run(w, ['bogus'], {}, 'bin/harold-agent-auth').code, 2);
  for (const a of ['--help', '-h', 'help']) {
    const idx = spawnSync('python3', [path.join(w.ws, 'bin/harold-index'), a], { cwd: w.ws, encoding: 'utf8' });
    assert.strictEqual(idx.status, 0, a + idx.stderr); assert.match(idx.stdout, /^harold-index — /);
  }
  assert.strictEqual(spawnSync('python3', [path.join(w.ws, 'bin/harold-index'), 'bogus'], { cwd: w.ws, encoding: 'utf8' }).status, 2);
});

test('close lists each changed file once and labels its commit with the whole short session id', () => {
  const w = workspace();
  run(w, ['boot'], { HAROLD_SESSION_ID: 'terminal-23611' });
  fs.appendFileSync(path.join(w.ws, 'projects/Atlas/Atlas.md'), '\nMore.\n');
  const out = run(w, ['close'], { HAROLD_SESSION_ID: 'terminal-23611' }).out;
  const m = out.match(/Changed: ([^\n]*)/);
  if (m) assert.strictEqual(m[1].split('projects/Atlas/Atlas.md').length - 1, 1, 'listed once');
  assert.match(w.g('log', '-1', '--format=%s').stdout, /chore\(session\): terminal-23611 /);
});

test('boot says the clean-up audit is due on the 1st or 15th when cloud housekeeping is off, and not on other days or when it is on', () => {
  const w = workspace();
  const hk = 'tools/jobs/housekeeping.json';
  assert.match(run(w, ['boot'], { HAROLD_NOW: '2026-12-15T14:00:00Z', HAROLD_SESSION_ID: 'a1' }).out, /Clean-up audit due today \(the 15th\)/);
  assert.doesNotMatch(run(w, ['boot'], { HAROLD_NOW: '2026-12-16T14:00:00Z', HAROLD_SESSION_ID: 'a2' }).out, /audit due/);
  put(w, hk, JSON.stringify({ ...JSON.parse(read(w, hk)), cloud: true }));
  assert.doesNotMatch(run(w, ['boot'], { HAROLD_NOW: '2026-12-01T14:00:00Z', HAROLD_SESSION_ID: 'a3' }).out, /audit due/, 'not while the cloud job runs it');
});

test('where, on a project it cannot find, says to file the project whole', () => {
  const w = workspace();
  const r = run(w, ['where', 'Zebra Farm']);
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /file it whole \(its folder with all four parts, the office\/projects\.md entry, the project page, cross-links\), launch its manager and create the tasks already mentioned/);
});
