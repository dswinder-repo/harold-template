#!/usr/bin/env node
/*
 * Tests for bin/harold as a lifecycle hook in Claude Code, Codex and the Grok Build desktop app.
 *
 *   node --test tools/tests/hooks.test.js
 *
 * Each workspace is a throwaway copy of this repository (its own git repo, no remote), with HOME
 * pointed at an empty directory so no real ~/.harold/env credentials are read. The
 * hook input is what each harness documents sending on stdin; the assertions are on what each harness
 * documents accepting back:
 *   Claude Code, Codex  SessionStart: plain stdout. Stop: {} or {"decision":"block","reason"}.
 *   Grok Build desktop           sessionStart: {"additional_context"}. stop: {} or {"followup_message"}.
 * These tests prove the program's side of the contract. They do not run the tools themselves.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { SRC } = require('./fixture'); // this repository, or in a workspace the starter's content with its machinery (tools/tests/fixture.js)
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-hooks-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
  g('add', '-A'); g('commit', '-qm', 'init');
  const w = { dir, ws, home };
  // Record the scheduled work due today, so a clean close is clean on any date the tests run.
  const chk = JSON.parse(run(w, ['check', '--json']).out);
  w.today = chk.today.iso;
  return w;
}

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION'];
function run(w, args, input, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: input === undefined ? '' : JSON.stringify(input),
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
const json = r => { try { return JSON.parse(r.out); } catch (e) { throw new Error(`not JSON (exit ${r.code}): ${r.out.slice(0, 300)} ${r.err.slice(0, 300)}`); } };

// What each harness sends (field names from their hook documentation).
const claude = (event, id, extra = {}) => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: event, permission_mode: 'default', ...extra });
const codex = (event, id, extra = {}) => ({ session_id: id, transcript_path: null, cwd: '/tmp', hook_event_name: event, model: 'gpt-5', ...(event === 'Stop' ? { turn_id: 't1', stop_hook_active: false, last_assistant_message: 'ok' } : {}), ...extra });
const cursorBase = (event, id) => ({ conversation_id: id, generation_id: 'g1', model: 'm', hook_event_name: event, cursor_version: '2.1.0', workspace_roots: ['/tmp'], user_email: null, transcript_path: null });
const cursor = (event, id, extra = {}) => ({ ...cursorBase(event, id), ...(event === 'stop' ? { status: 'completed', loop_count: 0 } : { session_id: id, is_background_agent: false }), ...extra });

function dirty(w) { fs.appendFileSync(path.join(w.ws, 'office/facts.md'), `\n- test fact ${Date.now()}\n`); }
function daily(w) { fs.writeFileSync(path.join(w.ws, `daily/${w.today}-hook-test.md`), `# ${w.today} hook test\n\nWhat changed: a test fact.\n`); }

test('Claude Code: boot prints plain context; close answers {} when filed, a warning (systemMessage) when not', () => {
  const w = workspace();
  const b = run(w, ['boot', '--via=claude'], claude('SessionStart', 'cc-1', { source: 'startup' }));
  assert.strictEqual(b.code, 0, b.err);
  assert.match(b.out, /^# HAROLD BOOTED/);
  assert.match(b.out, /Harness: claude-code-hook/);
  const again = run(w, ['boot', '--via=claude'], claude('SessionStart', 'cc-1', { source: 'resume' }));
  assert.match(again.out, /^Harold already booted/, 'second boot in the same session is one line');

  // (Blocked case first: a clean close makes the next close within 20 seconds a no-op by design.)
  dirty(w);
  const blocked = json(run(w, ['close', '--via=claude'], claude('Stop', 'cc-1', { stop_hook_active: false })));
  assert.ok(blocked.systemMessage, 'close warns');
  assert.match(blocked.systemMessage, /HAROLD CLOSE: filing not complete/);
  assert.match(blocked.systemMessage, /no daily note/);
  daily(w);
  assert.deepStrictEqual(json(run(w, ['close', '--via=claude'], claude('Stop', 'cc-1', { stop_hook_active: true }))), {});
  const log = spawnSync('git', ['log', '-1', '--format=%s'], { cwd: w.ws, encoding: 'utf8' }).stdout;
  assert.match(log, /^chore\(session\)/, 'a clean close commits');
});

test('Claude Code input without --via is still recognised (older settings)', () => {
  const w = workspace();
  const b = run(w, ['boot'], claude('SessionStart', 'cc-2', { source: 'startup' }));
  assert.match(b.out, /^# HAROLD BOOTED/);
  assert.match(b.out, /Harness: claude-code-hook/);
  dirty(w);
  assert.ok(json(run(w, ['close'], claude('Stop', 'cc-2'))).systemMessage, 'a warning, never a block');
});

test('Codex: same formats as Claude Code; Stop input with turn_id is recognised as Codex', () => {
  const w = workspace();
  const b = run(w, ['boot', '--via=codex'], codex('SessionStart', 'cx-1', { source: 'startup' }));
  assert.strictEqual(b.code, 0, b.err);
  assert.match(b.out, /^# HAROLD BOOTED/);
  assert.match(b.out, /Harness: codex-hook/);
  dirty(w);
  const blocked = json(run(w, ['close'], codex('Stop', 'cx-1')));  // no flag: inferred from turn_id
  assert.ok(blocked.systemMessage, 'close warns');
  assert.match(blocked.systemMessage, /filing not complete/);
  daily(w);
  assert.deepStrictEqual(json(run(w, ['close', '--via=codex'], codex('Stop', 'cx-1', { stop_hook_active: true }))), {});
});

test('Codex SessionEnd: close --final --detach returns {} at once and finishes in a detached process', async () => {
  const w = workspace();
  run(w, ['boot', '--via=codex'], codex('SessionStart', 'cx-end', { source: 'startup' }));
  const sessions = path.join(w.ws, 'office/logs/.sessions');
  const t0 = Date.now();
  const r = run(w, ['close', '--final', '--via=codex', '--detach'], codex('SessionEnd', 'cx-end', { reason: 'other' }));
  assert.ok(Date.now() - t0 < 3000, 'inside the 3-second SessionEnd limit');
  assert.deepStrictEqual(json(r), {});
  // The summary reaches the log when the detached close ends (after its commit).
  let log = '';
  for (let i = 0; i < 120 && !/harold close \(final\) OK/.test(log); i++) {
    await new Promise(res => setTimeout(res, 250));
    try { log = fs.readFileSync(path.join(sessions, 'cx-end.detached.log'), 'utf8'); } catch (_) {}
  }
  assert.match(log, /harold close \(final\) OK/);
});

test('Grok Build desktop app: sessionStart answers additional_context; stop answers {} or followup_message', () => {
  const w = workspace();
  const b = run(w, ['boot', '--via=grok-desktop'], cursor('sessionStart', 'cu-1', { composer_mode: 'agent' }));
  assert.strictEqual(b.code, 0, b.err);
  const ctx = json(b);
  assert.deepStrictEqual(Object.keys(ctx), ['additional_context']);
  assert.match(ctx.additional_context, /^# HAROLD BOOTED/);
  assert.match(ctx.additional_context, /Harness: grok-desktop-hook/);
  assert.match(json(run(w, ['boot', '--via=grok-desktop'], cursor('sessionStart', 'cu-1'))).additional_context, /^Harold already booted/);

  dirty(w);
  const warned = run(w, ['close', '--via=grok-desktop'], cursor('stop', 'cu-1'));
  assert.deepStrictEqual(json(warned), {}, 'Cursor is never kept going');
  assert.match(warned.err, /HAROLD CLOSE: filing not complete/);
  // The operator aborted the turn: never restart the agent.
  assert.deepStrictEqual(json(run(w, ['close', '--via=grok-desktop'], cursor('stop', 'cu-1', { status: 'aborted', loop_count: 1 }))), {});
  daily(w);
  assert.deepStrictEqual(json(run(w, ['close', '--via=grok-desktop'], cursor('stop', 'cu-1', { loop_count: 1 }))), {});
  const end = run(w, ['close', '--final', '--via=grok-desktop'], cursor('sessionEnd', 'cu-1', { reason: 'user_close', duration_ms: 1000, final_status: 'completed' }));
  assert.deepStrictEqual(json(end), {});
});

test('Grok Build desktop app input is recognised without --via (stop carries conversation_id, not session_id)', () => {
  const w = workspace();
  const b = run(w, ['boot'], cursor('sessionStart', 'cu-2'));
  assert.match(json(b).additional_context, /Harness: grok-desktop-hook/);
  dirty(w);
  assert.match(run(w, ['close'], cursor('stop', 'cu-2')).err, /filing not complete/);
  assert.ok(fs.existsSync(path.join(w.ws, 'office/logs/.sessions/cu-2.json')), 'stop found the session booted under the same id');
});

test('Grok Build desktop app running the Claude Code hook file steps aside when .cursor/hooks.json exists', () => {
  const w = workspace();
  const b = run(w, ['boot', '--via=claude'], cursor('sessionStart', 'cu-3'));
  assert.deepStrictEqual(json(b), {});
  assert.ok(!fs.existsSync(path.join(w.ws, 'office/logs/.sessions/cu-3.json')), 'no session registered by the imported hook');
  dirty(w);
  assert.deepStrictEqual(json(run(w, ['close', '--via=claude'], cursor('stop', 'cu-3'))), {}, 'the imported Stop does nothing');
  // Without Cursor's own file, the imported hook does the work, in Cursor's format.
  fs.rmSync(path.join(w.ws, '.cursor/hooks.json'));
  assert.match(json(run(w, ['boot', '--via=claude'], cursor('sessionStart', 'cu-4'))).additional_context, /HAROLD BOOTED/);
  dirty(w);
  assert.match(run(w, ['close', '--via=claude'], cursor('stop', 'cu-4')).err, /filing not complete/);
});

test('A second close for the same session while one is running steps aside', () => {
  const w = workspace();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'lock-1'));
  dirty(w);
  const lock = path.join(w.ws, 'office/logs/.sessions/lock-1.closing');
  fs.mkdirSync(lock, { recursive: true });
  fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, ...here() }));   // a live close owns it
  assert.deepStrictEqual(json(run(w, ['close', '--via=claude'], claude('Stop', 'lock-1'))), {}, 'Claude/Codex: {}');
  assert.deepStrictEqual(json(run(w, ['close', '--via=grok-desktop'], cursor('stop', 'lock-1'))), {}, 'Grok Build desktop app: {}');
  fs.rmSync(lock, { recursive: true });
  assert.ok(json(run(w, ['close', '--via=claude'], claude('Stop', 'lock-1'))).systemMessage, 'with the lock gone, close checks again');
  assert.ok(!fs.existsSync(lock), 'close releases its lock');
});

// A close cut off by a container restart left its lock behind, and every close stepped aside for five minutes. The lock
// names its owner (pid, host, boot id): a dead or foreign owner is stale at once; a live one blocks; a lock with no owner
// expires on age only.
function staleLockCase(w, id, owner, ageMs = 0) {
  run(w, ['boot'], '', { HAROLD_SESSION_ID: id });
  dirty(w); daily(w);
  const lock = path.join(w.ws, `office/logs/.sessions/${id}.closing`);
  fs.mkdirSync(lock, { recursive: true });
  if (owner) fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify(owner));
  if (ageMs) { const t = (Date.now() - ageMs) / 1000; fs.utimesSync(lock, t, t); }
  const r = run(w, ['close'], '', { HAROLD_SESSION_ID: id });
  return { r, lock };
}
const here = () => { let boot = ''; try { boot = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch (_) {} return { host: os.hostname(), boot }; };

test('a close lock whose process is gone is taken over at once', () => {
  const dead = spawnSync(process.execPath, ['-e', '0']).pid;
  const { r, lock } = staleLockCase(workspace(), 'lock-dead', { pid: dead, ...here() });
  assert.match(r.out, /took over a stale close lock: its close \(pid \d+\) is no longer running/);
  assert.match(r.out, /harold close OK/);
  assert.ok(!fs.existsSync(lock), 'the lock is released after the close');
});

test('a close lock held by a live process blocks', () => {
  const { r, lock } = staleLockCase(workspace(), 'lock-live', { pid: process.pid, ...here() });
  assert.match(r.out, /another close for this session is running right now/);
  assert.ok(fs.existsSync(lock), 'a live lock is left alone');
});

test('a close lock taken on another host, or before a restart, is taken over even if its pid is in use here', () => {
  const host = staleLockCase(workspace(), 'lock-host', { pid: process.pid, host: 'some-other-container', boot: here().boot });
  assert.match(host.r.out, /took over a stale close lock: it was taken on another host \(some-other-container\)/);
  if (here().boot) {
    const boot = staleLockCase(workspace(), 'lock-boot', { pid: process.pid, host: os.hostname(), boot: 'an-earlier-boot' });
    assert.match(boot.r.out, /took over a stale close lock: it was taken before this machine restarted/);
  }
});

const saved = w => spawnSync('git', ['-C', w.ws, 'status', '--porcelain', '--', 'office/facts.md', 'daily'], { encoding: 'utf8' }).stdout.trim() === '';   // the session's changes are committed

test('a close lock with no owner (cut off, or from an older version) is taken over at once, young or old', () => {
  const young = staleLockCase(workspace(), 'lock-young', null);
  assert.match(young.r.out, /took over a stale close lock: it names no owner/);
  assert.match(young.r.out, /harold close OK/);
  const old = staleLockCase(workspace(), 'lock-old', null, 6 * 60000);
  assert.match(old.r.out, /took over a stale close lock: it is 6 min old/);
  assert.match(old.r.out, /harold close OK/);
});

test('a final close never exits without saving unless a live close holds the lock', () => {
  // An ownerless lock: the final close takes it over at once (it used to wait two minutes and save nothing).
  const w = workspace();
  run(w, ['boot'], '', { HAROLD_SESSION_ID: 'fin-1' });
  dirty(w); daily(w);
  fs.mkdirSync(path.join(w.ws, 'office/logs/.sessions/fin-1.closing'), { recursive: true });
  const t0 = Date.now(), r = run(w, ['close', '--final'], '', { HAROLD_SESSION_ID: 'fin-1' });
  assert.match(r.out, /took over a stale close lock: it names no owner/);
  assert.match(r.out, /harold close \(final\) OK/);
  assert.ok(Date.now() - t0 < 60000, 'no two-minute wait');
  assert.ok(saved(w), 'the work is committed');
  // A live owner that ends while the final close waits: the final close takes the lock and saves.
  const w2 = workspace();
  run(w2, ['boot'], '', { HAROLD_SESSION_ID: 'fin-2' });
  dirty(w2); daily(w2);
  const holder = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 3000)']);
  const lock = path.join(w2.ws, 'office/logs/.sessions/fin-2.closing');
  fs.mkdirSync(lock, { recursive: true });
  fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: holder.pid, ...here() }));
  const r2 = spawnSync(process.execPath, [path.join(w2.ws, 'bin/harold'), 'close', '--final'], { cwd: w2.ws, encoding: 'utf8', timeout: 150000, input: '',
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !STRIP.includes(k))), HOME: w2.home, HAROLD_ENV_FILE: path.join(w2.home, 'none'), HAROLD_SESSION_ID: 'fin-2' } });
  holder.kill();
  assert.match(r2.stdout, /harold close \(final\) OK/, r2.stdout + r2.stderr);
  assert.ok(saved(w2), 'the work is committed');
});

test('Close never loops: every attempt warns and returns, however many times the filing is left undone', () => {
  const w = workspace();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'loop-1'));
  run(w, ['boot', '--via=grok-desktop'], cursor('sessionStart', 'loop-2'));
  dirty(w);
  let last;
  for (let i = 0; i < 4; i++) last = json(run(w, ['close', '--via=claude'], claude('Stop', 'loop-1', { stop_hook_active: i > 0 })));
  assert.match(last.systemMessage, /filing not complete/);
  for (let i = 0; i < 4; i++) last = json(run(w, ['close', '--via=grok-desktop'], cursor('stop', 'loop-2', { loop_count: i })));
  assert.deepStrictEqual(last, {});
});

test('Boot refusal reaches the model as a hook (exit 0 with the refusal), and exits 2 in a terminal', () => {
  const w = workspace();
  fs.rmSync(path.join(w.ws, 'tools/jobs/sync-map.md'));
  const cc = run(w, ['boot', '--via=claude'], claude('SessionStart', 'ref-1'));
  assert.strictEqual(cc.code, 0);
  assert.match(cc.out, /HAROLD BOOT REFUSED/);
  const cu = run(w, ['boot', '--via=grok-desktop'], cursor('sessionStart', 'ref-2'));
  assert.strictEqual(cu.code, 0);
  assert.match(json(cu).additional_context, /HAROLD BOOT REFUSED/);
  const term = run(w, ['boot']);
  assert.strictEqual(term.code, 2);
  assert.match(term.out, /HAROLD BOOT REFUSED/);
});

test('The shipped hook files parse and point every event at bin/harold with the right --via', () => {
  const cc = JSON.parse(fs.readFileSync(path.join(SRC, '.claude/settings.json'), 'utf8')).hooks;
  const cx = JSON.parse(fs.readFileSync(path.join(SRC, '.codex/hooks.json'), 'utf8')).hooks;
  const cu = JSON.parse(fs.readFileSync(path.join(SRC, '.cursor/hooks.json'), 'utf8'));
  assert.strictEqual(cu.version, 1);
  const cmd = (h, ev) => h[ev][0].hooks[0].command;
  for (const [ev, sub] of [['SessionStart', 'boot'], ['Stop', 'close'], ['SessionEnd', 'close --final']]) {
    assert.ok(cmd(cc, ev).includes(`/bin/harold" ${sub} --via=claude`), `claude ${ev}`);
    assert.ok(cmd(cx, ev).includes(`/bin/harold" ${sub} --via=codex`), `codex ${ev}`);
  }
  assert.ok(cmd(cx, 'SessionEnd').endsWith('--detach') && cx.SessionEnd[0].hooks[0].timeout <= 3, 'Codex SessionEnd fits its 3-second limit');
  for (const [ev, sub] of [['sessionStart', 'boot'], ['stop', 'close'], ['sessionEnd', 'close --final']]) assert.ok(cu.hooks[ev][0].command.includes(`/bin/harold" ${sub} --via=grok-desktop`), `cursor ${ev}`);
});

test('The hook commands resolve the workspace from a subfolder, with and without the harness’s project variable', () => {
  const w = workspace();
  const sub = path.join(w.ws, 'people');
  const cmds = [
    JSON.parse(fs.readFileSync(path.join(w.ws, '.claude/settings.json'), 'utf8')).hooks.SessionStart[0].hooks[0].command,
    JSON.parse(fs.readFileSync(path.join(w.ws, '.codex/hooks.json'), 'utf8')).hooks.SessionStart[0].hooks[0].command,
    JSON.parse(fs.readFileSync(path.join(w.ws, '.cursor/hooks.json'), 'utf8')).hooks.sessionStart[0].command,
  ];
  const clean = { ...process.env }; STRIP.forEach(k => delete clean[k]);
  cmds.forEach((c, i) => {
    const r = spawnSync('/bin/sh', ['-c', c], { cwd: sub, encoding: 'utf8', input: JSON.stringify(claude('SessionStart', `sh-${i}`)), env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none') } });
    assert.strictEqual(r.status, 0, `${c}\n${r.stderr}`);
    assert.match(r.stdout, /HAROLD BOOTED|additional_context/, c);
  });
});

test('Close saves the work on a machine with no git identity (neutral identity, never a silent loss)', () => {
  const w = workspace();
  spawnSync('git', ['config', '--unset', 'user.email'], { cwd: w.ws });
  spawnSync('git', ['config', '--unset', 'user.name'], { cwd: w.ws });
  // A cloud runner may set the identity in the environment; Node drops undefined keys, so this machine truly has none.
  const env = { GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: undefined, GIT_AUTHOR_EMAIL: undefined, GIT_COMMITTER_NAME: undefined, GIT_COMMITTER_EMAIL: undefined };
  assert.strictEqual(run(w, ['boot', '--via=claude'], claude('SessionStart', 'id-1', { source: 'startup' }), env).code, 0);
  dirty(w); daily(w);
  const c = run(w, ['close'], undefined, env);
  assert.strictEqual(c.code, 0, c.out + c.err);
  assert.doesNotMatch(c.out, /FAILED/);
  const author = spawnSync('git', ['log', '-1', '--format=%an <%ae>'], { cwd: w.ws, encoding: 'utf8' }).stdout.trim();
  assert.strictEqual(author, 'Harold (close) <harold-close@users.noreply.github.com>');
});

