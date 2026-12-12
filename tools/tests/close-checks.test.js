#!/usr/bin/env node
/*
 * Checks built into bin/harold close. Most are warnings; a finding the close_checks setting makes a block sends the session back once the work is saved and pushed.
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
- **Just finished:** the start.
- **Running:** nothing.
- **Waiting on the operator:** ${waiting}
- **Next step:** keep going.
- **Detail:** documents/plan.md
- **Paused work:** none.

## Details

Things.

## People and Links

- x

## History

- **20 Nov** — started.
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
// close_checks in the workspace's housekeeping settings (a copy of Harold's, blocks on): replace it for one test.
const setChecks = (w, checks) => {
  const f = path.join(w.ws, 'tools/jobs/housekeeping.json'), j = JSON.parse(fs.readFileSync(f, 'utf8'));
  j.close_checks = checks; fs.writeFileSync(f, JSON.stringify(j, null, 2)); commit(w, 'checks'); w.g('push', '-q');
};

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

test('a change to code (bin/, tools/) never makes close ask for a daily note; a change to a record does', () => {
  const w = workspace();
  put(w, 'tools/tests/fixture.js', '// an edited test fixture\n');
  put(w, 'tools/jobs/notes.js', '// a script\n');
  put(w, 'bin/extra-tool.js', '// a helper\n');
  const r = run(w, ['close']);
  assert.doesNotMatch(r.out, /knowledge file\(s\) changed[^\n]*Changed: [^\n]*(tools\/|bin\/)/, r.out);
  put(w, 'people/Ada Obi.md', '---\ntags: [person]\n---\n# Ada Obi\n');
  assert.match(run(w, ['close']).out, /knowledge file\(s\) changed this session[^\n]*Changed: [^\n]*people\/Ada Obi\.md/);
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

test('"Waiting on the operator": every item must name an open task (H-123); a missing, closed or unknown number blocks, with a hint', () => {
  const w = workspace();
  put(w, 'tasks/Decide printing vendor.md', '---\ntags: [task]\nid: H-1\ntitle: Decide the printing vendor\nproject: Atlas\ndue:\nurgency: medium\nstatus: open\ncreated: 2026-12-01\n---\n# Decide the printing vendor\n');
  put(w, 'tasks/Old call.md', '---\ntags: [task]\nid: H-2\ntitle: An old call\nproject: Atlas\ndue:\nurgency: medium\nstatus: done\ncreated: 2026-12-01\n---\n# An old call\n');
  commit(w, 'tasks');
  put(w, 'projects/Atlas/Atlas.md', page(w.today, 'his decision on the printing vendor (asked 9 Dec); the old call (H-2); a budget (H-99)'));
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 2, r.out);
  assert.match(r.out, /⛔ HAROLD CLOSE: your work is saved and pushed, but this must be fixed before this turn ends:\n  • "Waiting on the operator" without an open task: projects\/Atlas\/Atlas\.md: "his decision on the printing vendor \(asked 9 Dec\)" names no task \(perhaps H-1 "Decide the printing vendor"\); "the old call \(H-2\)" names H-2, which is done; "a budget \(H-99\)" names H-99, which does not exist/);
  put(w, 'projects/Atlas/Atlas.md', page(w.today, 'his decision on the printing vendor (H-1, asked 9 Dec)'));
  const ok = run(w, ['close']);
  assert.strictEqual(ok.code, 0, ok.out);
  assert.doesNotMatch(ok.out, /Waiting on the operator/);
});

test('"Waiting on the operator" with HAROLD_TASKS naming the operator\'s task manager: a key or link names the task there, and the message says so', () => {
  const w = workspace();
  const env = { HAROLD_TASKS: 'Asana' };
  put(w, 'projects/Atlas/Atlas.md', page(w.today, 'his decision on the printing vendor (asked 9 Dec); the budget (https://app.asana.com/0/1/2)'));
  dailyToday(w);
  const r = run(w, ['close'], env);
  assert.strictEqual(r.code, 2, r.out);
  assert.match(r.out, /"Waiting on the operator" without a task in Asana: projects\/Atlas\/Atlas\.md: "his decision on the printing vendor \(asked 9 Dec\)" names no task in Asana \(each item must name its task in Asana, the operator's task manager, by its key or link/);
  assert.doesNotMatch(r.out, /the budget/, 'a link names its task');
  assert.doesNotMatch(r.out, /task create/);
  put(w, 'projects/Atlas/Atlas.md', page(w.today, 'his decision on the printing vendor (PRJ-42, asked 9 Dec)'));
  const ok = run(w, ['close'], env);
  assert.strictEqual(ok.code, 0, ok.out);
  assert.doesNotMatch(ok.out, /Waiting on the operator/);
});

test('"Waiting on the operator" with close_checks.waiting_task "warn": listed, never blocking', () => {
  const w = workspace();
  setChecks(w, { waiting_task: 'warn' });
  put(w, 'projects/Atlas/Atlas.md', page(w.today, 'his decision on the printing vendor'));
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /"Waiting on the operator" item\(s\) that name no open task .*projects\/Atlas\/Atlas\.md: "his decision on the printing vendor" names no task/);
});

test('"Waiting on the operator" on a quiet project (no manager, no recent work) is never warned', () => {
  const w = workspace();
  w.g('rm', '-q', 'daily/2026-11-20-atlas-start.md');
  put(w, 'daily/2026-09-01-atlas-start.md', '---\ntags: [daily]\ndate: 2026-09-01\nproject: Atlas\n---\n\n# Atlas start\n');
  put(w, 'projects/Atlas/Atlas.md', page('2026-09-01', 'is the printing vendor still being worked?', ''));
  dailyToday(w); commit(w, 'quiet');
  assert.doesNotMatch(run(w, ['close']).out, /Waiting on the operator" item/);
});

test('a changed record missing its format\'s sections or frontmatter is blocked (after the save); its wording stays a warning', () => {
  const w = workspace();
  put(w, 'people/Pat Example.md', '---\ntags: [person]\nlast_updated: 2026-12-01\n---\n# Pat Example\n\n## random notes\n\nSomething.\n');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 2, r.out);
  assert.match(r.out, /  • people\/Pat Example\.md: sections missing: Who They Are, Where Things Stand, Timeline, Related/);
  assert.match(r.out, /Record format \(formats\/\): people\/Pat Example\.md: [^|]*extra sections: random notes/, 'an extra section is still only a warning');
  assert.match(spawnSync('git', ['--git-dir', w.bare, 'show', 'main:people/Pat Example.md'], { encoding: 'utf8' }).stdout, /Pat Example/, 'saved and pushed before the block');
  put(w, 'people/Pat Example.md', 'No frontmatter here.\n');
  assert.match(run(w, ['close']).out, /people\/Pat Example\.md: no frontmatter/);
  const w2 = workspace();   // the same record with every check left at warn
  setChecks(w2, {});
  put(w2, 'people/Pat Example.md', '---\ntags: [person]\nlast_updated: 2026-12-01\n---\n# Pat Example\n\n## random notes\n\nSomething.\n');
  dailyToday(w2);
  const r2 = run(w2, ['close']);
  assert.strictEqual(r2.code, 0, r2.out);
  assert.match(r2.out, /Record format \(formats\/\): people\/Pat Example\.md: sections missing: /);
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
  assert.match(r.out, /rules changed since you last read them: re-read playbooks\/analyst\/SKILL\.md/);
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

test('a new or changed playbook or role missing sections or frontmatter is blocked; extra sections stay warnings, and a lower-case title is only an extra section', () => {
  const w = workspace();
  put(w, 'playbooks/zz-new/SKILL.md', '# A new playbook\n\n## Notes\n\nDo things.\n');
  fs.appendFileSync(path.join(w.ws, 'roles/project-manager.md'), '\n## stray notes\n\nMore.\n');
  dailyToday(w);
  const r = run(w, ['close'], { HAROLD_ROLE: 'chief-of-staff' });
  assert.strictEqual(r.code, 2, r.out);
  assert.match(r.out, /  • playbooks\/zz-new\/SKILL\.md: frontmatter missing: name, description/);
  assert.match(r.out, /  • playbooks\/zz-new\/SKILL\.md: sections missing: Steps/);
  assert.match(r.out, /Role and playbook format \(formats\/role\.md, formats\/playbook\.md\): .*roles\/project-manager\.md: [^|]*extra sections: [^|]*stray notes/);
  assert.doesNotMatch(r.out, /  • roles\/project-manager\.md/, 'the role only has warnings');
  const w2 = workspace();   // nothing touched: silent
  dailyToday(w2);
  assert.doesNotMatch(run(w2, ['close']).out, /Role and playbook format|⛔/);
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
const MEETING = '---\ntags: [meeting]\ndate: 2026-12-05\nproject: Atlas\n---\n# Atlas call\n\n## Summary\n\nA call.\n\n## Action Items\n\n- None.\n\n## Key Points\n\n- x\n\n## Related\n\n- x\n';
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

test('names as written: a meeting note and daily notes named date first, with spaces and capitals, count like the old names', () => {
  const w = workspace();
  put(w, 'meetings/2026-12-05 Atlas Call.md', MEETING);
  put(w, 'projects/Atlas/Atlas.md', page('2026-12-05'));
  put(w, 'daily/2026-12-06 Playbook Runs.md', `---\ntags: [daily]\ndate: 2026-12-06\nproject: Atlas\n---\n\n# 2026-12-06 — Playbook Runs\n${RECORD('meeting-debrief')}`);
  const bare = run(w, ['close']);
  assert.match(bare.out, new RegExp(`no daily note for ${w.today} was written or updated today\\. Write .*daily/${w.today} <Session Name>\\.md`));
  put(w, `daily/${w.today} Chief of Staff.md`, `---\ntags: [daily]\ndate: ${w.today}\nproject: global\n---\n\n# ${w.today} — Chief of Staff\n\nWorked.\n`);
  const r = run(w, ['close']);
  assert.doesNotMatch(r.out, /Follow-through|no daily note/);
  assert.strictEqual(r.code, 0, r.out + r.err);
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
  og('config', 'user.email', 'o@example.com'); og('config', 'user.name', 'Assistant App');
  fs.mkdirSync(path.join(other, 'meetings'), { recursive: true });
  fs.writeFileSync(path.join(other, 'meetings/2026-12-04 Assistant Call.md'), MEETING.replace('2026-12-05', '2026-12-04'));
  fs.writeFileSync(path.join(other, 'people/Pat Example.md'), '---\ntags: [person]\ntype: contact\nlast_updated: 2026-12-04\n---\n# Pat Example\n');
  og('add', '-A'); og('commit', '-qm', 'filed by an assistant app'); og('push', '-q', 'origin', 'main');
  dailyToday(w);
  const out = run(w, ['close']).out;
  assert.match(out, /Follow-through: meetings\/2026-12-04 Assistant Call\.md was filed on 2026-12-04 with no meeting-debrief record/);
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


// A rename is not a new note, whether it is committed or not, made with git mv or a plain move; a genuinely new note is
// still flagged.
const NOTE = '---\ntags: [research]\ndate: 2026-11-02\nproject: Somewhere Unmapped\n---\n\n# Market Notes\n\nWhat we learned about the market, at enough length that a moved copy pairs with its old path.\n';
test('a renamed note is not a new note, committed or not; a genuinely new note still is', () => {
  const w = workspace();
  put(w, 'research/market-notes.md', NOTE); put(w, 'research/pricing-notes.md', NOTE.replace('Market', 'Pricing'));
  dailyToday(w); commit(w, 'notes'); w.g('push', '-q');
  const s1 = { HAROLD_SESSION_ID: 'rename-uncommitted' };
  run(w, ['boot'], s1);
  fs.renameSync(path.join(w.ws, 'research/market-notes.md'), path.join(w.ws, 'research/Market Notes — Q4.md'));   // a plain move, not staged
  w.g('mv', 'research/pricing-notes.md', 'research/Pricing Notes.md');                                             // staged, not committed
  let out = run(w, ['close'], s1).out;
  assert.doesNotMatch(out, /not tied to a project/, 'uncommitted renames are not new notes');
  const s2 = { HAROLD_SESSION_ID: 'rename-committed' };
  run(w, ['boot'], s2);
  w.g('mv', 'research/Pricing Notes.md', 'research/2026-11-02 Pricing Notes.md'); commit(w, 'rename');
  put(w, 'research/Brand New.md', NOTE.replace('Market', 'Brand'));
  out = run(w, ['close'], s2).out;
  assert.match(out, /new note\(s\) not tied to a project: research\/Brand New\.md\./, 'a genuinely new note is flagged, alone');
});

test('follow-through: a card moved without git, and not yet committed, is not a new card', () => {
  const w = workspace();
  put(w, 'people/Pat.md', '---\ntags: [person]\ntype: contact\nlast_updated: 2026-12-04\n---\n# Pat\n\nMet at the summit; works on trade finance.\n');
  dailyToday(w); commit(w, 'add Pat');
  run(w, ['close']);
  fs.renameSync(path.join(w.ws, 'people/Pat.md'), path.join(w.ws, 'people/Pat Example.md'));
  put(w, 'people/Robin New.md', '---\ntags: [person]\ntype: contact\nlast_updated: 2026-12-04\n---\n# Robin New\n');
  const out = run(w, ['close']).out;
  assert.doesNotMatch(out, /Pat Example\.md was filed/, 'a moved card is not a new card');
  assert.match(out, /Follow-through: people\/Robin New\.md was filed/, 'a genuinely new card is still followed through');
});

// ── Blocks ──
// close_checks in the housekeeping settings makes a finding a block. A block never loses work: close commits and pushes
// first, then sends the session back (Claude Code: exit 2 with the message on stderr; other harnesses: their own block
// answer; a terminal: exit 2). Never at the final close, never while the push has failed, at most three times in a row.
const SEVEN = `- **Where it stands:** going.
- **Just finished:** the first chapter.
- **Running:** nothing.
- **Waiting on the operator:** nothing.
- **Next step:** keep going.
- **Detail:** documents/plan.md
- **Paused work:** none.
`;
const page7 = (stamp, updated, status = SEVEN, details = '### Scope\n\nThings.\n', history = '- **1 Dec** — started.\n') => `---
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

${history}`;
function hookRun(w, args, input, env = {}) {
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  Object.keys(clean).filter(k => k.startsWith('HAROLD_PATH_')).forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: JSON.stringify(input),
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), HAROLD_TZ: 'UTC', ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
const stopHook = (id, extra = {}) => ({ session_id: id, transcript_path: '/tmp/none.jsonl', cwd: '/tmp', hook_event_name: 'Stop', permission_mode: 'default', stop_hook_active: false, ...extra });
const hookBoot = (w, id) => hookRun(w, ['boot', '--via=claude'], { session_id: id, transcript_path: '/tmp/none.jsonl', cwd: '/tmp', hook_event_name: 'SessionStart', source: 'startup' });
const originHas = (w, rel) => spawnSync('git', ['--git-dir', w.bare, 'show', `main:${rel}`], { encoding: 'utf8' }).stdout;
// A session that starts on a seven-bullet page (pushed), boots as Claude Code, then writes `next` and a daily note.
function pageSession(w, id, next) {
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', '2026-12-01')); commit(w, 'seven bullets'); w.g('push', '-q');
  hookBoot(w, id);
  put(w, 'projects/Atlas/Atlas.md', typeof next === 'function' ? next(w) : next);
  dailyToday(w);
}
const APPENDED = w => page7('2026-12-01', w.today, SEVEN + '- **Merged 9 Dec** — the maps.\n');

test('block: a Current Status appended to is sent back in Claude Code with exit 2 and the message on stderr, only after the push', () => {
  const w = workspace();
  pageSession(w, 'b-app', APPENDED);
  const r = hookRun(w, ['close', '--via=claude'], stopHook('b-app'));
  assert.strictEqual(r.code, 2, r.out + r.err);
  assert.strictEqual(r.out, '', 'nothing on stdout: Claude Code reads stderr on exit 2');
  assert.match(r.err, /^⛔ HAROLD CLOSE: your work is saved and pushed, but these 2 must be fixed before this turn ends:/);
  assert.match(r.err, /  • projects\/Atlas\/Atlas\.md: Current Status has 8 bullets, the format names exactly 7/);
  assert.match(r.err, /  • projects\/Atlas\/Atlas\.md: Current Status appended to, not replaced \(8 bullets, not 7; dated progress bullets .*"_Updated" stamp was left at 2026-12-01 09:00\): replace the section whole/);
  assert.match(r.err, /attempt 1 of 3/);
  assert.match(originHas(w, 'projects/Atlas/Atlas.md'), /Merged 9 Dec/, 'pushed before the block');
  assert.deepStrictEqual(w.g('status', '--porcelain').stdout.split('\n').filter(l => l && !/\.sessions\//.test(l)), [], 'everything committed');
  // Another harness gets its own block answer; a terminal gets exit 2.
  const cx = hookRun(w, ['close', '--via=codex'], { ...stopHook('b-app'), turn_id: 't1', last_assistant_message: 'ok' });
  assert.strictEqual(JSON.parse(cx.out).decision, 'block', cx.out);
  const t = run(w, ['close']);
  assert.strictEqual(t.code, 2, t.out);
});

test('block: a shallow clone without the boot commit still judges only this session\'s own changes', () => {
  const w = workspace();
  pageSession(w, 'b-shallow', APPENDED);
  const f = path.join(w.ws, 'office/logs/.sessions/b-shallow.json');
  const st = JSON.parse(fs.readFileSync(f, 'utf8')); st.head = '0123456789abcdef0123456789abcdef01234567';
  fs.writeFileSync(f, JSON.stringify(st));
  const r = hookRun(w, ['close', '--via=claude'], stopHook('b-shallow'));
  assert.strictEqual(r.code, 2, r.out + r.err);
  assert.match(r.err, /projects\/Atlas\/Atlas\.md: Current Status appended to/);
  assert.match(originHas(w, 'projects/Atlas/Atlas.md'), /Merged 9 Dec/, 'still saved and pushed');
});

test('block: a page another session changed and this one only pulled never blocks; this session\'s own page still does', () => {
  const w = workspace();
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', '2026-12-01')); commit(w, 'seven bullets'); w.g('push', '-q');
  hookBoot(w, 'b-pull');
  // Another session, in its own clone, pushes a page that would block (appended, waiting item with no task).
  const other = path.join(w.dir, 'other');
  spawnSync('git', ['clone', '-q', w.bare, other]);
  const og = (...a) => spawnSync('git', a, { cwd: other, encoding: 'utf8' });
  og('config', 'user.email', 'o@example.com'); og('config', 'user.name', 'Other');
  fs.writeFileSync(path.join(other, 'projects/Atlas/Atlas.md'), APPENDED(w));
  og('add', '-A'); og('commit', '-qm', 'other session'); og('push', '-q', 'origin', 'HEAD:main');
  // This session pulls it in by hand, then does its own clean work.
  w.g('pull', '-q', '--ff-only');
  dailyToday(w);
  const r = hookRun(w, ['close', '--via=claude'], stopHook('b-pull'));
  assert.notStrictEqual(r.code, 2, r.out + r.err);
  assert.doesNotMatch(r.out + r.err, /Atlas\.md: Current Status/);
  // The same page, now changed by this session itself (committed by hand), is judged against the version it pulled.
  put(w, 'projects/Atlas/Atlas.md', APPENDED(w).replace('- **Merged 9 Dec** — the maps.\n', '- **Merged 9 Dec** — the maps.\n- **Merged 10 Dec** — more.\n'));
  commit(w, 'my own edit');
  const r2 = hookRun(w, ['close', '--via=claude'], stopHook('b-pull'));
  assert.strictEqual(r2.code, 2, r2.out + r2.err);
  assert.match(r2.err, /Atlas\.md: Current Status has 9 bullets/);
});

test('block: none while the push has failed (the findings are listed and the failure reported); never at the final close', () => {
  const w = workspace();
  pageSession(w, 'b-nopush', APPENDED);
  w.g('remote', 'set-url', 'origin', path.join(w.dir, 'gone.git'));
  const r = hookRun(w, ['close', '--via=claude'], stopHook('b-nopush'));
  assert.strictEqual(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.match(out.systemMessage, /PUSH FAILED|NOT PUSHED/);
  assert.match(out.systemMessage, /must be fixed \(not blocking while the push has failed\)/);
  w.g('remote', 'set-url', 'origin', w.bare);
  const fin = hookRun(w, ['close', '--final', '--via=claude'], { ...stopHook('b-nopush'), hook_event_name: 'SessionEnd' });
  assert.strictEqual(fin.code, 0, fin.err);
  assert.match(fin.out, /the final close cannot send the session back/);
});

test('block: at most three times in a row, then the turn may end; a fixed page clears it', () => {
  const w = workspace();
  pageSession(w, 'b-loop', APPENDED);
  for (let i = 1; i <= 3; i++) {
    const r = hookRun(w, ['close', '--via=claude'], stopHook('b-loop', { stop_hook_active: i > 1 }));
    assert.strictEqual(r.code, 2, `try ${i}`); assert.match(r.err, new RegExp(`attempt ${i} of 3`));
  }
  const fourth = hookRun(w, ['close', '--via=claude'], stopHook('b-loop', { stop_hook_active: true }));
  assert.strictEqual(fourth.code, 0);
  assert.match(JSON.parse(fourth.out).systemMessage, /still unfixed after 3 attempts/);
  const w2 = workspace();
  pageSession(w2, 'b-fix', APPENDED);
  assert.strictEqual(hookRun(w2, ['close', '--via=claude'], stopHook('b-fix')).code, 2);
  put(w2, 'projects/Atlas/Atlas.md', page7(w2.today, w2.today, SEVEN.replace('the first chapter.', 'the maps (merged 9 Dec).')));
  const fixed = hookRun(w2, ['close', '--via=claude'], stopHook('b-fix', { stop_hook_active: true }));
  assert.strictEqual(fixed.code, 0, fixed.err);
  assert.doesNotMatch(fixed.out, /appended to, not replaced/);
});

test('block: gross size (50% over) blocks; near the limit stays a warning; a page packed into long lines is caught by characters', () => {
  const w = workspace();
  const words = n => ('word '.repeat(n) + '\n');
  pageSession(w, 'b-size', x => page7(x.today, x.today, SEVEN, '### Scope\n\nThings.\n' + words(1400)));   // Details about 7,000: warn
  let r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /projects\/Atlas\/Atlas\.md: [^|]*Details is 7,0\d\d characters, budget 6,000/);
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN, '### Scope\n\nThings.\n' + words(800).repeat(4)));   // about 16,000 in 4 lines
  r = run(w, ['close']);
  assert.strictEqual(r.code, 2, r.out);
  assert.match(r.out, /  • projects\/Atlas\/Atlas\.md: Details is 16,0\d\d characters, over the hard limit of 9,000/);
  assert.doesNotMatch(r.out, /\d+ lines, budget/, 'the line budget alone would have passed it');
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN.replace('going.', 'going. ' + 'x'.repeat(800))));   // status about 1,100: warn
  r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /Current Status is 1,\d{3} characters, over its limit of 900/);
});

test("block: lines cut from a project page must already be in its folder's archive/ or documents/ (archive before cutting)", () => {
  const w = workspace();
  const details = '### Scope\n\nThe atlas covers twelve countries.\n\n### Money\n\nThe printer quoted $4,200 for the first run.\n';
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', '2026-12-01', SEVEN, details, '- **1 Dec** — started.\n- **Week of 23 Nov** — planned.\n')); commit(w, 'page'); w.g('push', '-q');
  hookBoot(w, 'b-cut');
  // The Money section and the weekly History line are cut; today's line is new; the 1 Dec line is untouched.
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN.replace('the first chapter.', 'the second chapter.'), '### Scope\n\nThe atlas covers twelve countries.\n', `- **${Number(w.today.slice(8))} Dec** — more.\n- **1 Dec** — started.\n`));
  dailyToday(w);
  let r = run(w, ['close']);
  assert.strictEqual(r.code, 2, r.out);
  assert.match(r.out, /  • projects\/Atlas\/Atlas\.md: lines removed with no archive copy \(2\): "The printer quoted \$4,200 for the first run\."; "- \*\*Week of 23 Nov\*\* — planned\.": copy each word for word to projects\/Atlas\/archive\/Atlas YYYY-MM\.md \(linked under History\), or into the document in projects\/Atlas\/documents\/ it now belongs to, then close again/);
  put(w, 'projects/Atlas/archive/Atlas 2026-12.md', '# Atlas archive\n\n- **Week of 23 Nov** — planned.\n');
  put(w, 'projects/Atlas/documents/money.md', '# Money\n\nThe printer   quoted $4,200 for the first run.\n');
  r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /no archive copy/);
});

test('block: a copy already in the old top-level archive/projects/ still counts (repositories that kept them there)', () => {
  const w = workspace();
  const details = '### Scope\n\nThe atlas covers twelve countries.\n\n### Money\n\nThe printer quoted $4,200 for the first run.\n';
  put(w, 'projects/Atlas/Atlas.md', page7('2026-12-01', '2026-12-01', SEVEN, details, '- **1 Dec** — started.\n')); commit(w, 'page'); w.g('push', '-q');
  hookBoot(w, 'b-cut-old');
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN.replace('the first chapter.', 'the second chapter.'), '### Scope\n\nThe atlas covers twelve countries.\n', `- **${Number(w.today.slice(8))} Dec** — more.\n- **1 Dec** — started.\n`));
  put(w, 'archive/projects/atlas-2026-12.md', '# Atlas archive\n\nThe printer quoted $4,200 for the first run.\n');
  dailyToday(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /no archive copy/);
});

test('block: a History line rewritten for the same day is merged by design, not cut', () => {
  const w = workspace();
  const day = n => `- **${n} Dec** — `;
  pageSession(w, 'b-day', x => page7(x.today, x.today, SEVEN.replace('the first chapter.', 'the second chapter.'), undefined, `${day(1)}started and planned.\n`));
  assert.strictEqual(run(w, ['close']).code, 0);
});

test('check --project-pages measures every active project page; blocks are marked, it still exits 0', () => {
  const w = workspace();
  put(w, 'projects/Atlas/Atlas.md', page7(w.today, w.today, SEVEN + '- extra one\n')); commit(w, 'eight bullets');
  const r = run(w, ['check', '--project-pages']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /WARN\s+Atlas — projects\/Atlas\/Atlas\.md: [\d,]+ chars, \d+ lines; Current Status \d+ chars in 8 bullets; Details \d+ chars/);
  const j = JSON.parse(run(w, ['check', '--project-pages', '--json']).out);
  assert.strictEqual(j.budgets.page_hard_chars, 18000);
  assert.deepStrictEqual(j.pages[0].blocks, ['Current Status has 8 bullets, the format names exactly 7']);
});

test('close_checks left unset: every finding is a warning (a workspace that has not chosen keeps today\'s behaviour)', () => {
  const w = workspace();
  setChecks(w, {});
  pageSession(w, 'b-warn', APPENDED);
  const r = hookRun(w, ['close', '--via=claude'], stopHook('b-warn'));
  assert.strictEqual(r.code, 0, r.err);
  assert.match(JSON.parse(r.out).systemMessage, /Project page projects\/Atlas\/Atlas\.md: Current Status appended to, not replaced/);
});
