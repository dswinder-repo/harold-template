#!/usr/bin/env node
/*
 * The oldest runtimes the README promises, Node 18 and Python 3.8, are the ones the code is held to.
 *
 *   node --test tools/tests/oldest-runtime.test.js
 *
 * 1. The README's stated minimums are the ones tools/tests/oldest.sh runs the whole suite on.
 * 2. Every Python file in bin/ and tools/ compiles under the oldest Python, and the Python unit tests pass there. A newer
 *    Python cannot stand in: it accepts syntax 3.8 rejects (an f-string reusing its own quotes inside a {} needs 3.12)
 *    even when asked to parse as 3.8. Skipped, with the reason, when no Python 3.8 is found (on PATH, through uv or
 *    pyenv); tools/tests/oldest.sh fetches it and runs everything, Node 18 included.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const TESTS = __dirname;
const script = fs.readFileSync(path.join(TESTS, 'oldest.sh'), 'utf8');
const NODE_MIN = (script.match(/\bNODE_MIN=(\d+)/) || [])[1];
const PY_MIN = (script.match(/\bPY_MIN=([\d.]+)/) || [])[1];

function oldestPython() {
  const ok = p => p && spawnSync(p, ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], { encoding: 'utf8' }).stdout === `${PY_MIN}\n` ? p : null;
  const which = spawnSync('sh', ['-c', `command -v python${PY_MIN}`], { encoding: 'utf8' }).stdout.trim();
  const uv = spawnSync('uv', ['python', 'find', PY_MIN], { encoding: 'utf8' });
  const pyenv = spawnSync('pyenv', ['prefix', PY_MIN], { encoding: 'utf8' });
  return ok(which) || ok(uv.status === 0 && uv.stdout.trim()) || ok(pyenv.status === 0 && path.join(pyenv.stdout.trim(), 'bin', `python${PY_MIN}`));
}

test('the README promises the minimums oldest.sh tests on', t => {
  assert.ok(NODE_MIN && PY_MIN, 'oldest.sh names NODE_MIN and PY_MIN');
  const readme = fs.existsSync(path.join(REPO, 'README.md')) ? fs.readFileSync(path.join(REPO, 'README.md'), 'utf8') : '';
  const m = readme.match(/Node (\d+) or newer and Python ([\d.]+) or newer/);
  if (!m) return t.skip('this README states no runtime minimums');
  assert.deepStrictEqual([m[1], m[2]], [NODE_MIN, PY_MIN], 'README minimums match oldest.sh');
});

test('every Python file compiles, and the Python tests pass, on the oldest Python promised', t => {
  const py = oldestPython();
  if (!py) return t.skip(`no Python ${PY_MIN} here: run sh tools/tests/oldest.sh, which fetches it`);
  const files = spawnSync('git', ['ls-files', '-z', '--', 'bin', 'tools'], { cwd: REPO, encoding: 'utf8' }).stdout.split('\0').filter(Boolean)
    .filter(f => f.endsWith('.py') || (!/\.\w+$/.test(f) && /^#!.*python/.test(fs.readFileSync(path.join(REPO, f), 'utf8').split('\n')[0])));
  assert.ok(files.includes('bin/harold-index'), 'bin/harold-index is among the files checked');
  const c = spawnSync(py, ['-c', 'import sys\nfor f in sys.argv[1:]: compile(open(f, encoding="utf-8").read(), f, "exec")', ...files], { cwd: REPO, encoding: 'utf8' });
  assert.strictEqual(c.status, 0, `does not compile on Python ${PY_MIN}:\n${c.stderr}`);
  const u = spawnSync(py, ['-m', 'unittest', 'discover', '-s', TESTS, '-p', 'test_*.py'], { cwd: REPO, encoding: 'utf8', timeout: 300000 });
  assert.strictEqual(u.status, 0, `Python tests fail on ${PY_MIN}:\n${(u.stderr || '').slice(-3000)}`);
});
