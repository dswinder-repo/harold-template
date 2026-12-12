#!/usr/bin/env node
/*
 * Every frontmatter value Harold writes reads back as written, in valid YAML: a role "CEO: Africa & Middle East", a
 * label "@founder", a location "#1 Main St", a company "Acme, Inc.", a task title with a colon and a hash, a daily
 * note's session name starting with "@". bin/harold-format-check fails a record whose frontmatter is not valid YAML, task
 * cards and daily notes included, and close lists it. Task files: a title that differs from another card's only in
 * letter case gets its own file, and a renamed task's file is renamed to match.
 *
 *   node --test tools/tests/yaml-frontmatter.test.js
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
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION'];

function run(w, args, env = {}) {
  const e = { ...process.env }; STRIP.forEach(k => delete e[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...e, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-yaml-')); dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home'); fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) });
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test'); g('add', '-A'); g('commit', '-qm', 'init');
  const w = { ws, home, g };
  w.rows = JSON.parse(run(w, ['layout', '--json']).out).rows;
  return w;
}
const home = (w, key) => w.rows.find(r => r.key === key).path;
// The frontmatter as harold-format-check reads it, plus its YAML problems.
function fm(w, rel) {
  const py = `import importlib.machinery, importlib.util, json, re, sys
l = importlib.machinery.SourceFileLoader('hfc', sys.argv[1]); m = importlib.util.module_from_spec(importlib.util.spec_from_loader('hfc', l)); l.exec_module(m)
t = open(sys.argv[2], encoding='utf-8').read()
b = re.match(r'---\\n(.*?)\\n---', t, re.S)
print(json.dumps({'fm': m.frontmatter(t), 'problems': m.frontmatter_problems(b.group(1)) if b else ['none']}))`;
  const r = spawnSync('python3', ['-c', py, path.join(w.ws, 'bin/harold-format-check'), path.join(w.ws, rel)], { cwd: w.ws, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
const formatCheck = (w, ...files) => spawnSync('python3', [path.join(w.ws, 'bin/harold-format-check'), '--base', 'HEAD', ...files], { cwd: w.ws, encoding: 'utf8' });

test('contact cards: every value written reads back as written, in valid YAML', () => {
  const w = workspace();
  const p = { role: 'CEO: Africa & Middle East', location: '#1 Main St', org: 'Acme, Inc.', labels: ['@founder', 'board, advisory'], website: '"quoted" site' };
  const c = run(w, ['file', 'crm', JSON.stringify({ contact: 'Ada Obi', action: 'upsert_contact', payload: p })]);
  assert.strictEqual(c.code, 0, c.out + c.err);
  const rel = `${home(w, 'people')}/Ada Obi.md`;
  let r = fm(w, rel);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.fm.role, 'CEO: Africa & Middle East');
  assert.strictEqual(r.fm.location, '#1 Main St');
  assert.strictEqual(r.fm.website, '"quoted" site');
  assert.strictEqual(r.fm.company, '[[Acme, Inc.]]');
  assert.match(fs.readFileSync(path.join(w.ws, rel), 'utf8'), /\*\* at \[\[Acme, Inc\.\]\]/, 'the body keeps the plain link');
  // Edited in place: the changed lines go through the same quoting.
  const u = run(w, ['file', 'crm', JSON.stringify({ contact: 'Ada Obi', action: 'upsert_contact', payload: { role: 'COO: Ops #2', org: 'Beta: Holdings', labels: ['@founder', 'board, advisory'] } })]);
  assert.strictEqual(u.code, 0, u.out + u.err);
  r = fm(w, rel);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.fm.role, 'COO: Ops #2');
  assert.strictEqual(r.fm.company, '[[Beta: Holdings]]');
  assert.match(fs.readFileSync(path.join(w.ws, rel), 'utf8'), /^labels: \["@founder", "board, advisory"\]$/m);
  const co = run(w, ['file', 'crm', JSON.stringify({ contact: 'Gamma: Labs', action: 'upsert_contact', kind: 'company', payload: { location: '@HQ', category: 'partner' } })]);
  assert.strictEqual(co.code, 0, co.out + co.err);
  const crel = fs.readdirSync(path.join(w.ws, home(w, 'companies'))).find(f => f.startsWith('Gamma'));
  assert.ok(crel, 'company card written');
  r = fm(w, `${home(w, 'companies')}/${crel}`);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.fm.location, '@HQ');
});

test('task cards and daily notes: valid YAML; a case clash gets its own file; a renamed task\'s file follows its title', () => {
  const w = workspace();
  const t1 = run(w, ['task', 'create', 'Plan: Q1 #2 for @founder', '--project', 'global']);
  assert.strictEqual(t1.code, 0, t1.out + t1.err);
  const tasks = home(w, 'tasks');
  const ref1 = t1.out.match(/\b(H-\d+)\b/)[1];
  const f1 = `${tasks}/Plan - Q1 2 for @founder.md`;
  assert.ok(fs.existsSync(path.join(w.ws, f1)), t1.out);
  let r = fm(w, f1);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.fm.title, 'Plan: Q1 #2 for @founder');
  // Another title whose file name differs only in capitals: its own file, ending with its ref.
  const t2 = run(w, ['task', 'create', 'PLAN - q1 2 FOR @founder', '--project', 'global']);
  assert.strictEqual(t2.code, 0, t2.out + t2.err);
  const ref2 = t2.out.match(/\b(H-\d+)\b/)[1];
  assert.ok(fs.existsSync(path.join(w.ws, `${tasks}/PLAN - q1 2 FOR @founder (${ref2}).md`)), fs.readdirSync(path.join(w.ws, tasks)).join(', '));
  assert.ok(fs.existsSync(path.join(w.ws, f1)), 'the first card is untouched');
  // Renamed: the file follows the title, and the title stays valid YAML.
  const up = run(w, ['task', 'update', ref1, '--title', '[question] Which vendor: A or B?']);
  assert.strictEqual(up.code, 0, up.out + up.err);
  const f3 = `${tasks}/question Which vendor - A or B.md`;
  assert.ok(fs.existsSync(path.join(w.ws, f3)) && !fs.existsSync(path.join(w.ws, f1)), fs.readdirSync(path.join(w.ws, tasks)).join(', '));
  assert.match(up.out, /question Which vendor - A or B\.md/);
  r = fm(w, f3);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.fm.title, '[question] Which vendor: A or B?');
  // A daily note whose session name starts with "@" and had a colon (kept as the file's name, " - " for the colon).
  const d = run(w, ['file', 'daily', '@ops: Launch', 'did a thing']);
  assert.strictEqual(d.code, 0, d.out + d.err);
  const dn = fs.readdirSync(path.join(w.ws, home(w, 'daily'))).find(f => /@ops - Launch\.md$/.test(f));
  assert.ok(dn, 'daily note named as written');
  r = fm(w, `${home(w, 'daily')}/${dn}`);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.fm.session, '@ops - Launch');
});

test('format-check fails invalid YAML frontmatter on any record, task cards and daily notes included, and close lists it', () => {
  const w = workspace();
  const tasks = home(w, 'tasks'), daily = home(w, 'daily');
  fs.mkdirSync(path.join(w.ws, tasks), { recursive: true }); fs.mkdirSync(path.join(w.ws, daily), { recursive: true });
  fs.writeFileSync(path.join(w.ws, tasks, 'Broken.md'), '---\ntags: [task]\nid: H-900\ntitle: CEO: Africa & Middle East\nproject: global\nstatus: open\n---\n# Broken\n');
  fs.writeFileSync(path.join(w.ws, daily, '2026-01-01 Broken.md'), '---\ntags: [daily]\ndate: 2026-01-01\nsession: PM: Launch\npeople: [[A]], [[B]]\n---\n# 2026-01-01 — Broken\n');
  fs.writeFileSync(path.join(w.ws, tasks, 'Fine.md'), '---\ntags: [task]\nid: H-901\ntitle: "CEO: Africa & Middle East"\nlocation: "#1 Main St"\nlabel: "@founder"\nproject: global\nstatus: open\n---\n# Fine\n');
  const r = formatCheck(w, `${tasks}/Broken.md`, `${daily}/2026-01-01 Broken.md`, `${tasks}/Fine.md`);
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /FAIL .*Broken\.md\n\s+FAIL frontmatter is not valid YAML: line 3 \(title\): an unquoted ": "/);
  assert.match(r.stdout, /2026-01-01 Broken\.md\n\s+FAIL frontmatter is not valid YAML: line 3 \(session\): an unquoted ": " \(quote the value\); line 4 \(people\): text after a closing bracket/);
  assert.match(r.stdout, /ok +\S*Fine\.md/);
  const c = run(w, ['close']);
  assert.match(c.out + c.err, /Broken\.md: frontmatter is not valid YAML/);
});
