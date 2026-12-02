#!/usr/bin/env node
/*
 * Tests for the Harold plugin's skills (tools/harold-plugin/skills/). The plugin is the one copy of the skills: each
 * SKILL.md is a thin trigger that routes to a playbook that exists, with the connector as the fallback when no
 * workspace is checked out. No second copy lives in .claude/skills or tools/cowork-skills.
 *
 *   node --test tests/plugin-skills.test.js
 *
 * Reads this repository's files directly; nothing is run.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// The workspace root: the nearest folder above this file holding bin/harold-layout.json.
const REPO = (() => { let d = __dirname; while (!fs.existsSync(path.join(d, 'bin', 'harold-layout.json')) && path.dirname(d) !== d) d = path.dirname(d); return d; })();
const PLAYBOOKS = require(path.join(REPO, 'bin/harold-layout.js')).load(REPO).playbooks;
const SKILLS = path.join(REPO, 'tools/harold-plugin/skills');
const EXPECTED = ['analyst', 'compile', 'debrief', 'done', 'intake', 'morning-brief', 'push', 'status'];
const read = f => fs.readFileSync(f, 'utf8');
const front = t => { const m = t.match(/^---\n([\s\S]*?)\n---\n/); return m ? Object.fromEntries(m[1].split('\n').map(l => l.match(/^(\w[\w-]*):\s*(.*)$/)).filter(Boolean).map(m => [m[1], m[2].replace(/^"|"$/g, '')])) : null; };

test('the plugin ships every Harold skill, each with a name matching its folder and a trigger description', () => {
  const have = fs.readdirSync(SKILLS).filter(d => fs.existsSync(path.join(SKILLS, d, 'SKILL.md')));
  for (const name of EXPECTED) {
    assert.ok(have.includes(name), `missing skill ${name}`);
    const fm = front(read(path.join(SKILLS, name, 'SKILL.md')));
    assert.ok(fm, `${name}: no frontmatter`);
    assert.strictEqual(fm.name, name);
    assert.ok((fm.description || '').length > 80, `${name}: description too short to trigger on`);
  }
});

test('each skill routes to playbooks that exist, by workspace path and through the connector', () => {
  for (const name of EXPECTED) {
    const t = read(path.join(SKILLS, name, 'SKILL.md'));
    const targets = [...new Set([...t.matchAll(/`((?:playbooks?\/core\/[\w-]+\.md)|AGENTS\.md)`/g)].map(m => m[1]))];
    assert.ok(targets.length, `${name}: names no playbook`);
    for (const p of targets) assert.ok(fs.existsSync(path.join(REPO, p)), `${name}: points at ${p}, which does not exist`);
    assert.match(t, /harold_read/, `${name}: no connector fallback`);
    assert.match(t, /bin\/harold boot/, `${name}: does not boot first in a workspace`);
  }
});

test('skills stay thin: the procedure lives in the playbook, not the skill', () => {
  for (const name of EXPECTED) {
    const t = read(path.join(SKILLS, name, 'SKILL.md'));
    assert.ok(t.length < 4000, `${name}: ${t.length} characters; move procedure into its playbook`);
  }
});

test('tasks come from Harold\'s task list: no skill or routed playbook sends tasks straight to Linear', () => {
  const files = EXPECTED.map(n => path.join(SKILLS, n, 'SKILL.md'))
    .concat(['analyst', 'compile', 'meeting-debrief', 'contacts', 'morning-brief', 'status'].map(p => path.join(REPO, `${PLAYBOOKS}/core/${p}.md`)).filter(f => fs.existsSync(f)));
  for (const f of files) {
    const t = read(f);
    assert.doesNotMatch(t, /harold-linear|team `?DUS`?|Create Linear task|Linear by default/, `${path.relative(REPO, f)} still sends tasks to Linear`);
  }
});

test('one copy: no duplicate skill folders outside the plugin', () => {
  for (const d of ['.claude/skills', 'tools/cowork-skills']) assert.ok(!fs.existsSync(path.join(REPO, d)), `${d} exists: the plugin is the only copy`);
});
