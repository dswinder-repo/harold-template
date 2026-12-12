#!/usr/bin/env node
/*
 * Tests for Project Pulse: `bin/harold pulse` and the PROJECT PULSE section of `bin/harold boot`.
 *
 *   node --test tests/pulse.test.js
 *
 * End to end in a throwaway copy of this repository (its own git repo with a fixed commit date, no remote,
 * HOME pointed at an empty directory), with HAROLD_NOW pinning "today". The procedure itself, and its parity
 * with the connector's harold_pulse, is unit-tested in tests/test_harold_index.py (PulseTest), which
 * tests/index.test.js runs.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { SRC } = require('./fixture'); // this repository, or in a workspace the starter's content with its machinery (tests/fixture.js)
if (!SRC) return;   // the starter commit is not in this clone: skipped, with the reason (tests/fixture.js)
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', 'graph.json', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot', '__pycache__']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'HAROLD_TODAY', 'HAROLD_STALE_DAYS', 'HAROLD_PULSE_DAYS', 'HAROLD_TZ'];
const COMMITTED = '2026-09-01T12:00:00Z';
function run(w, args, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: w.envFile, HAROLD_SESSION_ID: 'pulse-test', HAROLD_TZ: 'UTC', HAROLD_NOW: '2026-10-20T09:00:00', ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-pulse-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  const g = (a, env = {}) => spawnSync('git', a, { cwd: ws, encoding: 'utf8', env: { ...process.env, ...env } });
  g(['init', '-q']); g(['config', 'user.email', 'test@example.com']); g(['config', 'user.name', 'Test']);
  g(['add', '-A']); g(['commit', '-qm', 'init'], { GIT_AUTHOR_DATE: COMMITTED, GIT_COMMITTER_DATE: COMMITTED });
  const w = { dir, ws, home, envFile: path.join(home, 'env'), git: (...a) => g(a).stdout.trim() };
  return w;
}

const w = workspace();

// A project's manager is the `manager:` field in its page's frontmatter (blank = none).
function setManager(w, rel, session) {
  const f = path.join(w.ws, rel);
  const t = fs.readFileSync(f, 'utf8').replace(/^manager:.*\n/m, '');
  fs.writeFileSync(f, t.replace('---\n', `---\nmanager: ${session}\n`));
}

test('pulse: active is derived; quiet projects on one line, never nagged; a legacy status: active is ignored', () => {
  const r = run(w, ['pulse']);
  assert.strictEqual(r.code, 0, r.err);
  // The starter's map still says status: active on both; that is ignored. The example card is edited recently, but its own date is not activity: only the first commit (2026-09-01) is.
  assert.match(r.out, /^# Project pulse, 2026-10-20: 0 active, 2 quiet \(active: a manager on its page, or activity within 14 days\)\n/);
  assert.match(r.out, /\nQuiet \(not nagged; work there makes them active again\): Example Project, Harold \(this system\)\n/);
  assert.doesNotMatch(r.out, /no next step recorded|quiet \d+ days/);
  assert.match(r.out, /or activity within HAROLD_PULSE_DAYS \(14\) days/);
});

test('pulse --json, and --all lists each quiet project and the archived and autonomous ones', () => {
  const j = JSON.parse(run(w, ['pulse', '--json']).out);
  assert.strictEqual(j.today, '2026-10-20');
  assert.strictEqual(j.pulse_days, 14);
  assert.strictEqual(j.git, 'ok');
  assert.deepStrictEqual([j.active, j.quiet, j.managers, j.unmatched_managers], [0, 2, 0, undefined]);
  assert.match(j.boot, /^## Project pulse: 0 active \(0 with a manager\), 2 quiet;/);
  const ex = j.projects.find(p => p.name === 'Example Project');
  assert.deepStrictEqual([ex.status, ex.set_status, ex.quiet, ex.manager, ex.active_because, ex.days, ex.last.label, ex.last.date, ex.next_step_source],
    ['quiet', 'active', true, null, null, 49, 'commit', '2026-09-01', 'projects/example/Example Project.md (frontmatter)']);
  fs.appendFileSync(path.join(w.ws, 'office/projects.md'), '\n## Old Venture\n- folder: projects/old\n- status: archived\n\n## Watcher\n- folder: projects/watcher\n- status: autonomous (self-maintaining)\n');
  const all = run(w, ['pulse', '--all']);
  assert.match(all.out, /\nQuiet \(not nagged; work there makes them active again\):\n- Example Project — last activity 49 days ago \(commit 2026-09-01, "init"\)\n/);
  assert.match(all.out, /\nNot judged \(archived or autonomous\):\n- Old Venture \[archived\]\n- Watcher \[autonomous\]\n/);
  assert.doesNotMatch(run(w, ['pulse']).out, /Old Venture|Watcher/);
  w.git('checkout', 'office/projects.md');
});

test('activity: a commit to the project folder, and a daily note that links its card, make it active', () => {
  fs.writeFileSync(path.join(w.ws, 'projects/example/plan.txt'), 'draft\n');
  w.git('add', 'projects/example/plan.txt');
  spawnSync('git', ['commit', '-qm', 'feat: first plan for the example'], { cwd: w.ws, env: { ...process.env, GIT_AUTHOR_DATE: '2026-10-10T12:00:00Z', GIT_COMMITTER_DATE: '2026-10-10T12:00:00Z' } });
  assert.match(run(w, ['pulse']).out, /\nActive:\n- Example Project — last activity 10 days ago \(commit 2026-10-10, "feat: first plan for the example"\); next step: Send Jane Doe the signed NDA\n/);
  fs.writeFileSync(path.join(w.ws, 'daily/2026-10-18-work.md'), '# Work\n\nWent over the sample project with Jane.\n');   // an alias, no link: a daily note that only names it does not count
  assert.match(run(w, ['pulse']).out, /- Example Project — last activity 10 days ago \(commit 2026-10-10/);
  fs.writeFileSync(path.join(w.ws, 'daily/2026-10-18-work.md'), '# Work\n\nWent over [[Example Project]] with Jane.\n');   // links the card: counts
  assert.match(run(w, ['pulse']).out, /- Example Project — last activity 2 days ago \(daily note 2026-10-18, "Work"\)/);
  fs.rmSync(path.join(w.ws, 'daily/2026-10-18-work.md'));
  w.git('reset', '-q', '--hard', 'HEAD~1');
});

test('a manager named on the project page makes a project active; a blank manager field does not', () => {
  const card = JSON.parse(run(w, ['pulse', '--json']).out).projects.find(p => p.name === 'Example Project').card;
  assert.ok(card, 'the example project has a page');
  setManager(w, card, 'session_example');
  const r = run(w, ['pulse']);
  assert.match(r.out, /^# Project pulse, 2026-10-20: 1 active, 1 quiet/);
  assert.match(r.out, /\nActive:\n- Example Project — last activity 49 days ago \(commit 2026-09-01, "init"\); has a manager; next step: Send Jane Doe the signed NDA\n/);
  assert.match(r.out, /\nQuiet \(not nagged; work there makes them active again\): Harold \(this system\)\n/);
  assert.doesNotMatch(r.out, /Roster/);
  const b = run(w, ['boot', '--full'], { HAROLD_SESSION_ID: 'pulse-test-roster' });
  assert.match(b.out, /\n## Projects: 1 active, 1 quiet \(folders and aliases: .*where <topic>; activity and next steps: .*pulse\)\nActive: Example Project\n/);
  assert.doesNotMatch(b.out, /## Project pulse/, 'the pulse count line is not repeated');
  assert.match(run(w, ['check']).out, /\nprojects: 2 in map \(1 active, 1 quiet\)\n/);
  setManager(w, card, '');
  assert.match(run(w, ['pulse']).out, /^# Project pulse, 2026-10-20: 0 active, 2 quiet/);
  // A field copied from the format with its comment still reads as blank: the comment is never a manager.
  setManager(w, card, "  # session id of the project's manager, e.g. session_...; blank when none");
  const c = run(w, ['pulse']);
  assert.match(c.out, /^# Project pulse, 2026-10-20: 0 active, 2 quiet/);
  assert.doesNotMatch(c.out, /has a manager/);
  assert.match(run(w, ['check']).out, /\nprojects: 2 in map \(0 active, 2 quiet\)\n/);
  // A real session id followed by a comment is that session id.
  setManager(w, card, 'session_example   # set at launch');
  assert.match(run(w, ['pulse']).out, /^# Project pulse, 2026-10-20: 1 active, 1 quiet/);
  w.git('checkout', card);
});

test('boot prints the active names on one line and the counts, never the quiet projects; HAROLD_PULSE_DAYS comes from ~/.harold/env', () => {
  fs.appendFileSync(path.join(w.ws, 'office/projects.md'), '\n## Old Venture\n- folder: projects/old\n- status: archived\n');
  const b = run(w, ['boot', '--full']);
  assert.strictEqual(b.code, 0, b.err);
  assert.match(b.out, /\n## Projects: 0 active, 2 quiet, 1 archived or autonomous \([^)]*\)\nActive: none\n/);
  const section = b.out.slice(b.out.indexOf('\n## Projects'), b.out.indexOf('# FULL CONTEXT DUMP'));
  assert.doesNotMatch(section.split('\n\n')[0], /Example Project|Harold \(this system\)|Old Venture|quiet \d+ days|next step:/);
  w.git('checkout', 'office/projects.md');
  fs.writeFileSync(w.envFile, 'HAROLD_PULSE_DAYS=60\n');
  const b2 = run(w, ['boot', '--full'], { HAROLD_SESSION_ID: 'pulse-test-2' });
  assert.match(b2.out, /\n## Projects: 2 active, 0 quiet \([^)]*\)\nActive: Example Project, Harold \(this system\)\n/);
  assert.match(run(w, ['pulse']).out, /: 2 active, 0 quiet \(active: a manager on its page, or activity within 60 days\)/);
  fs.rmSync(w.envFile);
});

test('when pulse fails, boot counts only pages that name a manager as active (never the map\'s hand-set status) and says why', () => {
  const hi = path.join(w.ws, 'bin/harold-index');
  fs.renameSync(hi, hi + '.real');
  fs.writeFileSync(hi, "import os, runpy, sys\nif sys.argv[1:2] == ['pulse']: sys.stderr.write('pulse broke here\\n'); sys.exit(1)\nsys.argv[0] = os.path.abspath(__file__) + '.real'\nrunpy.run_path(sys.argv[0], run_name='__main__')\n");
  try {
    const b = run(w, ['boot', '--full'], { HAROLD_SESSION_ID: 'pulse-test-3' });
    assert.strictEqual(b.code, 0, b.err);
    assert.match(b.out, /\n## Projects: 0 active[^\n]*, 2 unknown[^\n]*\nderived status unavailable: pulse broke here \(active below means a page that names a manager; the rest are unknown until pulse runs\)\nActive: none\n/);
    // A page that names a manager is active; the map's own status: line is never read for it.
    const map = fs.readFileSync(path.join(w.ws, 'office/projects.md'), 'utf8');
    const page = (map.match(/^- \*\*card:\*\* `?([^`\n]+Example[^`\n]*\.md)`?/mi) || map.match(/card:\s*`?([^`\n]*Example[^`\n]*\.md)/i) || [])[1];
    assert.ok(page && fs.existsSync(path.join(w.ws, page)), `Example Project page not found (${page})`);
    {
      const f = path.join(w.ws, page);
      const t = fs.readFileSync(f, 'utf8');
      const put = v => fs.writeFileSync(f, /^manager:.*$/m.test(t) ? t.replace(/^manager:.*$/m, `manager: ${v}`) : t.replace(/^---\n/, `---\nmanager: ${v}\n`));
      put("  # session id of the project's manager, e.g. session_...; blank when none");
      assert.match(run(w, ['boot', '--full'], { HAROLD_SESSION_ID: 'pulse-test-3c' }).out, /\n## Projects: 0 active[^\n]*\n[^\n]*\nActive: none\n/, 'a copied comment is not a manager');
      put('session_x');
      const b2 = run(w, ['boot', '--full'], { HAROLD_SESSION_ID: 'pulse-test-3b' });
      assert.match(b2.out, /\n## Projects: 1 active[^\n]*, 1 unknown[^\n]*\n[^\n]*\nActive: Example Project\n/);
    }
    assert.match(b.out, /\n## Project pulse: unavailable \(pulse broke here\)\n/);
  } finally { fs.rmSync(hi); fs.renameSync(hi + '.real', hi); }
});
