#!/usr/bin/env node
/*
 * Tests for the CRM pieces of the starter that need no database.
 *
 *   node --test tests/crm.test.js
 *
 * 1. Contacts are cards: `harold file crm` logs an interaction on the person or company card (Timeline line and
 *    last_contact), upserts card fields, and `harold close` warns about a contact touched in today's daily note whose
 *    card does not show today. `harold cold` lists people whose last_contact is older than their warmth allows.
 *
 * Each workspace is a throwaway copy of this repository (its own git repo, no remote), with HOME
 * pointed at an empty directory.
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
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
function run(w, args, input, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: input === undefined ? '' : JSON.stringify(input),
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-crm-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, filter: s => !SKIP.has(path.basename(s)) && !/\/harold\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
  g('add', '-A'); g('commit', '-qm', 'init');
  const w = { dir, ws, home };
  const chk = JSON.parse(run(w, ['check', '--json']).out);
  w.today = chk.today.iso;
  return w;
}
const stop = id => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: 'Stop', permission_mode: 'default', stop_hook_active: false });
const start = id => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: 'SessionStart', permission_mode: 'default', source: 'startup' });
function teamCard(w, name) {
  fs.writeFileSync(path.join(w.ws, 'vault/people', `${name}.md`), `---\ntags: [person]\ntype: team\nlabels: []\ncompany: Example Co\nrole: Engineer\nwarmth:\nstatus: active\ncrm: yes\nlast_updated: ${w.today}\n---\n\n# ${name}\n\nColleague. Talked through the release plan.\n`);
  fs.writeFileSync(path.join(w.ws, `vault/daily/${w.today}-crm-test.md`), `# ${w.today} crm test\n\nTalked with ${name}.\n`);
}

const read = (w, rel) => fs.readFileSync(path.join(w.ws, rel), 'utf8');
const log = (w, contact, payload, extra = {}) => run(w, ['file', 'crm', JSON.stringify({ contact, action: 'log_interaction', payload, ...extra })]);

test('file crm log_interaction writes a Timeline line and last_contact on the card of a contact of any type', () => {
  const w = workspace();
  teamCard(w, 'Sam Lee');
  const r = log(w, 'Sam Lee', { type: 'meeting', subject: 'Release plan' });
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /logged on Sam Lee: \*\*\d{4}-\d{2}-\d{2}\*\* — Release plan \(meeting\)/);
  const t = read(w, 'vault/people/Sam Lee.md');
  assert.match(t, new RegExp(`^last_contact: ${w.today}$`, 'm'));
  assert.match(t, new RegExp(`^last_updated: ${w.today}$`, 'm'));
  assert.match(t, new RegExp(`## Timeline\\n\\n- \\*\\*${w.today}\\*\\* — Release plan \\(meeting\\)\\n`));
  assert.match(log(w, 'Sam Lee', { type: 'meeting', subject: 'Release plan' }).out, /already on Sam Lee's Timeline/);
  // newest first; an older date never moves last_contact backwards
  log(w, 'Sam Lee', { type: 'call', subject: 'Old call', occurred_at: '2026-01-05' });
  const t2 = read(w, 'vault/people/Sam Lee.md');
  assert.match(t2, new RegExp(`^last_contact: ${w.today}$`, 'm'));
  assert.ok(t2.indexOf('Release plan') < t2.indexOf('Old call'), 'the newer line stays above');
  assert.strictEqual(log(w, 'Ghost Person', { subject: 'x' }).code, 2);
  assert.strictEqual(log(w, 'Sam Lee', { subject: 'x', type: 'smoke signal' }).code, 2);
});

test('file crm upsert_contact creates a card, then edits only the lines that change; company cards work the same way', () => {
  const w = workspace();
  const up = (contact, payload, extra = {}) => run(w, ['file', 'crm', JSON.stringify({ contact, action: 'upsert_contact', payload, ...extra })]);
  assert.match(up('Ana Ruiz', { org: 'Acme', role: 'Partner', warmth: 'Warm' }).out, /created person card vault\/people\/Ana Ruiz\.md/);
  let t = read(w, 'vault/people/Ana Ruiz.md');
  assert.match(t, /^company: \[\[Acme\]\]$/m); assert.match(t, /^warmth: Warm$/m); assert.match(t, /^role: Partner$/m);
  const r = up('Ana Ruiz', { warmth: 'Hot', next_followup: '2026-12-15', labels: ['board', 'ecosystem'] });
  assert.match(r.out, /updated Ana Ruiz: warmth, next_followup, labels/);
  t = read(w, 'vault/people/Ana Ruiz.md');
  assert.match(t, /^warmth: Hot$/m); assert.match(t, /^next_followup: 2026-12-15$/m); assert.match(t, /^labels: \[board, ecosystem\]$/m); assert.match(t, /^role: Partner$/m);
  assert.strictEqual(up('Ana Ruiz', { warmth: 'Toasty' }).code, 2);
  assert.strictEqual(up('Ana Ruiz', { next_followup: 'soon' }).code, 2);
  assert.match(up('Zeta Holdings', { warmth: 'Warm' }, { kind: 'company' }).out, /created company card vault\/companies\/Zeta Holdings\.md/);
  assert.match(log(w, 'Zeta Holdings', { subject: 'Intro call', type: 'call' }, { kind: 'company' }).out, /logged on Zeta Holdings/);
  assert.match(read(w, 'vault/companies/Zeta Holdings.md'), new RegExp(`^last_contact: ${w.today}$`, 'm'));
  // a task for a contact is a task card linking the person
  const ct = run(w, ['file', 'crm', JSON.stringify({ contact: 'Ana Ruiz', action: 'crm_task', payload: { title: 'Send Ana the deck', due_date: '2026-12-01' } })]);
  assert.match(ct.out, /created H-\d+ "Send Ana the deck"/, ct.out + ct.err);
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks', fs.readdirSync(path.join(w.ws, 'tasks')).find(f => /Send Ana/.test(f))), 'utf8'), /^people: \[\[Ana Ruiz\]\]$/m);
  assert.strictEqual(run(w, ['file', 'crm', JSON.stringify({ contact: 'Ana Ruiz', action: 'log_interaction', applied: 'connector' })]).code, 2, 'no "applied" shortcut: the card is the record');
});

test('close warns about a contact touched in today\'s daily note whose card does not show today, and passes once it does; it never blocks', () => {
  let n = 0;
  // one workspace per case: close skips its checks right after a clean close
  const scenario = (note, prep) => {
    const w = workspace(), id = `crm-${++n}`;
    assert.strictEqual(run(w, ['boot', '--via=claude'], start(id)).code, 0);
    teamCard(w, 'Sam Lee');
    fs.writeFileSync(path.join(w.ws, `vault/daily/${w.today}-crm-test.md`), `# ${w.today}\n\n${note}`);
    if (prep) prep(w);
    const r = run(w, ['close', '--via=claude'], stop(id));
    assert.strictEqual(r.code, 0, 'close never blocks');
    return (JSON.parse(r.out).systemMessage) || '';
  };
  const msg = scenario('## Contacts touched\n\n- Sam Lee: release plan call\n- Ghost Person\n');
  assert.match(msg, /contact touched but not filed: Sam Lee/, 'a team contact is filed like anyone else');
  assert.match(msg, /contact touched but no card: Ghost Person/);
  assert.doesNotMatch(scenario('## Contacts touched\n\n- Sam Lee: release plan call\n', w => log(w, 'Sam Lee', { subject: 'Release plan call', type: 'call' })), /Sam Lee/);
  // inline form; a Timeline line dated today counts even when last_contact is older
  const keepTimeline = w => { log(w, 'Sam Lee', { subject: 'Call' }); fs.writeFileSync(path.join(w.ws, 'vault/people/Sam Lee.md'), read(w, 'vault/people/Sam Lee.md').replace(/^last_contact: .*$/m, 'last_contact: 2026-01-01')); };
  assert.doesNotMatch(scenario('- Contacts touched: Sam Lee (vault card only). CRM: none.\n', keepTimeline), /Sam Lee/);
  assert.match(scenario('- Contacts touched: Sam Lee (vault card only). CRM: none.\n'), /contact touched but not filed: Sam Lee/);
  assert.doesNotMatch(scenario('- Contacts touched: none. CRM: none.\n'), /contact touched/);
});

test('cold lists active or pending people past their warmth limit; boot prints the list; thresholds come from settings', () => {
  const w = workspace();
  const person = (name, fm) => fs.writeFileSync(path.join(w.ws, 'vault/people', `${name}.md`), `---\ntags: [person]\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n# ${name}\n`);
  const ago = n => new Date(Date.parse(`${w.today}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
  person('Hot Late', { warmth: 'Hot', status: 'active', last_contact: ago(15) });
  person('Hot Fine', { warmth: 'Hot', status: 'active', last_contact: ago(13) });
  person('Warm Late', { warmth: 'Warm', status: 'pending', last_contact: ago(31) });
  person('Lukewarm Fine', { warmth: 'Lukewarm', status: 'active', last_contact: ago(59) });
  person('Lukewarm Late', { warmth: 'Lukewarm', status: 'active', last_contact: `${ago(61)}T15:00:00+00:00` });
  person('Unrated Late', { warmth: '', status: 'active', last_contact: ago(91) });   // no warmth: not tracked
  person('Cold Fine', { warmth: 'Cold', status: 'active', last_contact: ago(89) });
  person('Archived Late', { warmth: 'Hot', status: 'archived', last_contact: ago(500) });
  person('Dormant Late', { warmth: 'Hot', status: 'cold', last_contact: ago(500) });
  person('Never Dated', { warmth: 'Hot', status: 'active', last_contact: '' });
  const j = JSON.parse(run(w, ['cold', '--json']).out);
  assert.deepStrictEqual(j.people.map(p => p.name).sort(), ['Hot Late', 'Lukewarm Late', 'Warm Late']);
  assert.deepStrictEqual(j.thresholds, { hot: 14, warm: 30, lukewarm: 60, cold: 90 });
  assert.strictEqual(j.people.find(p => p.name === 'Hot Late').days, 15);
  assert.ok(j.undated >= 1);
  assert.doesNotMatch(run(w, ['cold']).out, /Unrated Late|unrated/);
  const txt = run(w, ['cold']).out;
  assert.match(txt, /## Gone cold — 3 active or pending people past their limit/);
  assert.match(txt, /- Hot Late \[Hot\] last contact \d{4}-\d{2}-\d{2}, 15 days ago \(limit 14\)/);
  assert.ok(txt.indexOf('Hot Late') < txt.indexOf('Warm Late') && txt.indexOf('Warm Late') < txt.indexOf('Lukewarm Late'), 'hottest first');
  const boot = run(w, ['boot', '--full']);
  assert.match(boot.out, /## Gone cold — 3 /);
  const tuned = JSON.parse(run(w, ['cold', '--json'], undefined, { HAROLD_COLD_DAYS_HOT: '20', HAROLD_COLD_DAYS: '100' }).out);
  assert.deepStrictEqual(tuned.people.map(p => p.name).sort(), ['Lukewarm Late', 'Warm Late']);
});

// Focus Area is retired. Nothing in the starter reads, writes or mentions it, except the migration that
// drops the column from databases created before it was retired, and that migration's test.
test('Focus Area is gone: only migration 007 (and its test) names it, to drop it', () => {
  const files = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: SRC, encoding: 'utf8' }).stdout.split('\0').filter(Boolean);
  const self = `tests/${path.basename(__filename)}`;
  const hits = files.filter(f => f !== self && f !== 'tools/harold-crm/supabase/migrations/007_drop_focus_area.sql' && f !== 'tools/harold-crm/scripts/test-migrations.mjs' && fs.existsSync(path.join(SRC, f)) && fs.statSync(path.join(SRC, f)).isFile())
    .filter(f => /focus[ _]?area/i.test(fs.readFileSync(path.join(SRC, f), 'utf8').replace(/007_drop_focus_area\.sql/g, '')));  // the migration's file name may be listed
  assert.deepStrictEqual(hits, []);
  assert.match(fs.readFileSync(path.join(SRC, 'tools/harold-crm/supabase/migrations/007_drop_focus_area.sql'), 'utf8'), /drop column if exists focus_area/);
});

// The app's migrations, applied to an in-memory Postgres (PGlite), including the upgrade of a database that
// predates 007. Needs the app's dev dependencies (cd tools/harold-crm && pnpm install); skipped without them.
test('CRM migrations apply, re-run, and upgrade an older database', { skip: !fs.existsSync(path.join(SRC, 'tools/harold-crm/node_modules/@electric-sql/pglite')) && 'run pnpm install in tools/harold-crm first' }, () => {
  const r = spawnSync(process.execPath, [path.join(SRC, 'tools/harold-crm/scripts/test-migrations.mjs')], { cwd: path.join(SRC, 'tools/harold-crm'), encoding: 'utf8', timeout: 180000 });
  assert.strictEqual(r.status, 0, (r.stdout || '').split('\n').filter(l => /FAIL/.test(l)).join('\n') + (r.stderr || '').slice(-2000));
  assert.match(r.stdout, /All checks passed/);
});
