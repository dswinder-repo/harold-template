#!/usr/bin/env node
/*
 * A contact is found by its card's exact name (any case) or one of the card's aliases, never by part of a name:
 * logging a call with "Ann" must not land on Joanne Smith's card, and close's contacts check must not count Joanne's
 * card for "Ann". The commands close prints stay pasteable for a name with an apostrophe.
 *
 *   node --test tools/tests/contact-match.test.js
 *
 * Each workspace is a throwaway copy of this repository (its own git repo, no remote), with HOME pointed at an empty
 * directory.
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

function run(w, args, input) {
  const env = { ...process.env }; STRIP.forEach(k => delete env[k]);
  const r = spawnSync(process.execPath, [path.join(w.ws, 'bin/harold'), ...args], {
    cwd: w.ws, encoding: 'utf8', timeout: 120000, input: input === undefined ? '' : JSON.stringify(input),
    env: { ...env, HOME: w.home, HAROLD_ENV_FILE: path.join(w.home, 'none') },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-match-')); dirs.push(dir);
  const ws = path.join(dir, 'ws'), home = path.join(dir, 'home'); fs.mkdirSync(home);
  fs.cpSync(SRC, ws, { recursive: true, verbatimSymlinks: true, filter: s => !SKIP.has(path.basename(s)) });
  const g = (...a) => spawnSync('git', a, { cwd: ws, encoding: 'utf8' });
  g('init', '-q'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 'Test'); g('add', '-A'); g('commit', '-qm', 'init');
  const w = { ws, home };
  w.today = JSON.parse(run(w, ['check', '--json']).out).today.iso;
  return w;
}
const file = (w, contact, action, payload) => run(w, ['file', 'crm', JSON.stringify({ contact, action, payload })]);
const home = (w, key) => path.join(w.ws, JSON.parse(run(w, ['layout', '--json']).out).rows.find(r => r.key === key).path);
const people = w => home(w, 'people');
const start = id => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: 'SessionStart', permission_mode: 'default', source: 'startup' });
const stop = id => ({ session_id: id, transcript_path: '/tmp/t.jsonl', cwd: '/tmp', hook_event_name: 'Stop', permission_mode: 'default', stop_hook_active: false });

test('log_interaction never files on a card whose name only contains the given name; exact names and aliases match', () => {
  const w = workspace();
  assert.match(file(w, 'Joanne Smith', 'upsert_contact', {}).out, /created person card/);
  const card = path.join(people(w), 'Joanne Smith.md'), before = fs.readFileSync(card, 'utf8');
  const ann = file(w, 'Ann', 'log_interaction', { subject: 'Intro call' });
  assert.strictEqual(ann.code, 2, ann.out + ann.err);
  assert.match(ann.err, /no person or company card for "Ann" \(near matches, not used: Joanne Smith; give the full name, or add "Ann" to that card's aliases\)/);
  assert.strictEqual(fs.readFileSync(card, 'utf8'), before, "Joanne Smith's card is untouched");
  const task = file(w, 'Ann', 'crm_task', { title: 'Send Ann the deck', project: 'global' });
  assert.strictEqual(task.code, 2, 'a contact task for "Ann" is refused the same way');
  assert.match(file(w, 'joanne smith', 'log_interaction', { subject: 'Exact name, any case' }).out, /logged on Joanne Smith/);
  fs.writeFileSync(card, fs.readFileSync(card, 'utf8').replace(/^tags: \[person\]$/m, 'tags: [person]\naliases: [Jo]'));
  assert.match(file(w, 'Jo', 'log_interaction', { subject: 'Through the alias' }).out, /logged on Joanne Smith/);
  assert.strictEqual(run(w, ['task', 'create', 'Call Ann', '--project', 'global', '--contact', 'Ann']).code, 2, 'task create --contact matches the same way');
});

test("close's contacts check never counts a partial name as filed, and its commands paste for a name with an apostrophe", () => {
  const w = workspace(), id = 'match-1';
  assert.strictEqual(run(w, ['boot', '--via=claude'], start(id)).code, 0);
  file(w, 'Joanne Smith', 'upsert_contact', {});
  file(w, 'Joanne Smith', 'log_interaction', { subject: 'Filed today' });
  file(w, "Zoë O'Brien-Ngũgĩ", 'upsert_contact', {});
  const daily = path.join(home(w, 'daily'), `${w.today} Match Test.md`);
  fs.writeFileSync(daily, `# ${w.today} Match Test\n\n## Contacts Touched\n\n- Ann: intro call\n- Zoë O'Brien-Ngũgĩ: catch-up\n`);
  const r = run(w, ['close', '--via=claude'], stop(id));
  const msg = (JSON.parse(r.out || '{}').systemMessage) || r.out + r.err;
  assert.match(msg, /contact touched but no card: Ann — no person or company card for "Ann" \(near matches, not used: Joanne Smith/);
  assert.doesNotMatch(msg, /contact touched but not filed: Joanne Smith/);
  const cmd = msg.match(/contact touched but not filed: Zoë O'Brien-Ngũgĩ[^\n]*?file (?:contact|crm) ('(?:[^']|'\\'')*')/);
  assert.ok(cmd, msg);
  const echoed = spawnSync('sh', ['-c', `printf %s ${cmd[1]}`], { encoding: 'utf8' }).stdout;
  assert.deepStrictEqual(JSON.parse(echoed), { contact: "Zoë O'Brien-Ngũgĩ", action: 'log_interaction', payload: { subject: '...' } });
});
