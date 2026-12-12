#!/usr/bin/env node
/*
 * Tests for `harold update` (bringing Harold's own files up to the starter) and for office/settings (the
 * committed, non-secret settings file).
 *
 *   node --test tools/tests/update.test.js
 *
 * The "starter" is a throwaway copy of this repository committed into a local bare repository; the workspace is
 * another copy with its own unrelated history, the way "Use this template" creates one. HOME points at an empty
 * directory so no real ~/.harold/env is read.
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
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot', '__pycache__']);
const copyFilter = s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) && !/\.upstream$/.test(s);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'HAROLD_TZ', 'HAROLD_JOB', 'HAROLD_BRIEF_TIME', 'HAROLD_UPDATE_CHECK'];
function gitIn(cwd) { return (...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '').trim(), err: r.stderr || '' }; }; }
function harold(ws, home, args, env = {}, input = '') {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(ws, 'bin/harold'), ...args], { cwd: ws, encoding: 'utf8', timeout: 120000, input, env: { ...clean, HOME: home, HAROLD_ENV_FILE: path.join(home, 'none'), ...env } });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
const read = p => fs.readFileSync(p, 'utf8');
const write = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };

// A starter (working copy + bare remote) and a workspace made from it with unrelated history.
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-update-'));
  dirs.push(dir);
  const up = path.join(dir, 'starter'), bare = path.join(dir, 'starter.git'), ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, up, { recursive: true, verbatimSymlinks: true, filter: copyFilter });
  const u = gitIn(up);
  u('init', '-q', '-b', 'main'); u('config', 'user.email', 't@example.com'); u('config', 'user.name', 'T');
  u('add', '-A'); u('commit', '-qm', 'v1');
  spawnSync('git', ['clone', '-q', '--bare', up, bare]);
  u('remote', 'add', 'origin', bare);
  fs.cpSync(up, ws, { recursive: true, verbatimSymlinks: true, filter: s => path.basename(s) !== '.git' });
  const g = gitIn(ws);
  g('init', '-q'); g('config', 'user.email', 't@example.com'); g('config', 'user.name', 'T');
  g('add', '-A'); g('commit', '-qm', 'my workspace');
  const commitUp = msg => { u('add', '-A'); u('commit', '-qm', msg); u('push', '-q', 'origin', 'main'); return u('rev-parse', 'HEAD').out; };
  return { dir, up, bare, ws, home, u, g, commitUp };
}

test('update: unedited machinery is updated, new files added, removed ones removed; content, edits and AGENTS.md are safe', () => {
  const s = setup();
  const P = r => path.join(s.ws, r), U = r => path.join(s.up, r);
  // The starter moves on.
  write(U('bin/harold-format-check'), read(U('bin/harold-format-check')) + '\n// v2\n');
  write(U('tools/harnesses/new-harness.json'), '{"v":2}\n');
  fs.rmSync(U('tools/harnesses/openclaw'), { recursive: true });
  const pb = 'playbooks/' + fs.readdirSync(U('playbooks'))[0] + '/SKILL.md';
  write(U(pb), read(U(pb)) + '\nStarter v2 step.\n');
  write(U('AGENTS.md'), read(U('AGENTS.md')) + '\nStarter v2 rule.\n');
  // The operator's own content: the project map.
  const MEM = 'office/projects.md';
  write(U(MEM), 'starter content that must never reach a workspace\n');
  write(U('office/fixes.md'), '');
  write(U('bin/harold-index'), read(U('bin/harold-index')));
  const v2 = s.commitUp('v2');
  // The operator's own edits and content.
  write(P(pb), read(P(pb)) + '\nMy own step.\n');
  write(P('AGENTS.md'), read(P('AGENTS.md')) + '\nThe operator is Pat Doe.\n');
  const memBefore = read(P(MEM)), learnBefore = read(P('office/fixes.md'));
  s.g('commit', '-qam', 'my edits');

  const dry = harold(s.ws, s.home, ['update', '--dry-run', '--from', s.bare]);
  assert.strictEqual(dry.code, 0, dry.err);
  assert.match(dry.out, /--dry-run \(nothing changed\)/);
  assert.match(dry.out, /would be updated \(\d+\):[\s\S]*bin\/harold-format-check/);
  assert.match(dry.out, /NEEDS MERGE[\s\S]*would be written to/);
  assert.strictEqual(s.g('status', '--porcelain').out, '', 'a dry run changes nothing');

  const r = harold(s.ws, s.home, ['update', '--from', s.bare]);
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(read(P('bin/harold-format-check')), read(U('bin/harold-format-check')), 'unedited machinery is updated');
  assert.ok(fs.statSync(P('bin/harold-format-check')).mode & 0o100, 'executable bit kept');
  assert.strictEqual(read(P('tools/harnesses/new-harness.json')), '{"v":2}\n', 'new machinery is added');
  assert.ok(!fs.existsSync(P('tools/harnesses/openclaw')) || !fs.readdirSync(P('tools/harnesses/openclaw')).length, 'machinery the starter removed is removed');
  assert.match(r.out, /removed \(the starter removed them; unedited here\)/);
  // Edited here and changed upstream: never overwritten; the starter's copy lands beside it.
  assert.match(read(P(pb)), /My own step\./);
  assert.ok(!/Starter v2 step/.test(read(P(pb))));
  assert.match(read(P(pb + '.upstream')), /Starter v2 step\./);
  assert.match(r.out, new RegExp(`NEEDS MERGE[\\s\\S]*${pb.replace(/[.]/g, '\\.')}`));
  // AGENTS.md is the operator's: never overwritten, the starter's copy beside it.
  assert.match(read(P('AGENTS.md')), /Pat Doe/);
  assert.match(read(P('AGENTS.md.upstream')), /Starter v2 rule\./);
  assert.match(r.out, /AGENTS\.md is yours and never overwritten/);
  // Content is never touched, whatever the starter did to its own copy.
  assert.strictEqual(read(P(MEM)), memBefore);
  assert.strictEqual(read(P('office/fixes.md')), learnBefore);
  // The record: the starter commit applied; url and ref stay as configured (--from is a one-off).
  const rec = JSON.parse(read(P('tools/upstream.json')));
  assert.strictEqual(rec.commit, v2);
  assert.strictEqual(rec.url, 'https://github.com/dswinder-repo/harold-template.git');
  assert.strictEqual(rec.ref, 'main');
  // check lists what waits for a hand merge.
  const c = harold(s.ws, s.home, ['check']);
  assert.match(c.out, /WARN  2 file\(s\) from bin\/harold update wait for a hand merge: .*AGENTS\.md\.upstream/);
  // Nothing was committed by update itself, and the starter's refs are not branches.
  assert.notStrictEqual(s.g('status', '--porcelain').out, '');
  assert.ok(!/upstream/.test(s.g('branch', '-a').out));
});

test('update with a recorded base: local edits to files the starter did not change are kept quietly; merged copies are cleaned up', () => {
  const s = setup();
  const P = r => path.join(s.ws, r), U = r => path.join(s.up, r);
  assert.strictEqual(harold(s.ws, s.home, ['update', '--from', s.bare]).code, 0);
  assert.strictEqual(JSON.parse(read(P('tools/upstream.json'))).commit, s.u('rev-parse', 'HEAD').out);
  s.g('add', '-A'); s.g('commit', '-qm', 'recorded');
  // Edited here; the starter changes something else.
  write(P('bin/harold-format-check'), read(P('bin/harold-format-check')) + '\n# mine\n');
  write(U('bin/harold-agent-auth'), read(U('bin/harold-agent-auth')) + '\n# v3\n');
  write(U('formats/daily.md'), read(U('formats/daily.md')) + '\nv3 line\n');
  const v3 = s.commitUp('v3');
  const r = harold(s.ws, s.home, ['update', '--from', s.bare]);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /kept: your edits, unchanged in the starter \(1\):\n  bin\/harold-format-check/);
  assert.match(read(P('bin/harold-format-check')), /# mine/);
  assert.ok(!fs.existsSync(P('bin/harold-format-check.upstream')));
  assert.match(read(P('bin/harold-agent-auth')), /# v3/);
  assert.match(read(P('formats/daily.md')), /v3 line/);
  assert.ok(!fs.existsSync(P('AGENTS.md.upstream')), 'AGENTS.md unchanged in the starter: no copy');
  assert.strictEqual(JSON.parse(read(P('tools/upstream.json'))).commit, v3);
  // Never backwards: updating from a ref the recorded update already contains changes nothing.
  s.u('branch', '-f', 'old', `${v3}~1`); s.u('push', '-q', 'origin', 'old');
  const back = harold(s.ws, s.home, ['update', '--from', s.bare, '--ref', 'old']);
  assert.strictEqual(back.code, 0, back.err);
  assert.match(back.out, /already has it: its last update .* is newer and contains old\. Nothing to update\./);
  assert.match(read(P('bin/harold-agent-auth')), /# v3/);
  assert.strictEqual(JSON.parse(read(P('tools/upstream.json'))).commit, v3);
  // An edited file the starter then changes gets a .upstream copy; once merged to match, the next update removes it.
  write(U('bin/harold-format-check'), read(U('bin/harold-format-check')) + '\n# v4\n');
  s.commitUp('v4');
  harold(s.ws, s.home, ['update', '--from', s.bare]);
  assert.ok(fs.existsSync(P('bin/harold-format-check.upstream')));
  fs.copyFileSync(P('bin/harold-format-check.upstream'), P('bin/harold-format-check'));
  const again = harold(s.ws, s.home, ['update', '--from', s.bare]);
  assert.match(again.out, /stale \.upstream copies/);
  assert.ok(!fs.existsSync(P('bin/harold-format-check.upstream')));
  assert.match(again.out, /Everything Harold owns already matches the starter|deleted/);
});

test('update: seeds are created only when missing; "skip" in upstream.json keeps a path out; office/settings is never overwritten', () => {
  const s = setup();
  const P = r => path.join(s.ws, r), U = r => path.join(s.up, r);
  fs.rmSync(P('tools/jobs/housekeeping.json'));
  write(P('office/settings'), 'HAROLD_TZ="Europe/Lisbon"\n');
  const rec = JSON.parse(read(P('tools/upstream.json'))); rec.skip = ['tools/harnesses/']; write(P('tools/upstream.json'), JSON.stringify(rec));
  s.g('add', '-A'); s.g('commit', '-qm', 'local');
  write(U('tools/harnesses/added.json'), '{}\n');
  write(U('office/settings'), 'HAROLD_TZ="America/Chicago"\n');
  s.commitUp('v2');
  const r = harold(s.ws, s.home, ['update', '--from', s.bare]);
  assert.strictEqual(r.code, 0, r.err);
  assert.ok(fs.existsSync(P('tools/jobs/housekeeping.json')), 'a missing seed is created');
  assert.match(r.out, /added \(seed: yours from now on\) \(1\):\n  tools\/jobs\/housekeeping\.json/);
  assert.strictEqual(read(P('office/settings')), 'HAROLD_TZ="Europe/Lisbon"\n');
  assert.ok(!fs.existsSync(P('tools/harnesses/added.json')), 'skipped path untouched');
  assert.deepStrictEqual(JSON.parse(read(P('tools/upstream.json'))).skip, ['tools/harnesses/'], 'skip survives the record');
});

test('update fails cleanly when the starter cannot be fetched or has no manifest', () => {
  const s = setup();
  const bad = harold(s.ws, s.home, ['update', '--from', path.join(s.dir, 'nope.git')]);
  assert.strictEqual(bad.code, 2);
  assert.match(bad.err, /could not fetch/);
  fs.rmSync(path.join(s.up, 'tools/update-manifest.txt')); s.commitUp('no manifest');
  const r = harold(s.ws, s.home, ['update', '--from', s.bare]);
  assert.strictEqual(r.code, 2);
  assert.match(r.err, /has no tools\/update-manifest\.txt/);
  assert.strictEqual(s.g('status', '--porcelain').out, '');
});

test('boot says, in one line, when the starter has moved past the recorded update (never in jobs)', () => {
  const s = setup();
  const P = r => path.join(s.ws, r);
  const v1 = s.u('rev-parse', 'HEAD').out;
  write(P('tools/upstream.json'), JSON.stringify({ url: s.bare, ref: 'main', commit: v1, date: '2026-10-01' }));
  const start = id => JSON.stringify({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: 'SessionStart', source: 'startup' });
  let b = harold(s.ws, s.home, ['boot', '--via=claude'], {}, start('u1'));
  assert.ok(!/Harold update available/.test(b.out), 'current: no line');
  write(path.join(s.up, 'bin/harold-agent-auth'), read(path.join(s.up, 'bin/harold-agent-auth')) + '\n# v2\n');
  const v2 = s.commitUp('v2');
  fs.rmSync(P('office/logs/.sessions/upstream-check.json'), { force: true });
  b = harold(s.ws, s.home, ['boot', '--via=claude'], {}, start('u2'));
  assert.match(b.out, new RegExp(`Harold update available: the starter's main is at ${v2.slice(0, 7)}; this repository last updated from ${v1.slice(0, 7)} on 2026-10-01`));
  // Cached: no second look at the remote within the window (the cache is what is read).
  const cache = JSON.parse(read(P('office/logs/.sessions/upstream-check.json')));
  assert.strictEqual(cache.sha, v2);
  fs.rmSync(P('office/logs/.sessions/upstream-check.json'), { force: true });
  const job = harold(s.ws, s.home, ['boot', '--via=claude'], { HAROLD_JOB: '1' }, start('u3'));
  assert.ok(!/Harold update available/.test(job.out), 'scheduled jobs never check');
  assert.ok(!fs.existsSync(P('office/logs/.sessions/upstream-check.json')));
  // An unreachable starter: boot goes on, says nothing.
  write(P('tools/upstream.json'), JSON.stringify({ url: path.join(s.dir, 'gone.git'), ref: 'main', commit: v1 }));
  b = harold(s.ws, s.home, ['boot', '--via=claude'], {}, start('u4'));
  assert.strictEqual(b.code, 0);
  assert.ok(!/Harold update available/.test(b.out));
});

// ───────────── office/settings ─────────────
function plainWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-settings-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: copyFilter });
  const g = gitIn(ws);
  g('init', '-q'); g('config', 'user.email', 't@example.com'); g('config', 'user.name', 'T'); g('add', '-A'); g('commit', '-qm', 'init');
  return { dir, ws, home, g };
}

test('office/settings: committed, and read for HAROLD_* settings; the environment and ~/.harold/env override it', () => {
  const w = plainWorkspace();
  assert.notStrictEqual(w.g('check-ignore', '-q', 'office/settings').code, 0, 'office/settings must not be gitignored (it is a *.env file)');
  write(path.join(w.ws, 'office/settings'), '# mine\nexport HAROLD_TZ="Asia/Tokyo"\n');
  assert.match(harold(w.ws, w.home, ['check']).out, /^harold check — .* Asia\/Tokyo$/m, 'office/settings is read with nothing set on the machine');
  assert.match(harold(w.ws, w.home, ['check'], { HAROLD_TZ: 'Europe/London' }).out, /Europe\/London$/m, 'the environment wins');
  write(path.join(w.home, 'env'), 'export HAROLD_TZ="America/Denver"\n');
  assert.match(harold(w.ws, w.home, ['check'], { HAROLD_ENV_FILE: path.join(w.home, 'env') }).out, /America\/Denver$/m, '~/.harold/env overrides');
});

test('office/settings: credential-like names are never read, and a key there is refused at commit', () => {
  const w = plainWorkspace();
  write(path.join(w.ws, 'office/settings'), 'HAROLD_TZ="UTC"\nEXAMPLE_URL="https://x.example.com"\nHAROLD_API_KEY="x"\n');
  const c = harold(w.ws, w.home, ['check']);
  assert.match(c.out, /office\/settings is committed, so only non-secret HAROLD_\* settings are read from it; ignored: EXAMPLE_URL, HAROLD_API_KEY/);
  // Built at run time, so this file never trips a secret scan itself.
  write(path.join(w.ws, 'office/settings'), `HAROLD_TZ="UTC"\nEXAMPLE_SERVICE_KEY="${'sb_' + 'secret_'}abcdefghijklmnopqrstuvwxyz"\n`);
  assert.match(harold(w.ws, w.home, ['check']).out, /looks like it holds a credential/);
  const close = harold(w.ws, w.home, ['close', '--final']);
  assert.match(close.out + close.err, /refusing to commit: possible secrets in office\/settings/);
  assert.doesNotMatch(close.out + close.err, /work (was|is) saved/, 'a refused commit is never called saved');
  assert.match(close.out + close.err, /your work is NOT saved: close refused to commit it/);
  assert.match(w.g('status', '--porcelain').out, /office\/settings/, 'not committed');
});

test('the manifest never claims the operator\'s content, and every path it names exists in the starter', () => {
  const man = read(path.join(SRC, 'tools/update-manifest.txt')).split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
  const own = man.filter(l => !l.startsWith('!') && !l.startsWith('seed '));
  for (const p of own) {
    assert.ok(!/^(people\/|companies\/|projects\/|tasks\/|daily\/|research\/|archive\/|meetings\/|office\/(?!harness-wiring\.md$)|AGENTS\.md$|tools\/upstream\.json$)/.test(p), `manifest claims content: ${p}`);
    assert.ok(fs.existsSync(path.join(SRC, p.replace(/\*.*$/, ''))), `manifest names a path the starter does not have: ${p}`);
  }
  const rec = JSON.parse(read(path.join(SRC, 'tools/upstream.json')));
  assert.strictEqual(rec.ref, 'main');
  assert.strictEqual(rec.commit, null, 'the starter ships with no recorded update');
});

test('the update check set to "0" turns off only the look: update still runs', () => {
  const s = setup();
  const r = harold(s.ws, s.home, ['update', '--dry-run', '--from', s.bare], { HAROLD_UPDATE_CHECK: '0' });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.doesNotMatch(r.err, /refused/);
});
