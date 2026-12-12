#!/usr/bin/env node
/*
 * Boot size and close pulling first (2026-11-24). A harness shows hook output to the model only up to a size limit
 * (Claude Code saves anything over about 10 KB to a file and shows a 2 KB preview), so boot keeps its printout under
 * HAROLD_HOOK_BUDGET, cutting its lowest-priority sections to a pointer line when it grows past it. Close pulls from origin
 * before it checks, so files the connector wrote during the turn count; its checks block exactly as before.
 *
 *   node --test tools/tests/boot-close.test.js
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

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION', 'HAROLD_HOOK_BUDGET'];
function run(w, args, input, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: input === undefined ? '' : (typeof input === 'string' ? input : JSON.stringify(input)),
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-bootclose-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
  g('add', '-A'); g('commit', '-qm', 'init');
  const w = { dir, ws, home };
  const chk = JSON.parse(run(w, ['check', '--json']).out);
  w.today = chk.today.iso;
  return w;
}
const json = r => { try { return JSON.parse(r.out); } catch (e) { throw new Error(`not JSON (exit ${r.code}): ${r.out.slice(0, 300)} ${r.err.slice(0, 300)}`); } };
const claude = (event, id, extra = {}) => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: event, permission_mode: 'default', ...extra });
const g = (w, ...a) => spawnSync('git', a, { cwd: w.ws, encoding: 'utf8' });
function daily(w) { fs.writeFileSync(path.join(w.ws, `daily/${w.today}-test.md`), `# ${w.today} test\n\nWhat changed: a test.\n`); }
function dirty(w) { fs.appendFileSync(path.join(w.ws, 'office/facts.md'), `\n- test fact ${Date.now()}\n`); }
const closeAs = (w, id, active = false) => run(w, ['close', '--via=claude'], claude('Stop', id, { stop_hook_active: active }));
const note = (fm, title = 'Test synthesis') => `---\n${fm}type: intel\n---\n# ${title}\n\nBody.\n`;
function bootFiled(w, id) { run(w, ['boot', '--via=claude'], claude('SessionStart', id, { source: 'startup' })); daily(w); }

// ── boot fits the hook output ──
test('boot fits under the 9,000-character hook budget on the example workspace, as a hook and in a terminal', () => {
  const w = workspace();
  const hook = run(w, ['boot', '--via=claude'], claude('SessionStart', 'sz-1', { source: 'startup' }));
  assert.strictEqual(hook.code, 0, hook.err);
  assert.ok(hook.out.length < 9000, `hook boot is ${hook.out.length} characters`);
  for (const must of [/# HAROLD BOOTED/, /Core files: all \d+ verified readable/, /Roles and playbooks: all \d+ verified readable/, /## Exit condition: filing/])
    assert.match(hook.out, must);
  assert.doesNotMatch(hook.out, /CONTEXT GATE|Session file|Always on, every operator message|README\.md now/);
  assert.ok(!fs.readdirSync(path.join(w.ws, 'office/logs/.sessions')).some(f => /\.context-\d+\.md$/.test(f)), 'no context parts are written');
  const term = run(w, ['boot'], undefined, { HAROLD_SESSION_ID: 'sz-2' });
  assert.ok(term.out.length < 9000, `terminal boot is ${term.out.length} characters`);
  assert.doesNotMatch(term.out, /CONTEXT GATE/);
});

test('over budget, boot cuts its lowest-priority sections to a pointer line, never the header or exit condition', () => {
  const w = workspace();
  for (let i = 1; i <= 7; i++) assert.strictEqual(run(w, ['task', 'create', `Overdue alert task ${i} ${'y'.repeat(60)}`, '--project', 'global', '--due', '2020-01-0' + i]).code, 0);
  const roomy = run(w, ['boot'], undefined, { HAROLD_SESSION_ID: 'cut-1', HAROLD_HOOK_BUDGET: '100000000' });
  assert.match(roomy.out, /## Alerts — worked out from the cards/);
  assert.match(roomy.out, /Tasks overdue or due within 2 days \(7\)/);
  assert.match(roomy.out, /- \.\.\. 2 more/, 'the first five of each group, then a count');
  assert.doesNotMatch(roomy.out, /Overdue alert task 7/, 'never the whole list');
  // Just under the full size: the lowest-priority section (the alerts) becomes its pointer, and no gate fires.
  const b = run(w, ['boot', '--via=claude'], claude('SessionStart', 'cut-2', { source: 'startup' }), { HAROLD_HOOK_BUDGET: String(roomy.out.length - 50) });
  assert.strictEqual(b.code, 0, b.err);
  assert.doesNotMatch(b.out, /CONTEXT GATE/);
  assert.match(b.out, /# HAROLD BOOTED/);
  assert.match(b.out, /## Exit condition: filing/);
  assert.match(b.out, /\(daily\/\d{4}-\d{2}-\d{2} <Session Name>\.md\) must exist/, 'the daily note is named as written, date first');
  assert.match(b.out, /^Alerts: .*bin\/harold alerts$/m, 'the alerts section became its pointer');
  assert.doesNotMatch(b.out, /## Alerts — worked out/, 'the full alerts section is gone, only its pointer remains');
});

test('maintenance warnings fold into one line in boot; check lists them; safety warnings stay in full', () => {
  const w = workspace();
  fs.appendFileSync(path.join(w.ws, 'AGENTS.md'), 'z'.repeat(40000));
  fs.appendFileSync(path.join(w.ws, 'office/settings'), '\nEXAMPLE_SERVICE_KEY="sb_' + 'secret_abcdefghijklmnop"\n');
  const b = run(w, ['boot']);
  assert.match(b.out, /\d+ maintenance warnings?, listed in full by: .*bin\/harold check/);
  assert.doesNotMatch(b.out, /over its \d+k budget/, 'the size budget is in check, not boot');
  assert.match(b.out, /## Warnings[\s\S]*office\/settings looks like it holds a credential/);
  const chk = run(w, ['check']);
  assert.match(chk.out, /WARN  AGENTS\.md is \d+k chars, over its/);
});

test('boot still refuses when no role or playbook can be found (it reads the folders, not an index)', () => {
  const w = workspace();
  fs.rmSync(path.join(w.ws, 'roles'), { recursive: true });
  fs.rmSync(path.join(w.ws, 'playbooks'), { recursive: true });
  const b = run(w, ['boot']);
  assert.strictEqual(b.code, 2, b.out);
  assert.match(b.out, /HAROLD BOOT REFUSED[\s\S]*no roles or playbooks found/);
});

// ── close pulls before it checks ──
function withRemote() {
  const w = workspace();
  const bare = path.join(w.dir, 'origin.git');
  spawnSync('git', ['init', '-q', '--bare', bare]);
  g(w, 'remote', 'add', 'origin', bare);
  g(w, 'branch', '-M', 'main');
  g(w, 'push', '-q', '-u', 'origin', 'main');
  const other = path.join(w.dir, 'other');
  spawnSync('git', ['clone', '-q', '-b', 'main', bare, other]);
  spawnSync('git', ['config', 'user.email', 'connector@example.com'], { cwd: other });
  spawnSync('git', ['config', 'user.name', 'Connector'], { cwd: other });
  // What the connector does: commit straight to origin during the turn.
  w.remoteWrite = (rel, text, mode = 'write') => {
    const p = path.join(other, rel); fs.mkdirSync(path.dirname(p), { recursive: true });
    spawnSync('git', ['pull', '-q'], { cwd: other });
    if (mode === 'prepend') fs.writeFileSync(p, text + fs.readFileSync(p, 'utf8')); else fs.writeFileSync(p, text);
    spawnSync('git', ['add', '-A'], { cwd: other }); spawnSync('git', ['commit', '-qm', `connector: ${rel}`], { cwd: other });
    return spawnSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: other, encoding: 'utf8' });
  };
  return w;
}

test('close pulls first: a daily note the connector pushed to origin during the turn counts, so close asks for nothing', () => {
  const w = withRemote();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'pull-1', { source: 'startup' }));
  dirty(w);
  assert.strictEqual(w.remoteWrite(`daily/${w.today}-from-connector.md`, `# ${w.today}\n\nFiled by harold_capture.\n`).status, 0);
  const r = run(w, ['close'], undefined, { HAROLD_SESSION_ID: 'pull-1' });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out, /pulled 1 file\(s\) from origin\/main before checking/);
  assert.doesNotMatch(r.out, /no daily note/, r.out);
  assert.match(r.out, /git: pushed \d+ commit/);
  assert.ok(fs.existsSync(path.join(w.ws, `daily/${w.today}-from-connector.md`)));
});

test('close pulls first, but never into a conflict: when origin changed a file this session also changed, the pull waits for the save', () => {
  const w = withRemote();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'pull-2', { source: 'startup' }));
  daily(w); dirty(w);
  assert.strictEqual(w.remoteWrite('office/facts.md', '- a fact the connector added\n', 'prepend').status, 0);
  const r = run(w, ['close'], undefined, { HAROLD_SESSION_ID: 'pull-2' });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out, /pull waits for the save: origin also changed office\/facts\.md/);
  assert.match(r.out, /git: pushed \d+ commit/, 'the save replays onto origin');
  const facts = fs.readFileSync(path.join(w.ws, 'office/facts.md'), 'utf8');
  assert.match(facts, /a fact the connector added/);
  assert.match(facts, /test fact/);
  assert.doesNotMatch(facts, /^<{7}/m);
  assert.strictEqual(g(w, 'stash', 'list').stdout, '', 'nothing left in a stash');
});

test('close with origin out of reach checks the local copy and says so; it still saves', () => {
  const w = withRemote();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'pull-3', { source: 'startup' }));
  daily(w); dirty(w);
  g(w, 'remote', 'set-url', 'origin', path.join(w.dir, 'gone.git'));
  const r = run(w, ['close'], undefined, { HAROLD_SESSION_ID: 'pull-3' });
  assert.match(r.out, /pull skipped: could not reach origin\/main/);
  assert.match(g(w, 'log', '-1', '--format=%s').stdout, /^chore\(session\)/, 'committed locally');
});


test('close pulls first and still blocks unfiled work: a knowledge change with no daily note anywhere blocks the turn', () => {
  const w = withRemote();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'pull-4', { source: 'startup' }));
  dirty(w);
  assert.strictEqual(w.remoteWrite('notes-from-elsewhere.txt', 'x\n').status, 0);
  const r = json(closeAs(w, 'pull-4'));
  assert.ok(r.systemMessage, 'close warns');
  assert.match(r.systemMessage, /no daily note/);
  assert.ok(fs.existsSync(path.join(w.ws, 'notes-from-elsewhere.txt')), 'origin was pulled before the check');
});

test('boot names the operator when HAROLD_OPERATOR is set, and prints nothing when it is not', () => {
  const w = workspace();
  const on = run(w, ['boot'], undefined, { HAROLD_SESSION_ID: 'op-1', HAROLD_OPERATOR: 'Pat Example' });
  assert.match(on.out, /^Operator: Pat Example$/m);
  const off = run(w, ['boot'], undefined, { HAROLD_SESSION_ID: 'op-2', HAROLD_OPERATOR: '' });
  assert.doesNotMatch(off.out, /^Operator:/m);
});

test('boot says when tasks or contacts live in the operator\'s own tool, and says nothing when Harold keeps them', () => {
  const w = workspace();
  const on = run(w, ['boot'], undefined, { HAROLD_SESSION_ID: 'ext-1', HAROLD_TASKS: 'Asana', HAROLD_CONTACTS: 'HubSpot' });
  assert.match(on.out, /^Tasks live in Asana \(through your harness's connector\); don't make task cards\./m);
  assert.match(on.out, /^Contacts live in HubSpot /m);
  assert.match(on.out, /every task, \[question\] and Blocker tasks included, lives in Asana/);
  const line = 'Tasks, questions and blockers live in Asana: read what is due, open questions and old blockers there.';
  assert.ok(on.out.includes(line));
  assert.doesNotMatch(on.out, /Open Blocker tasks: none/);
  assert.doesNotMatch(on.out, /no task due within 2 days/);
  assert.doesNotMatch(on.out, /## Tasks \(cards in/);
  const al = run(w, ['alerts'], undefined, { HAROLD_TASKS: 'Asana' });
  assert.ok(al.out.includes(line));
  assert.doesNotMatch(al.out, /None\./);
  const off = run(w, ['boot'], undefined, { HAROLD_SESSION_ID: 'ext-2', HAROLD_TASKS: 'harold', HAROLD_CONTACTS: '' });
  assert.doesNotMatch(off.out, /^Tasks live in /m);
  assert.doesNotMatch(off.out, /^Contacts live in /m);
  assert.match(off.out, /every task, \[question\] and Blocker tasks included, is a card in tasks\//);
  assert.doesNotMatch(off.out, /Tasks, questions and blockers live in/);
  assert.match(off.out, /## Tasks \(cards in tasks\/\)/);
  assert.match(off.out, /Open Blocker tasks: none/);
  assert.match(off.out, /no task due within 2 days/);
});

// check --project-pages: on a starter-shaped workspace it still runs, lists every active page
// with its measures and exits 0 (warnings only); the close-out side is tested in close-checks.test.js.
test('check --project-pages runs on the example workspace: every active page measured, warnings only', () => {
  const w = workspace();
  const r = run(w, ['check', '--project-pages']);
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out, /^harold check --project-pages — \d{4}-\d{2}-\d{2}: \d+ active project page\(s\)/);
  assert.match(r.out, /RESULT: \d+ of \d+ over budget or off the format/);
  const j = json(run(w, ['check', '--project-pages', '--json']));
  assert.strictEqual(j.budgets.status_warn_chars, 900);
  for (const p of j.pages.filter(p => p.file)) assert.ok(Number.isInteger(p.chars) && Array.isArray(p.warnings), JSON.stringify(p));
});
