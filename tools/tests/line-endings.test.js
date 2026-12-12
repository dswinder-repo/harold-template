#!/usr/bin/env node
/*
 * Line endings: Git for Windows checks text out with CRLF by default (core.autocrlf=true). .gitattributes holds every
 * text file to LF, so the scripts start and the frontmatter readers work after such a checkout.
 *
 *   node --test tools/tests/line-endings.test.js
 *
 * Each test clones a throwaway copy of this repository with core.autocrlf=true (as Git for Windows does) and runs the
 * scripts in the clone. The control clones the same copy without .gitattributes, to show the checkout really converts.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { SRC, REPO } = require('./fixture');
if (!SRC) return;   // the starter commit is not in this clone: skipped, with the reason (tools/tests/fixture.js)
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
const tmp = p => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); dirs.push(d); return d; };
const git = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });

function crlfClone(withAttributes) {
  const a = tmp('harold-eol-src-');
  fs.cpSync(SRC, a, { recursive: true, verbatimSymlinks: true, filter: s => path.basename(s) !== '.git' });
  const attrs = path.join(a, '.gitattributes');
  if (withAttributes) fs.copyFileSync(path.join(REPO, '.gitattributes'), attrs); else fs.rmSync(attrs, { force: true });
  git(a, 'init', '-q'); git(a, 'add', '-A');
  git(a, '-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'copy');
  const b = path.join(tmp('harold-eol-'), 'clone');
  const c = git(path.dirname(b), 'clone', '-q', '-c', 'core.autocrlf=true', a, b);
  assert.strictEqual(c.status, 0, c.stderr);
  return b;
}
const env = home => { const e = { ...process.env, HOME: home }; ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE'].forEach(k => delete e[k]); return e; };

test('with .gitattributes, a CRLF checkout gets LF text, and the scripts run', () => {
  const b = crlfClone(true), home = tmp('harold-eol-home-');
  const crlf = git(b, 'ls-files', '--eol').stdout.split('\n').filter(l => /\bw\/crlf\b/.test(l) && !/attr\/[^\t]*-text/.test(l));
  assert.deepStrictEqual(crlf, [], 'text files checked out with CRLF');
  const run = (cmd, args) => spawnSync(path.join(b, cmd), args, { cwd: b, encoding: 'utf8', env: env(home) });
  const lay = run('bin/harold', ['layout']);
  assert.doesNotMatch(lay.stderr, /\r|\\r'|No such file or directory/, lay.stderr);
  assert.strictEqual(lay.status, 0, lay.stdout + lay.stderr);
  const wire = run('bin/harold-playbook-wiring.js', ['check']);
  assert.match(wire.stdout, /every playbook is reachable from every harness/, wire.stdout + wire.stderr);
  const idx = run('bin/harold-index', ['--help']);   // a Python script, started through its shebang line
  assert.doesNotMatch(idx.stderr, /\\r'|No such file or directory/, idx.stderr);
  assert.strictEqual(idx.status, 0, idx.stdout + idx.stderr);
});

test('the control: without .gitattributes the same checkout gets CRLF and bin/harold cannot start', () => {
  const b = crlfClone(false);
  assert.ok(fs.readFileSync(path.join(b, 'bin/harold'), 'utf8').startsWith('#!/usr/bin/env node\r\n'), 'the checkout converted bin/harold to CRLF');
  const r = spawnSync(path.join(b, 'bin/harold'), ['layout'], { cwd: b, encoding: 'utf8', env: env(tmp('harold-eol-home-')) });
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /node(\r|\\r)/, 'the shebang reads node plus a carriage return');
});
