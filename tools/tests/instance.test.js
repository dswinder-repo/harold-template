#!/usr/bin/env node
/*
 * the operator's own rules, checked against this workspace's real settings and content (the other test files run the
 * starter's tests on the starter's example content: fixture.js beside this file). This file is not part of the starter, so
 * `bin/harold update` never touches it.
 *
 *   node --test tools/tests/instance.test.js
 *
 * A throwaway copy of the workspace's machinery, settings and knowledge files (not the project folders), its own
 * git repo with no remote; HOME is an empty directory so no ~/.harold/env on this machine can mask a missing setting.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// The workspace root: the nearest folder above this file holding bin/harold-layout.json (tests live in tools/tests/ here).
const REPO = (() => { let d = __dirname; while (!fs.existsSync(path.join(d, 'bin', 'harold-layout.json')) && path.dirname(d) !== d) d = path.dirname(d); return d; })();
const layoutMod = require(path.join(REPO, 'bin/harold-layout.js'));
const LAYOUT = layoutMod.load(REPO);
const SETTINGS = layoutMod.settingsFile(REPO);
const top1 = p => p.split('/')[0];
const KEEP_TOP = new Set(['AGENTS.md', 'CLAUDE.md', 'bin', 'tools', '.gitignore', top1(SETTINGS), top1(LAYOUT.state), top1(LAYOUT.memory), top1(LAYOUT.dashboard),
  top1(LAYOUT.playbooks), top1(LAYOUT.tests), top1(LAYOUT.tasks), top1(LAYOUT.people), top1(LAYOUT.templates), top1(LAYOUT.daily)]);
const SKIP = new Set(['.git', 'node_modules', 'search.db', '.sessions', '.last-boot']);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-instance-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
fs.mkdirSync(ws); fs.mkdirSync(home);
for (const top of fs.readdirSync(REPO)) {
  if (!KEEP_TOP.has(top)) continue;
  fs.cpSync(path.join(REPO, top), path.join(ws, top), { recursive: true, filter: s => !SKIP.has(path.basename(s)) });
}
const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test'); g('add', '-A'); g('commit', '-qm', 'init');

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_NO_LOG_TYPES', 'HAROLD_TZ', 'LINEAR_TEAM_KEY', 'LINEAR_API_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
function harold(args, env = {}) {
  const clean = { ...process.env }; STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(ws, 'bin/harold'), ...args], { cwd: ws, encoding: 'utf8', timeout: 120000, input: '', env: { ...clean, HOME: home, HAROLD_ENV_FILE: path.join(home, 'none'), ...env } });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
const logRow = name => ['file', 'crm', JSON.stringify({ contact: name, action: 'log_interaction', payload: { type: 'meeting', subject: 'Weekly sync' } })];
const card = name => fs.readFileSync(path.join(ws, LAYOUT.people, `${name}.md`), 'utf8');

test('the settings file is committed and carries the zone, and no longer the Linear team key or the team no-log rule', () => {
  const s = fs.readFileSync(path.join(REPO, SETTINGS), 'utf8');
  assert.doesNotMatch(s, /^HAROLD_NO_LOG_TYPES=/m, 'the team no-log rule was retired on 2026-11-17');
  assert.doesNotMatch(s, /^HAROLD_NO_CADENCE_TYPES=/m, 'only people with a warmth value are tracked; the no-cadence setting is retired');
  assert.doesNotMatch(s, /^HAROLD_(BRIEF_TIME|CHECKS)=/m, 'the scheduler owns the brief time, and the site check is removed');
  assert.match(s, /^HAROLD_TZ="America\/New_York"$/m);
  assert.doesNotMatch(s, /^LINEAR_TEAM_KEY=/m, 'the Linear sync is off, so no team key is set');
  assert.notStrictEqual(spawnSync('git', ['check-ignore', '-q', SETTINGS], { cwd: REPO }).status, 0, `${SETTINGS} must not be gitignored`);
  assert.match(harold(['check']).out, /^harold check — .* America\/New_York$/m);
});

test('team contacts are filed like anyone else: a team card gets its interaction logged', () => {
  const team = fs.readdirSync(path.join(ws, LAYOUT.people)).map(f => f.replace(/\.md$/, '')).filter(n => /^(category|type):\s*team\s*$/m.test(card(n)));
  assert.ok(team.length >= 1, 'no team cards found');
  const r = harold(logRow(team[0]));
  assert.strictEqual(r.code, 0, `${team[0]}: ${r.out}${r.err}`);
});
