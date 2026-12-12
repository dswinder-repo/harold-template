#!/usr/bin/env node
/*
 * Tests for the action-items gate in bin/harold close: a meeting note added or changed this session
 * must carry a task reference on every top-level item under its "Action items" heading (a tracker ID
 * such as ABC-123, a URL, or "(no task: <reason>)"). Notes not touched this session are never checked.
 *
 *   node --test tools/tests/action-items.test.js
 *
 * Each workspace is a throwaway copy of this repository (its own git repo, no remote), with HOME
 * pointed at an empty directory so no real ~/.harold/env, CRM or task-manager credentials are read.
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

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-actions-'));
  dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home');
  fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) && !/\/office\/briefs\/\d{4}-\d{2}-\d{2}\.md$/.test(s) });
  // close_checks off: these tests are about action items; the blocks are tested in close-checks.test.js.
  const cfg = path.join(ws, 'tools/jobs/housekeeping.json');
  if (fs.existsSync(cfg)) fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), close_checks: {} }, null, 2));
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test');
  g('add', '-A'); g('commit', '-qm', 'init');
  const w = { dir, ws, home, g };
  // Record the scheduled work due today, so a clean close is clean on any date the tests run.
  const chk = JSON.parse(run(w, ['check', '--json']).out);
  w.today = chk.today.iso;
  return w;
}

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
const json = r => { try { return JSON.parse(r.out); } catch (e) { throw new Error(`not JSON (exit ${r.code}): ${r.out.slice(0, 300)} ${r.err.slice(0, 300)}`); } };
const claude = (event, id, extra = {}) => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: event, permission_mode: 'default', ...extra });

function daily(w) { fs.writeFileSync(path.join(w.ws, `daily/${w.today}-actions-test.md`), `# ${w.today} actions test\n\nFiled a meeting note.\n\n## Playbook run: meeting-debrief\n\n- [x] Card found (step 1)\n`); }
const meeting = (items, heading = '## Action Items') => `---\ntags: [meeting]\ndate: 2026-10-06\nattendees: []\ntype: call\nproject: global\nsource: notes\nlast_updated: 2026-10-06\n---\n# Pilot scoping call\n\n## Summary\n- Good call.\n\n${heading}\n${items}\n\n## Key Points\n- Not an action item, no ID needed.\n\n## Related\n- none\n`;

test('close warns on a meeting note changed this session whose action items carry no task reference, and passes once they do', () => {
  const w = workspace();
  assert.strictEqual(run(w, ['boot', '--via=claude'], claude('SessionStart', 'ai-1', { source: 'startup' })).code, 0);
  const note = `meetings/${w.today}-pilot-scoping.md`;
  fs.writeFileSync(path.join(w.ws, note), meeting([
    '- [ ] Send the revised deck to Jane Doe by Friday',
    '  - context: she asked for the pricing page too',
    '- Follow up: Jane Doe owes the signed NDA (ACME-42)',
    '1. Book the venue',
  ].join('\n')));
  daily(w);

  const blocked = json(run(w, ['close', '--via=claude'], claude('Stop', 'ai-1', { stop_hook_active: false })));
  assert.ok(blocked.systemMessage, 'close warns');
  assert.match(blocked.systemMessage, /action items without a task in meetings\/[\d-]+-pilot-scoping\.md/);
  assert.match(blocked.systemMessage, /pilot-scoping\.md:16: - \[ \] Send the revised deck to Jane Doe by Friday/);
  assert.match(blocked.systemMessage, /pilot-scoping\.md:19: 1\. Book the venue/);
  assert.match(blocked.systemMessage, /as a task card \(\S*bin\/harold task create "<title>" --project <name> --due YYYY-MM-DD, or a card in tasks\/ in the task format\)/);
  assert.match(blocked.systemMessage, /\(H-12\)/);
  assert.match(blocked.systemMessage, /\(no task: <reason>\)/);
  assert.doesNotMatch(blocked.systemMessage, /signed NDA/, 'an item with an ID passes');
  assert.doesNotMatch(blocked.systemMessage, /context: she asked/, 'a nested sub-item is detail, not an item');
  assert.doesNotMatch(blocked.systemMessage, /Not an action item/, 'items under other headings are not checked');

  fs.writeFileSync(path.join(w.ws, note), meeting([
    '- [ ] Send the revised deck to Jane Doe by Friday (EX-101)',
    '  - context: she asked for the pricing page too',
    '- Follow up: Jane Doe owes the signed NDA (ACME-42)',
    '1. Book the venue https://tasks.example.com/item/77',
    '- Think about the logo (no task: just an idea, not a commitment)',
  ].join('\n')));
  assert.deepStrictEqual(json(run(w, ['close', '--via=claude'], claude('Stop', 'ai-1', { stop_hook_active: true }))), {});
});

test("an action item passes with Harold's own ref (H-12) or any outside key (ABC-123); a lookalike does not", () => {
  const w = workspace();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'ai-4', { source: 'startup' }));
  const note = `meetings/${w.today}-refs.md`;
  fs.writeFileSync(path.join(w.ws, note), meeting([
    '- Send the revised deck (H-12)',
    '- Book the venue (H-33)',
    '- Follow up with the bank (ABC-123)',
    '- Draft the memo (T-0a1b2c3d)',
    '- Call the minister (h-12)',
    '- Email the partner (Q-1a2b3c)',
  ].join('\n')));
  daily(w);
  const r = json(run(w, ['close', '--via=claude'], claude('Stop', 'ai-4')));
  assert.ok(r.systemMessage, 'close warns');
  assert.match(r.systemMessage, /refs\.md:\d+: - Call the minister \(h-12\)/);
  assert.match(r.systemMessage, /refs\.md:\d+: - Email the partner \(Q-1a2b3c\)/);
  assert.doesNotMatch(r.systemMessage, /refs\.md:\d+: - (Send the revised deck|Book the venue|Follow up with the bank|Draft the memo)/, 'the four valid forms pass');
});

test('the heading match is case-insensitive at any level, an empty "(no task:)" is not a reason, and lowercase ids do not count', () => {
  const w = workspace();
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'ai-2', { source: 'startup' }));
  fs.writeFileSync(path.join(w.ws, `meetings/${w.today}-board.md`), meeting(['* Draft the board memo (no task: )', '+ Call the bank abc-12'].join('\n'), '### ACTION ITEMS from the board'));
  daily(w);
  const r = json(run(w, ['close', '--via=claude'], claude('Stop', 'ai-2')));
  assert.ok(r.systemMessage, 'close warns');
  assert.match(r.systemMessage, /board\.md:\d+: \* Draft the board memo/);
  assert.match(r.systemMessage, /board\.md:\d+: \+ Call the bank abc-12/);
});

test('a meeting note not touched this session never blocks close', () => {
  const w = workspace();
  // An old note with untasked items, committed before the session boots.
  fs.writeFileSync(path.join(w.ws, 'meetings/2026-01-05-old-call.md'), meeting('- Send the old deck'));
  fs.writeFileSync(path.join(w.ws, 'daily/2026-01-05-old.md'), '# old\n\n## Playbook run: meeting-debrief\n\n- [x] Card found (step 1)\n');
  w.g('add', '-A'); w.g('commit', '-qm', 'old meeting');
  run(w, ['boot', '--via=claude'], claude('SessionStart', 'ai-3', { source: 'startup' }));
  fs.appendFileSync(path.join(w.ws, 'office/facts.md'), `\n- test fact ${Date.now()}\n`);
  daily(w);
  assert.deepStrictEqual(json(run(w, ['close', '--via=claude'], claude('Stop', 'ai-3', { stop_hook_active: true }))), {});
});

test('close without a hook prints the problem and warns and exits 0', () => {
  const w = workspace();
  run(w, ['boot']);
  fs.writeFileSync(path.join(w.ws, `meetings/${w.today}-plain.md`), meeting('- Send the case studies'));
  daily(w);
  const r = run(w, ['close']);
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out + r.err, /action items without a task in meetings\/[\d-]+-plain\.md/);
});

test('with HAROLD_TASKS naming the operator\'s task manager, the message says to create each task there, not as a card', () => {
  const w = workspace();
  const env = { HAROLD_TASKS: 'Todoist' };
  run(w, ['boot'], undefined, env);
  fs.writeFileSync(path.join(w.ws, `meetings/${w.today}-plain.md`), meeting('- Send the case studies'));
  daily(w);
  const r = run(w, ['close'], undefined, env);
  assert.match(r.out + r.err, /action items without a task in meetings\/[\d-]+-plain\.md: every commitment in a meeting note becomes a task automatically\. Create each one in Todoist, the operator's task manager, through your harness's connector, and write its key or link on the item/);
  assert.doesNotMatch(r.out + r.err, /task create/);
});
