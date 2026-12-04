#!/usr/bin/env node
/*
 * Checks built into bin/harold close from the fix list (1 Dec 2026). All are warnings: close saves either way.
 *   - the pull merges, not rebases, when local history holds a merge commit
 *   - a project with a live manager whose page is more than a day behind its newest daily note
 *   - a "Waiting on the operator" item on a project page with no open task card
 *   - a changed record whose headings do not match its format in playbooks/record-formats/
 *
 * Each test builds a small workspace from this repository's own machinery (bin/, playbooks/, office settings),
 * with a local bare repository as origin and HOME pointed at an empty directory. Needs python3 for the format check.
 *
 *   node --test tools/tests/close-checks.test.js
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
function run(w, args, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  Object.keys(clean).filter(k => k.startsWith('HAROLD_PATH_')).forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'UTC', ...env },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const put = (w, rel, text) => { const f = path.join(w.ws, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const copy = (rel, w) => { const src = path.join(REPO, rel); if (fs.existsSync(src)) fs.cpSync(src, path.join(w.ws, rel), { recursive: true, filter: s => !/(^|\/)(search\.db|node_modules|\.git)$/.test(s) }); };

const PROJECT_MAP = `# Project map

## Atlas
- folder: projects/Atlas
- card: projects/Atlas/Atlas.md
- status: active
- type: venture
- aliases: Atlas, the atlas
`;
const page = (updated, waiting = 'nothing', manager = 'session_abc') => `---
tags: [project]
status: active
type: venture
folder: projects/Atlas
aliases: [Atlas]
last_updated: ${updated}
manager: ${manager}
---

# Atlas

## Goal

Make the atlas.

## Current Status

_Updated ${updated} by the manager_

- **Where it stands:** going.
- **Waiting on the operator:** ${waiting}
- **Next step:** keep going.

## Details

Things.
`;

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-checks-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home'), bare = path.join(dir, 'origin.git');
  fs.mkdirSync(ws); fs.mkdirSync(home);
  const w = { dir, ws, home, bare, g: (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' }) };
  for (const rel of ['bin', 'playbooks', 'AGENTS.md', 'CLAUDE.md', 'office/settings', 'office/fixes.md', 'tools/jobs', 'tools/upstream.json', 'tools/update-manifest.txt']) copy(rel, w);
  put(w, 'office/projects.md', PROJECT_MAP);
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-01'));
  for (const d of ['tasks', 'people', 'companies', 'research/meetings']) put(w, `${d}/.gitkeep`, '');
  put(w, 'daily/2026-11-20-atlas-start.md', '---\ntags: [daily]\ndate: 2026-11-20\nproject: Atlas\n---\n\n# Atlas start\n');
  w.g('init', '-q', '-b', 'main'); w.g('config', 'user.email', 'test@example.com'); w.g('config', 'user.name', 'Test');
  w.g('add', '-A'); w.g('commit', '-qm', 'init');
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
  w.g('remote', 'add', 'origin', bare); w.g('push', '-q', '-u', 'origin', 'main'); w.g('fetch', '-q', 'origin'); w.g('remote', 'set-head', 'origin', 'main');
  const chk = JSON.parse(run(w, ['check', '--json']).out);
  w.today = chk.today.iso;
  run(w, ['boot']);
  return w;
}
const commit = (w, msg) => { w.g('add', '-A'); w.g('commit', '-qm', msg); };
// A daily note for today, so the unrelated "no daily note" warning stays out of the way.
const dailyToday = w => put(w, `daily/${w.today}-checks.md`, `---\ntags: [daily]\ndate: ${w.today}\nproject: global\n---\n\n# Checks\n\nWorked.\n`);

test('close merges, not rebases, when local history holds a merge commit', () => {
  const w = workspace();
  // origin moves on in another clone
  const other = path.join(w.dir, 'other');
  spawnSync('git', ['clone', '-q', w.bare, other]);
  const og = (...a) => spawnSync('git', a, { cwd: other, encoding: 'utf8' });
  og('config', 'user.email', 'o@example.com'); og('config', 'user.name', 'Other');
  fs.writeFileSync(path.join(other, 'from-origin.md'), 'origin\n'); og('add', '-A'); og('commit', '-qm', 'origin change'); og('push', '-q', 'origin', 'main');
  // locally: a branch merged with a merge commit, not on origin
  w.g('checkout', '-q', '-b', 'side'); put(w, 'side.md', 'side\n'); commit(w, 'side work');
  w.g('checkout', '-q', 'main'); put(w, 'main-only.md', 'main\n'); commit(w, 'main work');
  w.g('merge', '-q', '--no-ff', '-m', 'merge side', 'side');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /pull skipped/);
  assert.match(r.out, /pulled 1 file/);
  const origin = spawnSync('git', ['--git-dir', w.bare, 'rev-parse', 'refs/heads/main'], { encoding: 'utf8' }).stdout.trim();
  assert.strictEqual(origin, w.g('rev-parse', 'HEAD').stdout.trim(), 'everything reached origin');
  assert.ok(fs.existsSync(path.join(w.ws, 'from-origin.md')), "origin's change came in");
  assert.ok(Number(w.g('rev-list', '--merges', '--count', 'HEAD').stdout) >= 1, 'the local merge commit is kept');
});

test('a live manager whose project page is over a day behind its newest daily note: warned', () => {
  const w = workspace();
  put(w, 'daily/2026-12-01-atlas-more.md', '---\ntags: [daily]\ndate: 2026-12-01\nproject: Atlas\n---\n\n# Atlas more\n');
  put(w, 'projects/Atlas/Atlas.md', page('2026-11-25'));
  commit(w, 'stale page');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.match(r.out, /behind their manager's newest daily note.*Atlas \(page 2026-11-25, newest note 2026-12-01\)/);
});

test('a page within a day of its newest note, or a project with no live manager: no warning', () => {
  const w = workspace();
  put(w, 'daily/2026-12-01-atlas-more.md', '---\ntags: [daily]\ndate: 2026-12-01\nproject: Atlas\n---\n\n# Atlas more\n');
  put(w, 'projects/Atlas/Atlas.md', page('2026-11-30'));
  dailyToday(w); commit(w, 'ok page');
  assert.doesNotMatch(run(w, ['close']).out, /behind their manager/);
  const w2 = workspace();   // a blank manager: field means no live manager
  put(w2, 'daily/2026-12-01-atlas-more.md', '---\ntags: [daily]\ndate: 2026-12-01\nproject: Atlas\n---\n\n# Atlas more\n');
  put(w2, 'projects/Atlas/Atlas.md', page('2026-11-01', 'nothing', ''));
  dailyToday(w2); commit(w2, 'no manager');
  assert.doesNotMatch(run(w2, ['close']).out, /behind their manager/);
});

test('"Waiting on the operator" with no open task card is warned; with a matching card it is not', () => {
  const w = workspace();
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-01', 'his decision on the printing vendor'));
  dailyToday(w); commit(w, 'waiting');
  assert.match(run(w, ['close']).out, /"Waiting on the operator" item\(s\) with no open task card.*Atlas: "his decision on the printing vendor"/);
  put(w, 'tasks/Decide printing vendor.md', '---\ntags: [task]\nid: H-1\ntitle: Decide the printing vendor\nproject: Atlas\ndue:\nurgency: medium\nstatus: open\ncreated: 2026-12-01\n---\n# Decide the printing vendor\n');
  commit(w, 'task');
  assert.doesNotMatch(run(w, ['close']).out, /Waiting on the operator" item/);
});

test('"Waiting on the operator" on a quiet project (no manager, no recent work) is never warned', () => {
  const w = workspace();
  w.g('rm', '-q', 'daily/2026-11-20-atlas-start.md');
  put(w, 'daily/2026-09-01-atlas-start.md', '---\ntags: [daily]\ndate: 2026-09-01\nproject: Atlas\n---\n\n# Atlas start\n');
  put(w, 'projects/Atlas/Atlas.md', page('2026-09-01', 'is the printing vendor still being worked?', ''));
  dailyToday(w); commit(w, 'quiet');
  assert.doesNotMatch(run(w, ['close']).out, /Waiting on the operator" item/);
});

test('a changed record whose headings do not match its format is warned', () => {
  const w = workspace();
  put(w, 'people/Pat Example.md', '---\ntags: [person]\nlast_updated: 2026-12-01\n---\n# Pat Example\n\n## random notes\n\nSomething.\n');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.match(r.out, /Record format \(playbooks\/record-formats\/\): people\/Pat Example\.md: sections missing: /);
});

test('a rule rewritten after the session booted is listed once, so a long-running session re-reads it', () => {
  const w = workspace();
  // another session rewrites a playbook on origin after this session booted
  const other = path.join(w.dir, 'other');
  spawnSync('git', ['clone', '-q', w.bare, other]);
  const og = (...a) => spawnSync('git', a, { cwd: other, encoding: 'utf8' });
  og('config', 'user.email', 'o@example.com'); og('config', 'user.name', 'Other');
  fs.appendFileSync(path.join(other, 'playbooks/README.md'), '\nA new rule.\n'); og('add', '-A'); og('commit', '-qm', 'rule change'); og('push', '-q', 'origin', 'main');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.match(r.out, /rules changed since you last read them: re-read playbooks\/README\.md/);
  dailyToday(w); fs.appendFileSync(path.join(w.ws, `daily/${w.today}-checks.md`), '\nMore.\n');
  assert.doesNotMatch(run(w, ['close']).out, /rules changed since you last read them/, 'listed once, not on every close');
});

test('close commits but never pushes while origin looks like the public starter, and says so', () => {
  const w = workspace();
  const starter = path.join(w.dir, 'harold-template.git');
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', starter]);
  w.g('remote', 'set-url', 'origin', starter); w.g('push', '-q', '-u', 'origin', 'main');
  const before = spawnSync('git', ['rev-parse', 'main'], { cwd: starter, encoding: 'utf8' }).stdout.trim();
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 0, 'saved locally is not a failure');
  assert.match(r.out, /NOT PUSHED: origin is the public Harold starter/);
  assert.match(r.out, /remote set-url origin <your private repo URL>/);
  assert.strictEqual(spawnSync('git', ['rev-parse', 'main'], { cwd: starter, encoding: 'utf8' }).stdout.trim(), before, 'nothing was pushed to the starter');
  assert.notStrictEqual(w.g('rev-parse', 'HEAD').stdout.trim(), before, 'the work was committed locally');
});
