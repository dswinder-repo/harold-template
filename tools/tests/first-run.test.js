#!/usr/bin/env node
/*
 * A fresh install: the starter copied as-is into a new private repository, first boot, first close.
 *
 *   node --test tools/tests/first-run.test.js
 *
 * The example content (Jane Doe, Acme Corp and the example event) must not
 * block the first close, whatever date it runs on.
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
const dirs = [];
// These tests are about the starter as published (the trigger log is gone from the machinery, so no workspace counts as used).
const firstRun = (name, fn) => test(name, fn);
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

// Exactly what git would publish: tracked files plus new ones that are not ignored.
function freshInstall() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-first-run-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home'), remote = path.join(dir, 'remote.git');
  fs.mkdirSync(home);
  const files = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: SRC, encoding: 'utf8' }).stdout.split('\0').filter(Boolean);
  for (const f of files) {
    const from = path.join(SRC, f);
    if (!fs.existsSync(from) || fs.statSync(from).isDirectory()) continue;
    fs.mkdirSync(path.dirname(path.join(ws, f)), { recursive: true });
    fs.copyFileSync(from, path.join(ws, f));
    fs.chmodSync(path.join(ws, f), fs.statSync(from).mode);
  }
  const g = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' });
  g(dir, 'init', '-q', '--bare', '-b', 'main', remote);
  g(ws, 'init', '-q', '-b', 'main'); g(ws, 'config', 'user.email', 'test@example.com'); g(ws, 'config', 'user.name', 'Test');
  g(ws, 'add', '-A'); g(ws, 'commit', '-qm', 'Initial commit');
  g(ws, 'remote', 'add', 'origin', remote); g(ws, 'push', '-q', '-u', 'origin', 'main');
  return { dir, ws, home, remote, git: (...a) => g(ws, ...a).stdout.trim(), remoteLog: () => g(dir, '--git-dir', remote, 'log', '--oneline').stdout.trim() };
}
const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'HAROLD_TZ', 'HAROLD_TODAY', 'HAROLD_AGENT'];
function run(w, args, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'America/Chicago', HAROLD_SESSION_ID: 'first-run', ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}

// A Monday, a Friday that is the last business day, the 1st, and a Friday that is the 1st.
for (const now of ['2026-10-12T09:00:00', '2026-10-30T09:00:00', '2026-12-01T09:00:00', '2027-01-01T09:00:00']) {
  firstRun(`first boot and first close pass on a fresh install (${now.slice(0, 10)})`, () => {
    const w = freshInstall();
    const env = { HAROLD_NOW: now };
    const b = run(w, ['boot'], env);
    assert.strictEqual(b.code, 0, b.out + b.err);
    assert.doesNotMatch(b.out, /Scheduled work|file trigger/);
    assert.doesNotMatch(b.out, /over its \d+k budget/, 'the starter\'s own startup files fit their budgets');
    const c = run(w, ['close'], env);
    assert.strictEqual(c.code, 0, c.out + c.err);
    // Nothing the first session wrote is kept in git (the graph is built on demand), so there is nothing to commit.
    assert.match(c.out, /git: nothing to push/);
    assert.doesNotMatch(c.out, /NOT SAVED|SAVE FAILED/);
    const f = run(w, ['close', '--final'], env);
    assert.strictEqual(f.code, 0, f.out + f.err);
    assert.strictEqual(w.git('status', '--porcelain'), '', 'the first run leaves nothing uncommitted');
    assert.strictEqual(w.remoteLog().split('\n').length, 1, 'and nothing new to push');
  });
}

firstRun('a clone still pointing at the public starter is warned about at boot (review B-03)', () => {
  const w = freshInstall();
  const quiet = JSON.parse(run(w, ['check', '--json']).out);
  assert.ok(!quiet.warnings.some(x => /public Harold starter/.test(x)), 'your own repository: no warning');
  w.git('remote', 'set-url', 'origin', 'https://github.com/example-owner/harold-template.git');
  const c = JSON.parse(run(w, ['check', '--json']).out);
  assert.ok(c.warnings.some(x => /looks like the public Harold starter.*PRIVATE repository.*remote set-url origin/.test(x)), JSON.stringify(c.warnings));
});

// A tool without hooks: the agent runs boot and close itself, each in its own shell, with no session id (review X-03).
function shell(w, args, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const cmd = [process.execPath, path.join(w.ws, 'bin/harold'), ...args].map(a => `'${a.replace(/'/g, `'\\''`)}'`).join(' ');
  const r = spawnSync('/bin/sh', ['-c', `${cmd} < /dev/null`], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000,
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'America/Chicago', ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
const lastBoot = w => JSON.parse(fs.readFileSync(path.join(w.ws, 'office/logs/.last-boot'), 'utf8'));

firstRun('no hooks, no session id: close finds the latest boot, and the starter\'s own files never count as changed', () => {
  const w = freshInstall();
  const b = shell(w, ['boot']);
  assert.strictEqual(b.code, 0, b.out + b.err);
  const lb = lastBoot(w);
  assert.match(lb.id, /^terminal-\d+$/);
  assert.strictEqual(lb.head, w.git('rev-parse', 'HEAD'), 'the boot records the commit it started on');
  assert.ok(!w.git('status', '--porcelain').includes('.last-boot'), 'office/logs/.last-boot is gitignored');
  // A normal turn: the turn ends and close finds the latest boot.
  const c = shell(w, ['close']);
  assert.strictEqual(c.code, 0, c.out + c.err);
  assert.match(c.out, /using the latest boot in this repository/);
  assert.doesNotMatch(c.out, /session file/i);
  assert.match(c.out, /git: nothing to push/, 'the starter\'s own files are unchanged, so nothing is committed');
});

firstRun('no hooks, no session id: what the session changed still has to be filed, and only that', () => {
  const w = freshInstall();
  assert.strictEqual(shell(w, ['boot']).code, 0);
  const today = JSON.parse(shell(w, ['check', '--json']).out).today.iso;
  fs.appendFileSync(path.join(w.ws, 'office/facts.md'), '\n- A new fact.\n');
  const blocked = shell(w, ['close']);
  assert.strictEqual(blocked.code, 0, blocked.out + blocked.err);
  assert.match(blocked.out, /1 knowledge file\(s\) changed this session[\s\S]*Changed: office\/facts\.md$/m);
  fs.writeFileSync(path.join(w.ws, `daily/${today}-first-turn.md`), `# ${today}\n\nAdded a fact.\n`);
  const ok = shell(w, ['close']);
  assert.strictEqual(ok.code, 0, ok.out + ok.err);
  const fin = shell(w, ['close', '--final']);
  assert.strictEqual(fin.code, 0, fin.out + fin.err);
  assert.ok(!fs.existsSync(path.join(w.ws, 'office/logs/.last-boot')), 'the final close ends the session it belonged to');
});

