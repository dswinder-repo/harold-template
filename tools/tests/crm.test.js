#!/usr/bin/env node
/*
 * Tests for filing contacts on person and company cards (`bin/harold file crm`).
 *
 *   node --test tools/tests/crm.test.js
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

const { SRC } = require('./fixture'); // this repository, or in a workspace the starter's content with its machinery (tools/tests/fixture.js)
if (!SRC) return;   // the starter commit is not in this clone: skipped, with the reason (tools/tests/fixture.js)
const SKIP = new Set(['.git', 'node_modules', '.next', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.sessions', '.last-boot']);
const dirs = [];
test.after(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

const STRIP = ['HAROLD_ROOT', 'HAROLD_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'HAROLD_NOW', 'HAROLD_DETACHED', 'CURSOR_PROJECT_DIR', 'CURSOR_VERSION'];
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-cards-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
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
  fs.writeFileSync(path.join(w.ws, 'people', `${name}.md`), `---\ntags: [person]\ntype: team\nlabels: []\ncompany: Example Co\nrole: Engineer\nwarmth:\nstatus: active\nlast_updated: ${w.today}\n---\n# ${name}\n\n**Engineer** at Example Co · Remote · Met through work\n\n## Who They Are\n\nColleague.\n\n## Where Things Stand\n\nTalked through the release plan.\n\n## Timeline\n\n## Related\n\n- none\n`);
  fs.writeFileSync(path.join(w.ws, `daily/${w.today}-crm-test.md`), `# ${w.today} crm test\n\nTalked with ${name}.\n`);
}

const read = (w, rel) => fs.readFileSync(path.join(w.ws, rel), 'utf8');
const log = (w, contact, payload, extra = {}) => run(w, ['file', 'crm', JSON.stringify({ contact, action: 'log_interaction', payload, ...extra })]);

test('file crm log_interaction writes a Timeline line and last_contact on the card of a contact of any type', () => {
  const w = workspace();
  teamCard(w, 'Sam Lee');
  const r = log(w, 'Sam Lee', { type: 'meeting', subject: 'Release plan' });
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /logged on Sam Lee: \*\*\d{4}-\d{2}-\d{2}\*\* — Release plan \(meeting\)/);
  const t = read(w, 'people/Sam Lee.md');
  assert.match(t, new RegExp(`^last_contact: ${w.today}$`, 'm'));
  assert.match(t, new RegExp(`^last_updated: ${w.today}$`, 'm'));
  assert.match(t, new RegExp(`## Timeline\\n\\n- \\*\\*${w.today}\\*\\* — Release plan \\(meeting\\)\\n`));
  assert.match(log(w, 'Sam Lee', { type: 'meeting', subject: 'Release plan' }).out, /already on Sam Lee's Timeline/);
  // newest first; an older date never moves last_contact backwards
  log(w, 'Sam Lee', { type: 'call', subject: 'Old call', occurred_at: '2026-01-05' });
  const t2 = read(w, 'people/Sam Lee.md');
  assert.match(t2, new RegExp(`^last_contact: ${w.today}$`, 'm'));
  assert.ok(t2.indexOf('Release plan') < t2.indexOf('Old call'), 'the newer line stays above');
  assert.strictEqual(log(w, 'Ghost Person', { subject: 'x' }).code, 2);
  assert.strictEqual(log(w, 'Sam Lee', { subject: 'x', type: 'smoke signal' }).code, 2);
});

test('file contact is the documented name; file crm stays a working alias', () => {
  const w = workspace();
  teamCard(w, 'Sam Lee');
  const r = run(w, ['file', 'contact', JSON.stringify({ contact: 'Sam Lee', action: 'log_interaction', payload: { type: 'call', subject: 'Contact alias' } })]);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /logged on Sam Lee: .*Contact alias \(call\)/);
  const bad = run(w, ['file', 'nonsense']);
  assert.strictEqual(bad.code, 2);
  assert.match(bad.err, /usage: harold file daily\|contact/);
});

test('file crm upsert_contact creates a card, then edits only the lines that change; company cards work the same way', () => {
  const w = workspace();
  const up = (contact, payload, extra = {}) => run(w, ['file', 'crm', JSON.stringify({ contact, action: 'upsert_contact', payload, ...extra })]);
  assert.match(up('Ana Ruiz', { org: 'Acme', role: 'Partner', warmth: 'Warm' }).out, /created person card people\/Ana Ruiz\.md/);
  let t = read(w, 'people/Ana Ruiz.md');
  assert.match(t, /^company: \[\[Acme\]\]$/m); assert.match(t, /^warmth: Warm$/m); assert.match(t, /^role: Partner$/m);
  const r = up('Ana Ruiz', { warmth: 'Hot', next_followup: '2026-12-15', labels: ['board', 'ecosystem'] });
  assert.match(r.out, /updated Ana Ruiz: warmth, next_followup, labels/);
  t = read(w, 'people/Ana Ruiz.md');
  assert.match(t, /^warmth: Hot$/m); assert.match(t, /^next_followup: 2026-12-15$/m); assert.match(t, /^labels: \[board, ecosystem\]$/m); assert.match(t, /^role: Partner$/m);
  assert.strictEqual(up('Ana Ruiz', { warmth: 'Toasty' }).code, 2);
  assert.strictEqual(up('Ana Ruiz', { next_followup: 'soon' }).code, 2);
  // A company card is built from formats/company.md: its fields, its statuses, its sections in order; no person fields.
  assert.strictEqual(up('Zeta Holdings', { warmth: 'Warm' }, { kind: 'company' }).code, 2, 'warmth is a person field');
  assert.strictEqual(up('Zeta Holdings', { status: 'pending' }, { kind: 'company' }).code, 2, 'pending is a person status');
  assert.match(up('Zeta Holdings', { status: 'watching', location: 'Lyon' }, { kind: 'company' }).out, /created company card companies\/Zeta Holdings\.md/);
  assert.match(log(w, 'Zeta Holdings', { subject: 'Intro call', type: 'call' }, { kind: 'company' }).out, /logged on Zeta Holdings/);
  const z = read(w, 'companies/Zeta Holdings.md');
  assert.match(z, /^status: watching$/m); assert.doesNotMatch(z, /^(warmth|priority|last_contact|next_followup|stage):/m);
  assert.deepStrictEqual(z.match(/^## .+$/gm), ['## Facts', '## Where Things Stand', '## People', '## Timeline', '## Related']);
  assert.match(z, /## Timeline\n\n- \*\*\d{4}-\d{2}-\d{2}\*\* — Intro call \(call\)/);
  assert.match(up('Zeta Holdings', { status: 'dormant' }).out, /updated Zeta Holdings: status/);
  // a task for a contact is a task card linking the person
  const ct = run(w, ['file', 'crm', JSON.stringify({ contact: 'Ana Ruiz', action: 'crm_task', payload: { title: 'Send Ana the deck', due_date: '2026-12-01', project: 'global' } })]);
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
    fs.writeFileSync(path.join(w.ws, `daily/${w.today}-crm-test.md`), `# ${w.today}\n\n${note}\n## Playbook run: contacts\n\n- [x] Cards filed (step 5)\n`);
    if (prep) prep(w);
    const r = run(w, ['close', '--via=claude'], stop(id));
    assert.strictEqual(r.code, 0, 'close never blocks');
    return (JSON.parse(r.out).systemMessage) || '';
  };
  const msg = scenario('## Contacts touched\n\n- Sam Lee: release plan call\n- Ghost Person\n');
  assert.match(msg, /contact touched but not filed: Sam Lee/, 'a team contact is filed like anyone else');
  assert.match(msg, /contact touched but no card: Ghost Person/);
  assert.doesNotMatch(scenario('## Contacts touched\n\n- Sam Lee: release plan call\n', w => log(w, 'Sam Lee', { subject: 'Release plan call', type: 'call' })), /contact touched[^\n]*Sam Lee/);
  // inline form; a Timeline line dated today counts even when last_contact is older
  const keepTimeline = w => { log(w, 'Sam Lee', { subject: 'Call' }); fs.writeFileSync(path.join(w.ws, 'people/Sam Lee.md'), read(w, 'people/Sam Lee.md').replace(/^last_contact: .*$/m, 'last_contact: 2026-01-01')); };
  assert.doesNotMatch(scenario('- Contacts touched: Sam Lee (card only).\n', keepTimeline), /contact touched[^\n]*Sam Lee/);
  assert.match(scenario('- Contacts touched: Sam Lee (card only).\n'), /contact touched but not filed: Sam Lee/);
  assert.doesNotMatch(scenario('- Contacts touched: none.\n'), /contact touched/);
});

test('cold lists active or pending people past their warmth limit; boot prints the list; thresholds come from settings', () => {
  const w = workspace();
  const person = (name, fm) => fs.writeFileSync(path.join(w.ws, 'people', `${name}.md`), `---\ntags: [person]\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n# ${name}\n`);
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

test('file daily: a new note gets the daily format\'s skeleton, and each line lands at the end of What Was Done', () => {
  const w = workspace();
  const rel = run(w, ['file', 'daily', 'Probe Session', '- first thing']).out.trim();
  assert.match(rel, /^daily\/\d{4}-\d{2}-\d{2} Probe Session\.md$/, 'named as written, date first');
  assert.strictEqual(run(w, ['file', 'daily', 'probe session', 'second thing']).out.trim(), rel, 'the same name in other capitals is the same note; a line without its bullet gets one');
  const t = read(w, rel);
  assert.match(t, /^---\ntags: \[daily\]\ndate: \d{4}-\d{2}-\d{2}\nsession: Probe Session\nproject:\n---\n# \d{4}-\d{2}-\d{2} — Probe Session\n/);
  assert.deepStrictEqual(t.match(/^## .+$/gm), ['## What Was Done', '## Contacts Touched', '## Files Changed', '## Next']);
  assert.match(t, /## What Was Done\n\n- first thing\n- second thing\n\n## Contacts Touched\n\n- none\n\n## Files Changed\n\n- none\n\n## Next\n\n- none\n$/);
});

test('file daily: today\'s note under the old lowercase-hyphen name is kept and added to, never doubled', () => {
  const w = workspace();
  const old = `daily/${w.today}-probe-run.md`;
  fs.writeFileSync(path.join(w.ws, old), `---\ntags: [daily]\ndate: ${w.today}\nsession: probe-run\nproject:\n---\n# ${w.today} — probe-run\n\n## What Was Done\n\n- earlier\n`);
  assert.strictEqual(run(w, ['file', 'daily', 'Probe Run', '- later']).out.trim(), old);
  assert.strictEqual(run(w, ['file', 'daily', 'probe-run', '- last']).out.trim(), old);
  assert.match(read(w, old), /- earlier\n- later\n- last\n$/);
  assert.deepStrictEqual(fs.readdirSync(path.join(w.ws, 'daily')).filter(f => f.startsWith(w.today)), [`${w.today}-probe-run.md`]);
  assert.match(run(w, ['file', 'daily', 'A/B: test #2?', '- x']).out.trim(), new RegExp(`^daily/${w.today} A B - test 2\\.md$`), 'a colon becomes a dash; characters no file system or wikilink allows become spaces');
});

test('file contact: a new card has no empty role, a Timeline line keeps a blank line before the next section, and a contact task without a project takes the one on the contact card, or is refused', () => {
  const w = workspace();
  const up = (contact, payload) => run(w, ['file', 'crm', JSON.stringify({ contact, action: 'upsert_contact', payload })]);
  const made = r => { const m = r.out.match(/created person card (.+?\.md)/); assert.ok(m, r.out + r.err); return m[1]; };
  const lee = made(up('Lee Park', {}));
  assert.doesNotMatch(read(w, lee), /\*\*\*\*/);
  assert.match(read(w, lee), /^# Lee Park\n\n## Who They Are$/m);
  assert.match(read(w, made(up('Kim Ode', { org: 'Acme' }))), /^At \[\[Acme\]\]$/m);
  assert.match(read(w, made(up('Rae Lund', { org: 'Acme', role: 'Partner' }))), /^\*\*Partner\*\* at \[\[Acme\]\]$/m);
  log(w, 'Lee Park', { subject: 'First call' });
  assert.match(read(w, lee), /— First call\n\n## Related/);
  const task = payload => run(w, ['file', 'crm', JSON.stringify({ contact: 'Lee Park', action: 'crm_task', payload })]);
  const none = task({ title: 'Call Lee back' });
  assert.strictEqual(none.code, 2, 'a contact task with no project, for a contact with none, is refused');
  assert.match(none.err, /crm_task needs a project: Lee Park's card names none/);
  fs.writeFileSync(path.join(w.ws, lee), read(w, lee).replace(/^projects:.*$/m, 'projects: [[Example Project]]'));
  const own = task({ title: 'Call Lee back' });
  assert.match(own.out, /created H-\d+ "Call Lee back" \(Example Project, Lee Park's project\)/, own.out + own.err);
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks', fs.readdirSync(path.join(w.ws, 'tasks')).find(f => /Call Lee back/.test(f))), 'utf8'), /^project: Example Project$/m);
  const g = task({ title: 'Send Lee the notes', project: 'global' });
  assert.doesNotMatch(g.out, /no project/);
  assert.match(fs.readFileSync(path.join(w.ws, 'tasks', fs.readdirSync(path.join(w.ws, 'tasks')).find(f => /Send Lee/.test(f))), 'utf8'), /^project: global$/m);
  assert.strictEqual(task({ title: 'Nowhere', project: 'zzz no such project qqq' }).code, 2, 'an unknown project is refused, as task create refuses it');
});

test('--help (or -h) on any command prints its usage and acts on nothing', () => {
  const w = workspace();
  const git = (...a) => spawnSync('git', a, { cwd: w.ws, encoding: 'utf8' }).stdout;
  const head = git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(w.ws, 'scratch-note.md'), 'x\n');
  for (const c of [['update', '--help'], ['close', '--help'], ['close', '-h'], ['boot', '--help'], ['task', '--help'], ['brief', '--help']]) {
    const r = run(w, c);
    assert.strictEqual(r.code, 0, c.join(' '));
    assert.match(r.out, new RegExp(`^usage:(\n  | \\S*harold )${c[0]}`), c.join(' '));
  }
  assert.strictEqual(git('rev-parse', 'HEAD'), head, 'close --help made no commit');
  assert.match(git('status', '--porcelain'), /\?\? scratch-note\.md/);
  assert.match(run(w, ['boot', '--help']).out, /boot \[--full\] \[--project <name>\]/);
  for (const c of ['task', 'file']) {   // the full usage of a command with sub-commands, flags and a JSON shape
    const r = run(w, [c, '--help']);
    assert.strictEqual(r.code, 0, c);
    assert.match(r.out, c === 'task' ? /task create "<title>" \[--project <name>\][\s\S]*task update <ref> \[--title <t>\]/ : /file daily "<session name>"[\s\S]*log_interaction[\s\S]*upsert_contact[\s\S]*crm_task/, c);
  }
  const help = run(w, ['help']); assert.strictEqual(help.code, 0); assert.match(help.out, /^harold/);
});

test('close says "saved and pushed" only when it pushed', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'bin', 'harold'), 'utf8');
  const savedPhrase = eval(`(${src.match(/function savedPhrase\(gitNote\) \{[\s\S]*?\n\}/)[0]})`);
  assert.strictEqual(savedPhrase('pushed 2 commit(s)'), 'your work is saved and pushed');
  assert.strictEqual(savedPhrase('nothing to push'), 'your work is saved and pushed');
  assert.strictEqual(savedPhrase('local only: no git remote "origin", 3 commit(s) not pushed anywhere'), 'your work is committed here but NOT pushed');
  assert.strictEqual(savedPhrase('local only, NOT PUSHED: origin is the public Harold starter'), 'your work is committed here but NOT pushed');
  assert.strictEqual(savedPhrase('PUSH FAILED (1 commit(s) unpushed): x'), 'your work is committed here but NOT pushed');
  assert.strictEqual(savedPhrase('SAVE FAILED: commit failed: x'), 'your work is NOT saved');
});
