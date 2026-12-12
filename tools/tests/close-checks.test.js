#!/usr/bin/env node
/*
 * Checks built into bin/harold close from the fix list (1 Dec 2026). All are warnings: close saves either way.
 *   - the pull merges, not rebases, when local history holds a merge commit
 *   - a project with a live manager whose page is more than a day behind its newest daily note
 *   - a "Waiting on the operator" item on a project page with no open task card
 *   - a changed record whose headings do not match its format in formats/
 *   - a project page over its character budgets, or whose Current Status was appended to instead of replaced; and
 *     check --project-pages over every active page
 *
 * Each test builds a small workspace from this repository's own machinery (bin/, roles/, playbooks/, formats/, office settings),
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
  for (const rel of ['bin', 'roles', 'playbooks', 'formats', 'AGENTS.md', 'CLAUDE.md', 'office/settings', 'office/fixes.md', 'tools/jobs', 'tools/upstream.json', 'tools/update-manifest.txt']) copy(rel, w);
  put(w, 'office/projects.md', PROJECT_MAP);
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-01'));
  for (const d of ['tasks', 'people', 'companies', 'meetings']) put(w, `${d}/.gitkeep`, '');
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
  assert.match(r.out, /Record format \(formats\/\): people\/Pat Example\.md: sections missing: /);
});

test('a rule rewritten after the session booted is listed once, so a long-running session re-reads it', () => {
  const w = workspace();
  // another session rewrites a playbook on origin after this session booted
  const other = path.join(w.dir, 'other');
  spawnSync('git', ['clone', '-q', w.bare, other]);
  const og = (...a) => spawnSync('git', a, { cwd: other, encoding: 'utf8' });
  og('config', 'user.email', 'o@example.com'); og('config', 'user.name', 'Other');
  fs.appendFileSync(path.join(other, 'playbooks/analyst/SKILL.md'), '\nA new rule.\n'); og('add', '-A'); og('commit', '-qm', 'rule change'); og('push', '-q', 'origin', 'main');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.match(r.out, /rules changed since you last read them: re-read playbooks\/analyst\/SKILL.md/);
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

test('a role, playbook, format or AGENTS.md change by a session that is not the Chief of Staff is warned; a Chief of Staff session is not', () => {
  const w = workspace();
  fs.appendFileSync(path.join(w.ws, 'playbooks/analyst/SKILL.md'), '\nA sneaky rule.\n');
  fs.appendFileSync(path.join(w.ws, 'roles/project-manager.md'), '\nA role rule.\n');
  fs.appendFileSync(path.join(w.ws, 'formats/person.md'), '\nA format rule.\n');
  fs.appendFileSync(path.join(w.ws, 'AGENTS.md'), '\nAnother rule.\n');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.match(r.out, /Role, playbook, format or constitution change\(s\): .*AGENTS\.md\. Only the Chief of Staff edits roles, playbooks, formats and AGENTS\.md; if this is not the Chief of Staff, revert and propose it/);
  for (const f of ['playbooks/analyst/SKILL.md', 'roles/project-manager.md', 'formats/person.md']) assert.ok(r.out.includes(f), `${f} not named in the warning`);
  assert.strictEqual(r.code, 0, 'a warning, not a block');
  const w2 = workspace();
  fs.appendFileSync(path.join(w2.ws, 'playbooks/analyst/SKILL.md'), '\nA rule.\n');
  dailyToday(w2);
  assert.doesNotMatch(run(w2, ['close'], { HAROLD_ROLE: 'chief-of-staff' }).out, /Role, playbook, format or constitution change/);
  const w3 = workspace();   // no rule file touched: silent
  dailyToday(w3);
  assert.doesNotMatch(run(w3, ['close']).out, /Role, playbook, format or constitution change/);
});

test('a project manager session (boot --project) is named in the rule-change warning', () => {
  const w = workspace();
  const b = run(w, ['boot', '--project', 'Atlas']);
  assert.strictEqual(b.code, 0, b.out);
  fs.appendFileSync(path.join(w.ws, 'playbooks/analyst/SKILL.md'), '\nPM rule.\n');
  dailyToday(w);
  assert.match(run(w, ['close']).out, /This session is the Atlas project manager\. Role, playbook, format or constitution change/);
});

test('a new or changed playbook or role that does not match its format in formats/ is warned, never blocked', () => {
  const w = workspace();
  put(w, 'playbooks/zz-new/SKILL.md', '# A new playbook\n\n## Notes\n\nDo things.\n');
  fs.appendFileSync(path.join(w.ws, 'roles/project-manager.md'), '\n## stray notes\n\nMore.\n');
  dailyToday(w);
  const r = run(w, ['close'], { HAROLD_ROLE: 'chief-of-staff' });
  assert.strictEqual(r.code, 0, 'a warning, not a block');
  assert.match(r.out, /Role and playbook format \(formats\/role\.md, formats\/playbook\.md\): .*playbooks\/zz-new\/SKILL\.md: frontmatter missing: name, description/);
  assert.match(r.out, /playbooks\/zz-new\/SKILL\.md: [^|]*sections missing: Steps/);
  assert.match(r.out, /roles\/project-manager\.md: [^|]*extra sections: [^|]*stray notes/);
  const w2 = workspace();   // nothing touched: silent
  dailyToday(w2);
  assert.doesNotMatch(run(w2, ['close']).out, /Role and playbook format/);
});

test('roles and playbooks: check and boot read every role and SKILL.md from the folders, with no index, and refuse when none is found', () => {
  const w = workspace();
  assert.match(run(w, ['check']).out, /^roles and playbooks: (\d+)\/\1 readable$/m);
  put(w, 'playbooks/zz-new/SKILL.md', '---\nname: zz-new\ndescription: "A test playbook. Use when testing."\n---\n# Playbook: New\n');
  assert.doesNotMatch(run(w, ['check']).out, /README|not in the .* index/, 'no index is read or mentioned');
  const ok = run(w, ['boot'], { HAROLD_SESSION_ID: 'boot-ok' });
  assert.match(ok.out, /Roles and playbooks: all \d+ verified readable\./);
  assert.doesNotMatch(ok.out, /playbooks\/README\.md/);
  fs.rmSync(path.join(w.ws, 'roles'), { recursive: true }); fs.rmSync(path.join(w.ws, 'playbooks'), { recursive: true });
  const c = run(w, ['check']);
  assert.strictEqual(c.code, 1, c.out);
  assert.match(c.out, /FAIL  no roles or playbooks found/);
  const b = run(w, ['boot'], { HAROLD_SESSION_ID: 'fresh-boot' });
  assert.strictEqual(b.code, 2, b.out);
  assert.match(b.out, /HAROLD BOOT REFUSED/);
});

// "Never answer from memory": close reads the last reply from the hook's transcript_path and warns on memory-reliance wording.
function closeWithTranscript(w, replyText, sid = 'mem-session') {
  const tp = path.join(w.dir, `transcript-${Math.random().toString(36).slice(2)}.jsonl`);
  const lines = [
    { type: 'user', message: { role: 'user', content: 'how big is it?' } },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Checking.' }, { type: 'tool_use', name: 'Bash', input: {} }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'x' }] } },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: replyText }] } },
  ];
  fs.writeFileSync(tp, lines.map(l => JSON.stringify(l)).join('\n') + '\n');
  const clean = { ...process.env }; STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), 'close'], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000,
    input: JSON.stringify({ session_id: sid, transcript_path: tp, cwd: w.ws, hook_event_name: 'Stop', stop_hook_active: false }),
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'UTC' },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

test('never answer from memory: a last reply with memory wording is warned; quoted text, code and clean replies are not; no transcript is silent', () => {
  const w = workspace(); dailyToday(w);
  const hit = closeWithTranscript(w, 'The factory is roughly $4B, if I recall.');
  assert.strictEqual(hit.code, 0, 'a warning, not a block');
  assert.match(hit.out, /Never answer from memory \(AGENTS\.md\): the last reply said \\?"if I recall\\?"\. Check the source and correct the reply\./);
  const fig = closeWithTranscript(w, 'It was probably 40% of revenue.');
  assert.match(fig.out, /the last reply said \\?"probably 40%\\?"/);
  const clean = closeWithTranscript(w, 'Read from projects/Atlas/Atlas.md: the page is current.');
  assert.doesNotMatch(clean.out, /Never answer from memory/);
  const quoted = closeWithTranscript(w, 'The rule says "never answer from memory" and `if I recall` is flagged.\n```\nI believe this is code\n```\n> I think it was a quote');
  assert.doesNotMatch(quoted.out, /Never answer from memory/);
  const none = run(w, ['close']);   // no hook input, no transcript
  assert.doesNotMatch(none.out, /Never answer from memory/);
});

// Follow-through: every playbook run leaves a "## Playbook run: <name>" record in a daily note (formats/playbook.md).
const MEETING = '---\ntags: [meeting]\ndate: 2026-12-05\nproject: Atlas\n---\n# Atlas call\n\n## Action Items\n\n- None.\n';
const RECORD = (name, tail = '') => `\n## Playbook run: ${name}\n\n- [x] Card found (step 1)\n- [ ] Follow-up drafted (step 9): skipped, nothing owed\n${tail}`;
const dailyRecord = (w, date, body) => put(w, `daily/${date}-playbook-runs.md`, `---\ntags: [daily]\ndate: ${date}\nproject: Atlas\n---\n\n# Playbook runs\n${body}`);

test('follow-through: a new meeting note with no debrief record is warned', () => {
  const w = workspace();
  put(w, 'meetings/2026-12-05-atlas-call.md', MEETING);
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-05'));
  dailyToday(w);
  const r = run(w, ['close']);
  assert.match(r.out, /Follow-through: meetings\/2026-12-05-atlas-call\.md was filed on 2026-12-05 with no meeting-debrief record/);
  assert.doesNotMatch(r.out, /project page/);
  assert.strictEqual(r.code, 0, 'a warning, not a block');
  assert.match(run(w, ['close']).out, /no meeting-debrief record/, 'still listed until resolved');
});

test('follow-through: a meeting note dated after today is a prep note, not a missed debrief', () => {
  const w = workspace();
  put(w, 'meetings/2099-01-05-atlas-call.md', MEETING.replace('2026-12-05', '2099-01-05'));
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-05'));
  dailyToday(w);
  const r = run(w, ['close']);
  assert.doesNotMatch(r.out, /Follow-through/);
  assert.strictEqual(r.code, 0);
});

test('follow-through: a meeting note with a complete record and an updated page is clean', () => {
  const w = workspace();
  put(w, 'meetings/2026-12-05-atlas-call.md', MEETING);
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-05'));
  dailyRecord(w, '2026-12-06', RECORD('meeting-debrief'));
  dailyToday(w);
  assert.doesNotMatch(run(w, ['close']).out, /Follow-through/);
});

test('follow-through: a meeting note whose project page was not updated since the meeting is warned', () => {
  const w = workspace();
  put(w, 'meetings/2026-12-05-atlas-call.md', MEETING);
  dailyRecord(w, '2026-12-05', RECORD('meeting-debrief'));
  dailyToday(w);
  const out = run(w, ['close']).out;
  assert.match(out, /Follow-through: .*atlas-call\.md was filed on 2026-12-05 but project page projects\/Atlas\/Atlas\.md was not updated/);
  assert.doesNotMatch(out, /no meeting-debrief record/);
});

test('follow-through: an unticked item with no reason, and a missing analyst record, are warned', () => {
  const w = workspace();
  put(w, 'meetings/2026-12-05-atlas-call.md', MEETING);
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-05'));
  dailyRecord(w, '2026-12-05', '\n## Playbook run: meeting-debrief\n\n- [x] Card found (step 1)\n- [ ] Follow-up drafted (step 9)\n- [x] Analyst run on the intel (step 8)\n');
  dailyToday(w);
  const out = run(w, ['close']).out;
  assert.match(out, /Playbook run: meeting-debrief" record with unticked item\(s\) and no reason/);
  assert.match(out, /requires the Analyst, but there is no analyst record/);
});

test('follow-through: an item filed outside the session (by another clone, never closed) is caught by the next close', () => {
  const w = workspace();
  const other = path.join(w.dir, 'other');
  spawnSync('git', ['clone', '-q', w.bare, other]);
  const og = (...a) => spawnSync('git', a, { cwd: other, encoding: 'utf8' });
  og('config', 'user.email', 'o@example.com'); og('config', 'user.name', 'Instinct');
  fs.mkdirSync(path.join(other, 'meetings'), { recursive: true });
  fs.writeFileSync(path.join(other, 'meetings/2026-12-04-instinct-call.md'), MEETING.replace('2026-12-05', '2026-12-04'));
  fs.writeFileSync(path.join(other, 'people/Pat Example.md'), '---\ntags: [person]\ntype: contact\nlast_updated: 2026-12-04\n---\n# Pat Example\n');
  og('add', '-A'); og('commit', '-qm', 'filed by an assistant app'); og('push', '-q', 'origin', 'main');
  dailyToday(w);
  const out = run(w, ['close']).out;
  assert.match(out, /Follow-through: meetings\/2026-12-04-instinct-call\.md was filed on 2026-12-04 with no meeting-debrief record/);
  assert.match(out, /Follow-through: people\/Pat Example\.md was filed on .* with no contacts record/);
});

test('follow-through: a card that only moved (renamed) is not a new card, and a clone with no history older than a week does not call every card new', () => {
  const w = workspace();
  put(w, 'people/Pat.md', '---\ntags: [person]\ntype: contact\nlast_updated: 2026-12-04\n---\n# Pat\n');
  dailyToday(w); commit(w, 'add Pat');
  assert.match(run(w, ['close']).out, /Follow-through: people\/Pat\.md was filed/, 'a genuinely new card is followed through');
  assert.doesNotMatch(run(w, ['close']).out, /\.gitkeep|AGENTS|roles\//, 'the first commit\'s files are not new');
  w.g('mv', 'people/Pat.md', 'people/Pat Example.md'); commit(w, 'move Pat');
  const out = run(w, ['close']).out;
  assert.doesNotMatch(out, /Pat Example\.md was filed/, 'a moved card is not a new card');
});

// Project-page budgets (formats/project.md): characters per section, a check over every active
// page for the clean-up audit, and appending to Current Status said plainly at close-out. All warnings.
const SEVEN = `- **Where it stands:** going.
- **Just finished:** the first chapter.
- **Running:** nothing.
- **Waiting on the operator:** nothing.
- **Next step:** keep going.
- **Detail:** documents/plan.md
- **Paused work:** none.
`;
const page7 = (stamp, updated, status = SEVEN, details = '### Scope\n\nThings.\n') => `---
tags: [project]
status: active
type: venture
folder: projects/Atlas
aliases: [Atlas]
last_updated: ${updated}
manager: session_abc
---

# Atlas

## Goal

Make the atlas.

## Current Status

_Updated ${stamp} 09:00 UTC by the manager_

${status}
## Details

${details}
## People and Links

- x

## History

- **1 Dec** — started.
`;

test('project pages: a Current Status appended to instead of replaced is said plainly at close-out, never blocking', () => {
  const w = workspace();
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', '2026-12-01')); commit(w, 'seven bullets');
  run(w, ['boot']);
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', w.today, SEVEN + '- **Merged 9 Dec** — the maps.\n- Decided the printer.\n'));
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /Project page projects\/Atlas\/Atlas\.md: Current Status appended to, not replaced \(9 bullets, not 7; dated progress bullets .*"_Updated" stamp was left at 2026-12-01\): replace the section whole .* move dated progress to the day's History line/);
  assert.match(r.out, /Record format \(formats\/\): projects\/Atlas\/Atlas\.md: Current Status has 9 bullets, the format names exactly 7/);
});

test('project pages: a Current Status replaced whole with a fresh stamp is not called appending', () => {
  const w = workspace();
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', '2026-12-01')); commit(w, 'seven bullets');
  run(w, ['boot']);
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN.replace('the first chapter.', 'the second chapter (merged 9 Dec).')));
  dailyToday(w);
  const out = run(w, ['close']).out;
  assert.doesNotMatch(out, /appended to, not replaced/);
  assert.doesNotMatch(out, /Atlas\.md: [^|]*(Current Status|Details is|page is)/, 'within budget');
});

test('project pages: a page packed into long lines is warned by characters at close-out, though its line count passes', () => {
  const w = workspace();
  const long = ('word '.repeat(800) + '\n').repeat(4);
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN, '### Scope\n\n' + long));
  dailyToday(w);
  const out = run(w, ['close']).out;
  assert.match(out, /projects\/Atlas\/Atlas\.md: [^|]*Details is 16,0\d\d characters, budget 6,000/);
  assert.match(out, /projects\/Atlas\/Atlas\.md: [^|]*page is [\d,]+ characters, budget 12,000/);
  assert.doesNotMatch(out, /Atlas\.md: [^|]*\d+ lines, budget/, 'the line budget alone would have passed it');
});

test('check --project-pages measures every active project page against its budgets', () => {
  const w = workspace();
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN + '- extra one\n')); commit(w, 'eight bullets');
  const r = run(w, ['check', '--project-pages']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /1 active project page/);
  assert.match(r.out, /WARN\s+Atlas — projects\/Atlas\/Atlas\.md: [\d,]+ chars, \d+ lines; Current Status \d+ chars in 8 bullets; Details \d+ chars/);
  assert.match(r.out, /Current Status has 8 bullets, the format names exactly 7/);
  const j = JSON.parse(run(w, ['check', '--project-pages', '--json']).out);
  assert.strictEqual(j.budgets.page_chars, 12000);
  assert.deepStrictEqual(j.pages.map(p => [p.name, p.status_bullets]), [['Atlas', 8]]);
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today)); commit(w, 'seven');
  assert.match(run(w, ['check', '--project-pages']).out, /ok\s+Atlas[\s\S]*RESULT: 0 of 1/);
});
