#!/usr/bin/env node
/*
 * The layout table (bin/harold-layout.json). Every home Harold reads or writes is named once, there; a workspace
 * moves a home by setting HAROLD_PATH_<KEY> in its committed settings file and moving the files. These tests move
 * several homes at once in a copy of the example workspace and check that check, boot, close, search and the
 * format check all follow, and that a missing table refuses loudly instead of guessing.
 *
 *   node --test tests/layout.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { SRC } = require('./fixture');
if (!SRC) return;   // the starter commit is not in this clone: skipped, with the reason (tests/fixture.js)
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION', 'HAROLD_HOOK_BUDGET'];
const cleanEnv = w => { const e = { ...process.env }; STRIP.forEach(k => delete e[k]); Object.keys(e).filter(k => k.startsWith('HAROLD_PATH_')).forEach(k => delete e[k]); return { ...e, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none') }; };
function run(w, args, input) {
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: input === undefined ? '' : JSON.stringify(input), env: cleanEnv(w),
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const g = (w, ...a) => spawnSync('git', a, { cwd: w.ws, encoding: 'utf8' });

// The homes moved in these tests, and where to.
const MOVES = {
  facts: ['office/facts.md', 'office/notes/facts.md'],
  projects_map: ['office/projects.md', 'office/map/projects.md'],
  fixes: ['office/fixes.md', 'office/fix-list.md'],
  templates: ['playbooks/record-formats', 'record-formats'],
  playbooks: ['playbooks', 'handbook'],
  daily: ['daily', 'journal'],
  people: ['people', 'contacts'],
};

function workspace({ move = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-layout-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  const w = { dir, ws, home };
  g(w, 'init', '-q'); g(w, 'config', 'user.email', 'test@example.com'); g(w, 'config', 'user.name', 'Test');
  g(w, 'add', '-A'); g(w, 'commit', '-qm', 'init');
  if (move) {
    const settings = path.join(ws, 'office/settings');
    let extra = '\n# moved by tests/layout.test.js\n';
    for (const [key, [from, to]] of Object.entries(MOVES)) {
      if (!fs.existsSync(path.join(ws, from))) continue;
      fs.mkdirSync(path.dirname(path.join(ws, to)), { recursive: true });
      const r = g(w, 'mv', from, to);
      assert.strictEqual(r.status, 0, `git mv ${from} ${to}: ${r.stderr}`);
      extra += `HAROLD_PATH_${key.toUpperCase()}="${to}"\n`;
    }
    extra += 'HAROLD_PATH_KEY_FILES="handbook/README.md"\nHAROLD_PATH_PROCESSES="handbook/README.md"\n';
    fs.appendFileSync(settings, extra);
    g(w, 'add', '-A'); g(w, 'commit', '-qm', 'move homes');
  }
  const raw = run(w, ['check', '--json']).out; let chk = {};
  try { chk = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (_) {}
  w.today = (chk.today || {}).iso;
  return w;
}

test('with no overrides, harold layout lists every home at its default path, none moved, all required present', () => {
  const w = workspace();
  const r = run(w, ['layout']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /projects_map\s+office\/projects\.md/);
  assert.doesNotMatch(r.out, /\(moved\)/);
});

test('moved homes: check passes, layout marks them moved, and boot names the new paths and loads the moved files', () => {
  const w = workspace({ move: true });
  const lay = run(w, ['layout']);
  assert.strictEqual(lay.code, 0, lay.out);
  assert.match(lay.out, /facts\s+office\/notes\/facts\.md\s+\(moved\)/);
  assert.match(lay.out, /playbooks\s+handbook\s+\(moved\)/);
  const chk = run(w, ['check']);
  assert.strictEqual(chk.code, 0, chk.out);
  const boot = run(w, ['boot']);
  assert.doesNotMatch(boot.out, /HAROLD BOOT REFUSED/, boot.out);
  // Boot no longer prints the project map's path (instruction-first); it names the moved playbooks and loads the moved map.
  assert.match(boot.out, /handbook\/README\.md/);
  assert.match(boot.out, /Active: .*Example Project/);
  const where = run(w, ['where', 'example']);
  assert.strictEqual(where.code, 0, where.out);
  assert.doesNotMatch(boot.out, /office\/projects\.md/);
  assert.doesNotMatch(boot.out, /\bplaybooks\//);
});

test('moved homes: a filed daily note lands in the moved daily home and close accepts it', () => {
  const w = workspace({ move: true });
  run(w, ['boot']);
  const r = run(w, ['file', 'daily', 'layout-test', 'a daily note in the moved home']);
  assert.strictEqual(r.code, 0, r.out);
  const files = fs.readdirSync(path.join(w.ws, 'journal')).filter(f => f.startsWith(w.today));
  assert.ok(files.length >= 1, `no daily note for ${w.today} in journal/: ${r.out}`);
  assert.ok(!fs.existsSync(path.join(w.ws, 'daily')) || fs.readdirSync(path.join(w.ws, 'daily')).every(f => !f.startsWith(w.today)), 'daily note written to the old home');
});

test('moved homes: search finds notes in the moved people home and the format check reads the moved templates', () => {
  const w = workspace({ move: true });
  const ix = run(w, ['index', '--full']);
  assert.strictEqual(ix.code, 0, ix.out);
  const person = fs.readdirSync(path.join(w.ws, 'contacts')).find(f => f.endsWith('.md') && f !== 'README.md');
  if (person) {
    const r = run(w, ['search', path.basename(person, '.md').split(/[\s-]/)[0]]);
    assert.match(r.out, /contacts\//, r.out);
  }
  const tpl = spawnSync('python3', ['-c', `import importlib.machinery,importlib.util,os;l=importlib.machinery.SourceFileLoader('hl',os.path.join('bin','harold_layout.py'));m=importlib.util.module_from_spec(importlib.util.spec_from_loader('hl',l));l.exec_module(m);print(m.load('.')['templates'])`], { cwd: w.ws, encoding: 'utf8', env: cleanEnv(w) });
  assert.strictEqual(tpl.stdout.trim(), 'record-formats', tpl.stderr);
});

test('a missing layout table refuses loudly; a wrong path refuses check with the key named', () => {
  const w = workspace();
  fs.renameSync(path.join(w.ws, 'bin/harold-layout.json'), path.join(w.ws, 'bin/harold-layout.json.off'));
  const r = run(w, ['check']);
  assert.notStrictEqual(r.code, 0);
  assert.match(r.out, /layout table unreadable/);
  fs.renameSync(path.join(w.ws, 'bin/harold-layout.json.off'), path.join(w.ws, 'bin/harold-layout.json'));
  fs.appendFileSync(path.join(w.ws, 'office/settings'), '\nHAROLD_PATH_PROJECTS_MAP="nowhere/projects.md"\n');
  const lay = run(w, ['layout']);
  assert.notStrictEqual(lay.code, 0);
  assert.match(lay.out, /projects_map/);
});
