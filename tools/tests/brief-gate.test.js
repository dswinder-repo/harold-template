#!/usr/bin/env node
/*
 * Tests for the morning-brief gate in bin/harold (`brief start` / `brief status`).
 *
 *   node --test tools/tests/brief-gate.test.js
 *
 * Each test runs bin/harold against a throwaway copy of this workspace, with HOME pointed at an empty
 * directory (so no real ~/.harold/env credentials are read) and HAROLD_NOW fixing the
 * clock. HAROLD_NOW without Z/offset is wall-clock time in HAROLD_TZ; with Z it is an absolute instant,
 * which is how the same moment is checked against different zones.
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
const SKIP = new Set(['.git', 'node_modules', 'search.db', '.brief-job.json', '.brief-context.md', '.housekeeping-job.json', '.housekeeping-context.md', '.last-boot']);

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-brief-gate-'));
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  spawnSync('git', ['init', '-q'], { cwd: ws });
  return { dir, ws, home };
}

function harold(w, args, env = {}) {
  const out = path.join(w.dir, `gh-output-${Math.random().toString(36).slice(2)}`);
  const clean = { ...process.env };
  for (const k of ['HAROLD_TZ', 'HAROLD_NOW', 'GITHUB_ACTIONS', 'CLAUDE_CODE_REMOTE', 'GITHUB_OUTPUT', 'HAROLD_ROOT', 'CLAUDE_PROJECT_DIR']) delete clean[k];
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000,
    env: { ...clean, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none'), GITHUB_OUTPUT: out, ...env },
  });
  let gh = ''; try { gh = fs.readFileSync(out, 'utf8'); } catch (_) {}
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', gh };
}
const status = (w, env) => harold(w, ['brief', 'status'], env);
const isDue = r => /Scheduled brief: DUE now/.test(r.out);
const notDue = r => /Scheduled brief: not due/.test(r.out);

const w = workspace();
test.after(() => fs.rmSync(w.dir, { recursive: true, force: true }));

test('the time gate: due at or after HAROLD_BRIEF_TIME in HAROLD_TZ (default 06:30), within the window after it', () => {
  const chi = { HAROLD_TZ: 'America/Chicago' };
  // default 06:30: just after midnight and before 06:30 are not due (an hourly scheduler that wakes then stops in seconds)
  const early = status(w, { ...chi, HAROLD_NOW: '2026-12-14T00:40:00' });
  assert.ok(notDue(early)); assert.match(early.out, /the brief is due at 06:30 \(HAROLD_BRIEF_TIME\)/);
  assert.ok(notDue(status(w, { ...chi, HAROLD_NOW: '2026-10-05T06:29:00' })));
  assert.ok(isDue(status(w, { ...chi, HAROLD_NOW: '2026-10-05T06:30:00' })));
  assert.ok(isDue(status(w, { ...chi, HAROLD_NOW: '2026-10-05T12:29:00' })), 'inside the default 6-hour window');
  const late = status(w, { ...chi, HAROLD_NOW: '2026-10-05T12:30:00' });
  assert.ok(notDue(late)); assert.match(late.out, /6 hour\(s\) or more after the brief time 06:30 \(HAROLD_BRIEF_WINDOW_HOURS\)/);
  // the operator's own time, from the environment or the committed settings file
  const own = { ...chi, HAROLD_BRIEF_TIME: '08:15' };
  assert.ok(notDue(status(w, { ...own, HAROLD_NOW: '2026-10-05T08:14:00' })));
  const at = status(w, { ...own, HAROLD_NOW: '2026-10-05T08:15:00' });
  assert.ok(isDue(at)); assert.match(at.out, /HAROLD_BRIEF_TIME=08:15 \(set\)/);
  assert.ok(isDue(status(w, { ...own, HAROLD_NOW: '2026-10-05T22:00:00', HAROLD_BRIEF_WINDOW_HOURS: '0' })), '0 = no limit');
  assert.ok(notDue(status(w, { ...own, HAROLD_NOW: '2026-10-05T10:15:00', HAROLD_BRIEF_WINDOW_HOURS: '2' })));
  const bad = status(w, { ...chi, HAROLD_BRIEF_TIME: 'seven', HAROLD_NOW: '2026-10-05T06:40:00' });
  assert.ok(isDue(bad)); assert.match(bad.out, /HAROLD_BRIEF_TIME=06:30 \("seven" is not HH:MM, so the default\)/);
  assert.match(status(w, { ...chi, HAROLD_NOW: '2026-10-05T09:15:00' }).out, /the brief is on demand here \(no scheduled brief has written a draft in the last 14 days\)/);
  // A workspace whose scheduled brief has written a draft lately is told to look for a missed one.
  const briefs = path.join(w.ws, 'office/briefs'); fs.mkdirSync(briefs, { recursive: true });
  fs.writeFileSync(path.join(briefs, '2026-10-01.md'), '# brief\n');
  assert.match(status(w, { ...chi, HAROLD_NOW: '2026-10-05T09:15:00' }).out, /The morning brief runs on its schedule/);
  fs.rmSync(path.join(briefs, '2026-10-01.md'));
});

test('the brief time is read in HAROLD_TZ, so daylight saving needs no attention', () => {
  // 06:40 in Chicago is 11:40Z in October (CDT) and 12:40Z in December (CST): both due; an hour earlier in UTC, not yet
  assert.ok(isDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T11:40:00Z' })));
  assert.ok(isDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-12-14T12:40:00Z' })));
  assert.ok(notDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-12-14T11:40:00Z' })));
});

test('a committed settings file sets the brief time', () => {
  const sf = path.join(w.ws, 'office/settings');
  const had = fs.existsSync(sf), before = had ? fs.readFileSync(sf, 'utf8') : null;
  fs.mkdirSync(path.dirname(sf), { recursive: true });
  fs.writeFileSync(sf, (before || '') + '\nHAROLD_BRIEF_TIME="07:45"\n');
  try {
    assert.ok(notDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T07:30:00' })));
    assert.ok(isDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T07:50:00' })));
  } finally { if (had) fs.writeFileSync(sf, before); else fs.rmSync(sf); }
});

test('due: brief start writes the context and reports due=true', () => {
  const r = harold(w, ['brief', 'start'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T06:45:00' });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out, /^START 2026-10-05/);
  assert.match(r.gh, /due=true/);
  assert.ok(fs.statSync(path.join(w.ws, 'office/logs/.brief-context.md')).size > 1000);
  // a second start in the same run (workflow step, then the prompt) keeps the first
  const again = harold(w, ['brief', 'start'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T06:50:00' });
  assert.match(again.out, /^START \(already started/);
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-job.json'));
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-context.md'));
});

test('weekend: not due, even after the brief time', () => {
  const sat = harold(w, ['brief', 'start'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-03T09:00:00' });
  assert.strictEqual(sat.code, 0);
  assert.match(sat.out, /^NOT DUE: it is Saturday in America\/Chicago/);
  assert.ok(notDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-04T09:00:00' })));
});

test('--ignore-time: a harness scheduler\'s own schedule is the clock; the weekday and one-a-day checks still apply', () => {
  const r = harold(w, ['brief', 'start', '--ignore-time'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T05:10:00' });
  assert.match(r.out, /^START 2026-10-05/, r.out + r.err);
  assert.match(r.out, /the scheduler's own time \(--ignore-time\)/);
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-job.json'));
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-context.md'));
  assert.match(harold(w, ['brief', 'start', '--ignore-time'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-03T05:10:00' }).out, /^NOT DUE: it is Saturday/);
});

test('--force overrides the weekend and the clock', () => {
  assert.ok(isDue(harold(w, ['brief', 'status'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-03T03:00:00' })) === false);
  assert.ok(notDue(status(w, { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T03:00:00' })), 'a weekday before the brief time');
  const early = harold(w, ['brief', 'start', '--force'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T03:00:00' });
  assert.match(early.out, /^START 2026-10-05/);
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-job.json'));
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-context.md'));
  const r = harold(w, ['brief', 'start', '--force'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-03T03:00:00' });
  assert.match(r.out, /^START 2026-10-03/);
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-job.json'));
  fs.rmSync(path.join(w.ws, 'office/logs/.brief-context.md'));
});

test("today's draft already exists: not due", () => {
  const p = path.join(w.ws, 'office/briefs/2026-10-05.md');
  fs.writeFileSync(p, '---\ndate: 2026-10-05\n---\n\nbrief\n');
  try {
    const r = harold(w, ['brief', 'start'], { HAROLD_TZ: 'America/Chicago', HAROLD_NOW: '2026-10-05T07:00:00' });
    assert.strictEqual(r.code, 0);
    assert.match(r.out, /^NOT DUE: today's brief \(office\/briefs\/2026-10-05\.md\) already exists/);
    // the draft is keyed on the LOCAL date: the next local day in Tokyo is still due
    assert.ok(isDue(status(w, { HAROLD_TZ: 'Asia/Tokyo', HAROLD_NOW: '2026-10-05T21:45:00Z' })));   // Tuesday 06:45 there
  } finally { fs.rmSync(p); }
});

test('the same instant is judged in each HAROLD_TZ (the weekday, the local date and the local clock)', () => {
  const at = { HAROLD_NOW: '2026-10-05T11:40:00Z' }; // Monday 11:40 UTC
  assert.ok(isDue(status(w, { ...at, HAROLD_TZ: 'America/Chicago' })), 'Chicago Monday 06:40 → due');
  assert.ok(notDue(status(w, { ...at, HAROLD_TZ: 'Asia/Tokyo' })), 'Tokyo Monday 20:40, past the window → not due');
  const nz = status(w, { ...at, HAROLD_TZ: 'Pacific/Auckland' }); // Tuesday 00:40 local
  assert.ok(notDue(nz)); assert.match(nz.out, /it is 00:40 in Pacific\/Auckland/);
  // Sunday evening in UTC is Monday morning in Sydney
  assert.ok(isDue(status(w, { HAROLD_NOW: '2026-10-04T20:00:00Z', HAROLD_TZ: 'Australia/Sydney' })), 'Sydney Monday 07:00 → due');
  assert.ok(notDue(status(w, { HAROLD_NOW: '2026-10-04T20:00:00Z', HAROLD_TZ: 'UTC' })), 'UTC Sunday → weekend');
});

test('settings are read from ~/.harold/env when not in the environment', () => {
  const envFile = path.join(w.home, 'harold-env');
  fs.writeFileSync(envFile, 'export HAROLD_TZ="Asia/Kolkata"\n');
  const r = status(w, { HAROLD_ENV_FILE: envFile, HAROLD_NOW: '2026-10-05T09:05:00' });
  assert.ok(isDue(r)); assert.match(r.out, /HAROLD_TZ=Asia\/Kolkata \(set\)/);
});

test('check warns when HAROLD_TZ is unset, on every machine (review X-02)', () => {
  const unset = JSON.parse(harold(w, ['check', '--json']).out);
  assert.ok(unset.warnings.some(x => /HAROLD_TZ is not set, so dates follow this machine's zone/.test(x)), JSON.stringify(unset.warnings));
  const set = JSON.parse(harold(w, ['check', '--json'], { HAROLD_TZ: 'America/Chicago' }).out);
  assert.ok(!set.warnings.some(x => /HAROLD_TZ/.test(x)), JSON.stringify(set.warnings));
});

test('in GitHub Actions without HAROLD_TZ, say so clearly', () => {
  const r = status(w, { GITHUB_ACTIONS: 'true', TZ: 'UTC', HAROLD_NOW: '2026-10-05T11:00:00Z' });
  assert.match(r.out, /::warning::HAROLD_TZ is not set/);
  const bad = status(w, { HAROLD_TZ: 'Mars/Olympus', TZ: 'UTC', HAROLD_NOW: '2026-10-05T11:00:00Z' });
  assert.match(bad.err, /HAROLD_TZ "Mars\/Olympus" is not an IANA time zone name/);
});
