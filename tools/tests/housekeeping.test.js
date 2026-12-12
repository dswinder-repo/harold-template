#!/usr/bin/env node
/*
 * Tests for the housekeeping gate and job in bin/harold (`housekeeping start | finish | status`), and for
 * what sessions do with the one housekeeping trigger (the clean-up audit, the 1st and the 15th; the weekly scan and month-end review were retired 25 Nov) when tools/jobs/housekeeping.json says "cloud": true.
 *
 *   node --test tools/tests/housekeeping.test.js
 *
 * Each workspace is a throwaway copy of this repository (its own git repo, no remote), with HOME pointed
 * at an empty directory (no real ~/.harold/env is read) and HAROLD_NOW fixing the clock. HAROLD_NOW
 * without Z/offset is wall-clock time in HAROLD_TZ; with Z it is an absolute instant, which is how the same
 * moment is judged in different zones.
 *
 * Calendar used below: 2026-10-01 Thursday, the 1st; 2026-10-15 Thursday, the 15th; 2026-10-30 Friday, the last business day of October (the 31st
 * is a Saturday); 2026-11-01 Sunday; 2027-01-01 Friday (the 1st and a Friday); 2026-05-29 Friday (May 31
 * is a Sunday); 2026-02-27 Friday (Feb 28 is a Saturday); 2027-01-29 Friday (Jan 31 is a Sunday);
 * 2026-09-30 Wednesday (a month that ends on a weekday).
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

function workspace({ cloud = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-housekeeping-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) && !/\/office\/briefs\/housekeeping-notes\.md$/.test(s) });
  const cfg = path.join(ws, 'tools/jobs/housekeeping.json');
  // close_checks off: these tests are about the jobs; the blocks are tested in close-checks.test.js.
  fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), cloud, close_checks: {} }, null, 2));
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
  g('add', '-A'); g('commit', '-qm', 'init');
  return { dir, ws, home, git: g };
}

const STRIP = ['HAROLD_JOB', 'HAROLD_TZ', 'HAROLD_NOW', 'HAROLD_ROOT', 'HAROLD_SESSION_ID', 'HAROLD_HOUSEKEEPING_JOB', 'CLAUDE_SESSION_ID', 'CLAUDE_PROJECT_DIR', 'CLAUDE_PLUGIN_ROOT', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'GITHUB_OUTPUT', 'HAROLD_DETACHED'];
function harold(w, args, env = {}) {
  const out = path.join(w.dir, `gh-output-${Math.random().toString(36).slice(2)}`);
  const clean = { ...process.env };
  STRIP.forEach(k => delete clean[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: '',
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), GITHUB_OUTPUT: out, ...env },
  });
  let gh = ''; try { gh = fs.readFileSync(out, 'utf8'); } catch (_) {}
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', gh };
}
// `housekeeping status` judges each job on its own; returns { 'full-audit': true|false } (true = its day, not run yet)
function dueMap(w, env) {
  const r = harold(w, ['housekeeping', 'status'], env);
  assert.strictEqual(r.code, 0, r.out + r.err);
  const m = {};
  for (const id of ['full-audit']) {
    const line = r.out.split('\n').find(l => l.startsWith(`- ${id}:`));
    assert.ok(line, `no status line for ${id}:\n${r.out}`);
    m[id] = /its day today, not run yet/.test(line);
  }
  return m;
}
const dueJobs = (w, env) => Object.entries(dueMap(w, env)).filter(([, v]) => v).map(([k]) => k);
function clearJob(w) { for (const f of ['office/logs/.housekeeping-job.json', 'office/logs/.housekeeping-context.md']) fs.rmSync(path.join(w.ws, f), { force: true }); }

const w = workspace();

test('cloud off (the shipped default): start is not due', () => {
  const off = workspace({ cloud: false });
  const r = harold(off, ['housekeeping', 'start'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-01T09:00:00' });
  assert.strictEqual(r.code, 0);
  assert.match(r.out, /^NOT DUE: cloud housekeeping is off/);
  assert.strictEqual(r.out.trim().split('\n').length, 1);
  assert.match(r.gh, /due=false/);
  assert.ok(!fs.existsSync(path.join(off.ws, 'office/logs/.housekeeping-context.md')), 'nothing expensive ran');
  const chk = JSON.parse(harold(off, ['check', '--json'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-01T09:00:00' }).out);
  assert.strictEqual(chk.triggers, undefined, 'boot and check no longer list scheduled work');
  // the shipped file really is off
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(SRC, 'tools/jobs/housekeeping.json'), 'utf8')).cloud, false);
});

test('cloud on: boot and check say nothing about the audit (the cloud job runs it on its own schedule)', () => {
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-15T09:00:00' }; // the 15th
  const chk = JSON.parse(harold(w, ['check', '--json'], env).out);
  assert.strictEqual(chk.triggers, undefined);
  const boot = harold(w, ['boot'], { ...env, HAROLD_SESSION_ID: 'hk-boot' });
  assert.doesNotMatch(boot.out, /full-audit|Scheduled work|Housekeeping \(cloud job\)/);
});

test('full audit: the 1st and the 15th in HAROLD_TZ, the same instant judged in each zone', () => {
  const at = { HAROLD_NOW: '2026-11-01T02:00:00Z' };
  assert.deepStrictEqual(dueJobs(w, { ...at, HAROLD_TZ: 'America/New_York' }), [], 'New York: Saturday Oct 31');
  assert.deepStrictEqual(dueJobs(w, { ...at, HAROLD_TZ: 'America/Los_Angeles' }), [], 'Los Angeles: Oct 31');
  assert.deepStrictEqual(dueJobs(w, { ...at, HAROLD_TZ: 'Asia/Tokyo' }), ['full-audit'], 'Tokyo: Sunday Nov 1');
  assert.deepStrictEqual(dueJobs(w, { ...at, HAROLD_TZ: 'Pacific/Auckland' }), ['full-audit'], 'Auckland: Nov 1');
  assert.deepStrictEqual(dueJobs(w, { HAROLD_NOW: '2026-11-02T00:30:00', HAROLD_TZ: 'Europe/Berlin' }), [], 'the 2nd: not due');
  const mid = { HAROLD_NOW: '2026-11-15T02:00:00Z' };
  assert.deepStrictEqual(dueJobs(w, { ...mid, HAROLD_TZ: 'America/New_York' }), [], 'New York: Nov 14');
  assert.deepStrictEqual(dueJobs(w, { ...mid, HAROLD_TZ: 'Asia/Tokyo' }), ['full-audit'], 'Tokyo: Nov 15');
  assert.deepStrictEqual(dueJobs(w, { HAROLD_NOW: '2026-11-16T09:00:00', HAROLD_TZ: 'UTC' }), [], 'the 16th: not due');
  assert.deepStrictEqual(dueJobs(w, { HAROLD_NOW: '2026-11-30T09:00:00', HAROLD_TZ: 'UTC' }), [], 'the last day of the month: no month-end review any more');
});

test('start: the audit runs once on its day; a second start keeps it; a job with its daily note is done for the day', () => {
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-15T01:00:00' };
  const r = harold(w, ['housekeeping', 'start'], env);
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out, /^START full-audit \(FULL AUDIT\) 2026-10-15/);
  assert.match(r.out, /Write daily\/2026-10-15 Full Audit\.md \(it is the record that the job ran\)/);
  assert.match(r.gh, /due=true/); assert.match(r.gh, /job=full-audit/);
  const ctx = fs.readFileSync(path.join(w.ws, 'office/logs/.housekeeping-context.md'), 'utf8');
  assert.ok(ctx.length > 1000);
  const again = harold(w, ['housekeeping', 'start'], { ...env, HAROLD_NOW: '2026-10-15T01:05:00' });
  assert.match(again.out, /^START \(already started .*\) — job: full-audit/);
  clearJob(w);
  harold(w, ['file', 'daily', 'Full Audit', 'Scan done.'], env);   // the daily note is the record that the job ran
  const done = harold(w, ['housekeeping', 'start'], { ...env, HAROLD_NOW: '2026-10-15T07:00:00' });
  assert.match(done.out, /^NOT DUE: .*full-audit: already done today \(2026-10-15\)/);
  clearJob(w);
});

test('a job\'s daily note under the old name (date-full-audit) still counts as the record that it ran', () => {
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-11-15T07:00:00' };
  fs.writeFileSync(path.join(w.ws, 'daily/2026-11-15-full-audit.md'), '---\ntags: [daily]\ndate: 2026-11-15\n---\n# 2026-11-15 — full-audit\n\nScan done.\n');
  assert.match(harold(w, ['housekeeping', 'start'], env).out, /^NOT DUE: .*full-audit: already done today \(2026-11-15\)/);
  fs.rmSync(path.join(w.ws, 'daily/2026-11-15-full-audit.md'));
  clearJob(w);
});

test('a Friday that is the 1st: the full audit goes first', () => {
  const r = harold(w, ['housekeeping', 'start'], { HAROLD_TZ: 'Europe/London', HAROLD_NOW: '2027-01-01T01:00:00' });
  assert.match(r.out, /^START full-audit/);
  clearJob(w);
});

test('a named job, --force and bad input', () => {
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-02T09:00:00' };
  const named = harold(w, ['housekeeping', 'start', 'full-audit'], env);
  assert.strictEqual(named.code, 0);
  assert.match(named.out, /^NOT DUE: full-audit: it is 2026-10-02; the full audit runs on the 1st and the 15th of the month/);
  const forced = harold(w, ['housekeeping', 'start', 'full-audit', '--force'], env);
  assert.match(forced.out, /^START full-audit .*\n.*forced with --force/);
  clearJob(w);
  assert.strictEqual(harold(w, ['housekeeping', 'start', '--force'], env).code, 2, '--force needs a job');
  assert.strictEqual(harold(w, ['housekeeping', 'start', 'spring-clean'], env).code, 2);
});

test('finish: refuses until the daily note is written, then commits everything except runtime state', () => {
  const x = workspace();
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-01T02:00:00' };
  assert.match(harold(x, ['housekeeping', 'start'], env).out, /^START full-audit/);
  const early = harold(x, ['housekeeping', 'finish'], env);
  assert.strictEqual(early.code, 2);
  assert.match(early.out, /no daily note/);
  fs.appendFileSync(path.join(x.ws, 'office/facts.md'), '\n- Audit checked a fact.\n');
  harold(x, ['file', 'daily', 'Full Audit', 'Checked alerts, events, names.'], env);
  const ok = harold(x, ['housekeeping', 'finish'], env);
  assert.strictEqual(ok.code, 0, ok.out + ok.err);
  assert.match(ok.out, /^FINISH ok: full-audit 2026-10-01, \d+ file\(s\) committed locally/);
  const files = x.git('show', '--name-only', '--format=%s', 'HEAD').stdout;
  assert.match(files, /^chore\(housekeeping\): full-audit 2026-10-01/);
  assert.match(files, /office\/facts\.md/); assert.match(files, /daily\/2026-10-01 Full Audit\.md/);
  assert.doesNotMatch(files, /housekeeping-job|housekeeping-context/);
  assert.match(harold(x, ['housekeeping', 'finish'], env).out, /already saved/);
});

test('finish --anyway saves an unfinished job, notes it for the brief, and does not start it again today', () => {
  const x = workspace();
  const env = { HAROLD_TZ: 'Asia/Tokyo', HAROLD_NOW: '2026-11-01T03:00:00' };
  assert.match(harold(x, ['housekeeping', 'start'], env).out, /^START full-audit/);
  fs.writeFileSync(path.join(x.ws, 'research/half-done.md'), '---\ntags: [intel]\n---\n\npartial work\n');
  const r = harold(x, ['housekeeping', 'finish', '--anyway'], env);
  assert.strictEqual(r.code, 1, r.out + r.err);
  assert.match(r.out, /^FINISH saved UNFINISHED: full-audit 2026-11-01/);
  const notes = fs.readFileSync(path.join(x.ws, 'office/briefs/housekeeping-notes.md'), 'utf8');
  assert.match(notes, /## New\n\n- 2026-11-01 full-audit: the unattended job ended unfinished/);
  assert.match(x.git('show', '--name-only', 'HEAD').stdout, /research\/half-done\.md/);
  assert.match(harold(x, ['housekeeping', 'start'], { ...env, HAROLD_NOW: '2026-11-01T06:00:00' }).out, /^NOT DUE: .*full-audit: already done today/);
  // A fresh checkout (the next scheduled wake-up) has no job file: the committed daily note, written saying the run
  // ended unfinished, is what stops the job starting again today.
  const shown = x.git('show', '--name-only', '--format=', 'HEAD').stdout;
  const note = shown.split('\n').find(f => /2026-11-01 Full Audit\.md$/.test(f));
  assert.ok(note, shown);
  assert.match(fs.readFileSync(path.join(x.ws, note), 'utf8'), /ended unfinished \(no daily note\)[\s\S]*does not start again today/);
  const jobFile = x.git('ls-files', '--others', '--ignored', '--exclude-standard').stdout.split('\n').find(f => f.endsWith('.housekeeping-job.json'));
  assert.ok(jobFile, 'the job file is local and gitignored');
  fs.rmSync(path.join(x.ws, jobFile));
  assert.match(harold(x, ['housekeeping', 'start'], { ...env, HAROLD_NOW: '2026-11-01T09:00:00' }).out, /^NOT DUE: .*full-audit: already done today/);
  // boot points at the waiting note
  assert.match(harold(x, ['boot'], { ...env, HAROLD_SESSION_ID: 'notes-check' }).out, /Housekeeping notes: 1 new/);
});

test('close inside a cloud job checks the job, not session filing, and saves it once everything is recorded', () => {
  const x = workspace();
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-01T02:00:00', GITHUB_ACTIONS: 'true' };
  assert.match(harold(x, ['housekeeping', 'start'], env).out, /^START full-audit/);
  const blocked = harold(x, ['close'], env);
  assert.strictEqual(blocked.code, 2);
  assert.match(blocked.err, /HAROLD CLOSE \(housekeeping job full-audit 2026-10-01\): not finished/);
  harold(x, ['file', 'daily', 'full-audit', 'Scan done.'], env);
  const ok = harold(x, ['close'], env);
  assert.strictEqual(ok.code, 0, ok.out + ok.err);
  assert.match(ok.out, /housekeeping job full-audit 2026-10-01 saved/);
  assert.match(x.git('log', '-1', '--format=%s').stdout, /^chore\(housekeeping\): full-audit 2026-10-01 \(github\)/);
  // a hook close after give-up attempts saves anyway (a cloud checkout is thrown away)
  const y = workspace();
  harold(y, ['housekeeping', 'start'], env);
  const hook = input => spawnSync(process.execPath, [path.join(y.ws, 'bin/harold'), 'close', '--via=claude'], { cwd: y.ws, encoding: 'utf8', input: JSON.stringify(input), env: { ...process.env, HOME: y.home, HAROLD_ENV_FILE: path.join(y.home, 'none'), ...env } });
  for (let i = 0; i < 2; i++) assert.match(hook({ session_id: 'hk', hook_event_name: 'Stop', stop_hook_active: i > 0 }).stdout, /"decision":"block"/);
  const last = hook({ session_id: 'hk', hook_event_name: 'Stop', stop_hook_active: true });
  assert.match(last.stdout, /systemMessage.*ended unfinished after 3 close checks/);
  assert.match(fs.readFileSync(path.join(y.ws, 'office/briefs/housekeeping-notes.md'), 'utf8'), /full-audit: the unattended job ended unfinished/);
});

test('a scheduled job on a machine that is not a cloud runner: close runs in job mode while the job runs (review X-04)', () => {
  const env = { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T07:00:00', HAROLD_SESSION_ID: 'laptop-job' };  // a Monday, after 06:30
  // The morning brief, run by cron on a laptop or server: its marker shows it running.
  const x = workspace();
  assert.match(harold(x, ['brief', 'start'], env).out, /^START 2026-10-05 — runner: local/);
  const blocked = harold(x, ['close'], env);
  assert.strictEqual(blocked.code, 2, blocked.out + blocked.err);
  assert.match(blocked.err, /HAROLD CLOSE \(scheduled brief job 2026-10-05\): not finished/);
  assert.doesNotMatch(blocked.err, /knowledge file\(s\) changed/, 'job mode, not session filing');
  fs.writeFileSync(path.join(x.ws, 'office/briefs/2026-10-05.md'), '---\ndate: 2026-10-05\n---\n\n# Brief\n\n' + 'A line of the brief.\n'.repeat(120));
  assert.match(harold(x, ['brief', 'finish'], env).out, /^FINISH ok/);
  const ok = harold(x, ['close'], env);
  assert.strictEqual(ok.code, 0, ok.out + ok.err);
  assert.match(ok.out, /brief job 2026-10-05 finished/, "the job agent's own last close, just after finishing");
  // Housekeeping the same way.
  const h = workspace();
  assert.match(harold(h, ['housekeeping', 'start', 'full-audit', '--force'], env).out, /^START full-audit/);
  const hb = harold(h, ['close'], env);
  assert.strictEqual(hb.code, 2, hb.out + hb.err);
  assert.match(hb.err, /HAROLD CLOSE \(housekeeping job full-audit 2026-10-05\): not finished/);
  // A not-due gate run did no work: there, a session's close stays a session's close, unless the scheduler says
  // it runs only jobs (HAROLD_JOB=1, as GitHub Actions and routines are taken to).
  const y = workspace();
  assert.match(harold(y, ['brief', 'start'], { ...env, HAROLD_NOW: '2026-10-04T06:10:00' }).out, /^NOT DUE/);   // a Sunday: no brief is due
  const session = harold(y, ['close'], { ...env, HAROLD_NOW: '2026-10-04T06:12:00' });
  assert.strictEqual(session.code, 0, session.out + session.err);
  assert.match(session.out, /harold close/, 'session filing applies');
  const job = harold(y, ['close'], { ...env, HAROLD_NOW: '2026-10-04T06:12:00', HAROLD_JOB: '1' });
  assert.strictEqual(job.code, 0, job.out + job.err);
  assert.match(job.out, /brief job 2026-10-04 not due/);
});

test('size budgets: a startup file over budget is a warning; housekeeping.json can override a budget', () => {
  const x = workspace();
  const env = { HAROLD_TZ: 'UTC', HAROLD_NOW: '2026-10-01T09:00:00' };
  assert.ok(!JSON.parse(harold(x, ['check', '--json'], env).out).warnings.some(m => /over its/.test(m)), 'the starter is under budget');
  // The processes file (office/processes.md, when a workspace keeps one) has a 15k budget.
  const mem = 'office/processes.md';
  fs.writeFileSync(path.join(x.ws, mem), '# Processes\n\n' + 'x'.repeat(16000) + '\n');
  assert.ok(JSON.parse(harold(x, ['check', '--json'], env).out).warnings.some(m => m.startsWith(mem) && / is \d+k chars, over its 15k budget/.test(m)));
  const cfg = path.join(x.ws, 'tools/jobs/housekeeping.json');
  fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), size_budgets: { 'office/processes.md': 30000 } }));
  assert.ok(!JSON.parse(harold(x, ['check', '--json'], env).out).warnings.some(m => /over its/.test(m)));
});

test('size budgets: AGENTS.md over its budget warns to move detail into its owning playbook or role; HAROLD_AGENTS_BUDGET sets the budget', () => {
  const x = workspace();
  const env = { HAROLD_TZ: 'UTC', HAROLD_NOW: '2026-10-01T09:00:00' };
  const warns = e => JSON.parse(harold(x, ['check', '--json'], { ...env, ...e }).out).warnings.filter(m => m.startsWith('AGENTS.md '));
  const size = fs.statSync(path.join(x.ws, 'AGENTS.md')).size;
  assert.deepStrictEqual(warns({ HAROLD_AGENTS_BUDGET: String(size + 1000) }), [], 'under its budget: no warning');
  const over = warns({ HAROLD_AGENTS_BUDGET: String(Math.max(1000, size - 2000)) });
  assert.strictEqual(over.length, 1, 'over its budget: one warning');
  assert.match(over[0], /over its \d+k budget: move detail into the playbook, role or file that owns it/);
  assert.doesNotMatch(over[0], /archive file/, 'AGENTS.md is all rules: never archived');
  // The setting wins over housekeeping.json, and a bad value falls back to the budget without it.
  const cfg = path.join(x.ws, 'tools/jobs/housekeeping.json');
  fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), size_budgets: { 'AGENTS.md': 1000 } }));
  assert.deepStrictEqual(warns({ HAROLD_AGENTS_BUDGET: String(size + 1000) }), []);
  assert.strictEqual(warns({ HAROLD_AGENTS_BUDGET: 'lots' }).length, 1, 'an unreadable setting is ignored');
});
