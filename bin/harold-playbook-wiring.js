#!/usr/bin/env node
/*
 * harold-playbook-wiring — puts Harold's playbooks (playbooks/<name>/SKILL.md, written in the standard skill format)
 * where each harness looks for project skills (office/harness-wiring.md has the harness, location and documentation
 * for every row below).
 *
 *   bin/harold-playbook-wiring.js check   list what is out of step (exit 1 if anything); close runs this
 *   bin/harold-playbook-wiring.js sync    create, update and remove links and stubs so check passes
 *
 * link  a harness whose documentation says symlinked skill folders are followed: each folder is a symlink to the playbook.
 * stub  every other harness: a folder with a SKILL.md carrying the playbook's own name and description and a body that
 *       says "follow playbooks/<name>/SKILL.md". check flags a stub whose name or description no longer matches, a
 *       playbook with no stub or link, and a stub or link whose playbook is gone.
 * Where links cannot be made (Windows without Developer Mode or administrator rights, or a checkout with
 * core.symlinks off), sync writes stubs in the link folders too, says so, and check accepts them there.
 */
'use strict';
const fs = require('fs');
const path = require('path');

// dir: where the harness looks for project skills. mode: link | stub.
const TARGETS = [
  { dir: '.claude/skills', mode: 'link', who: 'Claude Code' },
  { dir: '.agents/skills', mode: 'link', who: 'Codex, Qwen Code, Antigravity, Amp, Hermes Agent, Grok Build desktop app' },
  { dir: '.grok/skills', mode: 'stub', who: 'Grok Build terminal app' },
  { dir: '.cursor/skills', mode: 'stub', who: 'Grok Build desktop app' },
  { dir: '.agent/skills', mode: 'stub', who: 'Antigravity (legacy location its documentation still lists)' },
  { dir: '.kimi/skills', mode: 'stub', who: 'Kimi Code' },
  { dir: '.hermes/skills', mode: 'stub', who: 'Hermes Agent' },
];

function frontmatter(text) {
  const m = String(text).match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  if (!m) return out;
  const lines = m[1].split('\n');
  for (let i = 0; i < lines.length; i++) {
    const k = lines[i].match(/^(name|description):\s*(.*)$/);
    if (!k) continue;
    let v = k[2].trim();
    if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch (_) { v = v.slice(1, -1); } }
    else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
    out[k[1]] = v;
  }
  return out;
}

function playbooks(root, home) {
  const dir = path.join(root, home);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'SKILL.md')))
    .map(e => ({ folder: e.name, ...frontmatter(fs.readFileSync(path.join(dir, e.name, 'SKILL.md'), 'utf8')) }));
}

const stubText = (home, p) => `---\nname: ${p.name || p.folder}\ndescription: ${JSON.stringify(p.description || '')}\n---\nFollow \`${home}/${p.folder}/SKILL.md\` in this repository exactly. That file is the playbook; this stub only lets the harness find it.\n`;

function listDir(root, dir) {
  const d = path.join(root, dir);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(n => !n.startsWith('.')) : [];
}

function check(root, home) {
  const pbs = playbooks(root, home), problems = [];
  for (const p of pbs) if (p.name !== p.folder || !p.description) problems.push(`${home}/${p.folder}/SKILL.md: name must equal its folder and a description is required`);
  for (const t of TARGETS) {
    const have = new Set(listDir(root, t.dir));
    for (const p of pbs) {
      const at = path.join(root, t.dir, p.folder);
      if (!have.has(p.folder)) { problems.push(`${t.dir}/${p.folder}: missing (${t.who})`); continue; }
      let isLink = false;
      try { isLink = fs.lstatSync(at).isSymbolicLink(); } catch (_) {}
      if (t.mode === 'link' && isLink) {
        let ok = false;
        try { ok = fs.realpathSync(at) === fs.realpathSync(path.join(root, home, p.folder)); } catch (_) {}
        if (!ok) problems.push(`${t.dir}/${p.folder}: not a link to ${home}/${p.folder}`);
      } else {
        // A stub; in a link folder, the stand-in sync writes where links cannot be made.
        let got = {};
        try { got = frontmatter(fs.readFileSync(path.join(at, 'SKILL.md'), 'utf8')); } catch (_) {}
        if (t.mode === 'link' && !got.name) problems.push(`${t.dir}/${p.folder}: neither a link to ${home}/${p.folder} nor a stub`);
        else if (got.name !== (p.name || p.folder) || got.description !== p.description) problems.push(`${t.dir}/${p.folder}/SKILL.md: name or description no longer matches the playbook`);
      }
    }
    for (const n of have) if (!pbs.some(p => p.folder === n)) problems.push(`${t.dir}/${n}: no playbook of that name`);
  }
  return problems;
}

// Returns the link folders that got stubs because links could not be made here ([] when every link was made).
function sync(root, home) {
  const pbs = playbooks(root, home), stubbed = new Set();
  for (const t of TARGETS) {
    const base = path.join(root, t.dir);
    fs.mkdirSync(base, { recursive: true });
    for (const n of listDir(root, t.dir)) if (!pbs.some(p => p.folder === n)) fs.rmSync(path.join(base, n), { recursive: true, force: true });
    for (const p of pbs) {
      const at = path.join(base, p.folder);
      fs.rmSync(at, { recursive: true, force: true });
      if (t.mode === 'link') {
        try { fs.symlinkSync(path.relative(base, path.join(root, home, p.folder)), at, 'dir'); continue; }
        catch (e) { if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP', 'EINVAL'].includes(e.code)) throw e; stubbed.add(t.dir); }
      }
      fs.mkdirSync(at, { recursive: true });
      fs.writeFileSync(path.join(at, 'SKILL.md'), stubText(home, p));
    }
  }
  return [...stubbed];
}

module.exports = { TARGETS, check, sync };

if (require.main === module) {
  const root = process.env.HAROLD_ROOT || path.resolve(__dirname, '..');
  const layout = require('./harold-layout.js');
  const home = layout.load(root).playbooks;
  const cmd = process.argv[2] || 'check';
  if (cmd !== 'check' && cmd !== 'sync') {
    const help = cmd === '--help' || cmd === '-h' || cmd === 'help';
    (help ? console.log : console.error)('usage: bin/harold-playbook-wiring.js [check | sync]\n  check  list any playbook a harness cannot reach (the default; exit 1 if any)\n  sync   write or refresh every harness\'s stub or link for every playbook, then check');
    process.exit(help ? 0 : 2);
  }
  if (cmd === 'sync') {
    const stubbed = sync(root, home);
    console.log('playbook wiring synced');
    if (stubbed.length) console.log(`links cannot be made on this machine, so ${stubbed.join(' and ')} hold stubs that point at the playbooks instead; they work the same`);
  }
  const probs = check(root, home);
  if (probs.length) { console.log(probs.join('\n')); process.exit(1); }
  if (cmd === 'check') console.log('playbook wiring: every playbook is reachable from every harness');
}
