/*
 * The repository the tests run against.
 *
 * In the starter, that is a throwaway copy of this repository with a little fictional example content laid over it
 * (tools/tests/example-content/: Jane Doe, Acme Corp, a fact table and an event table), because the starter's own
 * record folders are empty. Tests copy that into their own workspaces.
 *
 * In a workspace made from the starter (tools/upstream.json records the starter commit `bin/harold update` last
 * applied), the tests were written for the starter's example content, not for the operator's own notes, settings and
 * history. There the fixture is that starter commit's content with this workspace's own copy of every machinery file
 * the starter ships laid over it (code, hooks, workflows, tests; the paths tools/update-manifest.txt lists, except
 * the playbooks, formats and prompts, which are content-shaped).
 *
 *   HAROLD_TEST_STARTER=<commit>  use that starter commit instead of the recorded one
 *   HAROLD_TEST_STARTER=self      test this repository as it is, with no example content added
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// The workspace root: the nearest folder above this file holding bin/harold-layout.json (the tests sit in tools/tests/,
// where the starter keeps them, or wherever the layout key "tests" puts them). Paths below are in the starter's layout; relocate() finds
// each one in this workspace's.
const REPO = (() => { let d = __dirname; while (!fs.existsSync(path.join(d, 'bin', 'harold-layout.json')) && path.dirname(d) !== d) d = path.dirname(d); return d; })();
const layoutMod = require(path.join(REPO, 'bin', 'harold-layout.js'));
const LAYOUT = layoutMod.load(REPO);
const here = p => layoutMod.relocate(p, LAYOUT);
const CONTENT_SHAPED = ['roles/', 'playbooks/', 'formats/', 'tools/jobs/brief-prompt.md', 'tools/jobs/housekeeping-prompt.md', 'office/briefs/'];

function recordedCommit() {
  try { return JSON.parse(fs.readFileSync(path.join(REPO, LAYOUT.upstream), 'utf8')).commit || null; } catch (_) { return null; }
}
function git(cwd, args, opts = {}) { return spawnSync('git', args, { cwd, maxBuffer: 1 << 30, ...opts }); }
function matches(p, pat) {
  if (pat.endsWith('/')) return p.startsWith(pat);
  if (/[*?]/.test(pat)) return new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\0/g, '.*') + '$').test(p);
  return p === pat;
}

// This repository, copied, with the fictional example content laid over it, committed.
function exampleCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-test-fixture-'));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {} });
  const skip = new Set(['.git', 'node_modules', 'search.db', '.sessions', '.last-boot']);
  fs.cpSync(REPO, dir, { recursive: true, verbatimSymlinks: true, filter: s => !skip.has(path.basename(s)) });
  fs.rmSync(path.join(dir, 'projects', 'Example Project'), { recursive: true, force: true });   // the test example replaces the starter's
  const ex = path.join(__dirname, 'example-content');
  if (fs.existsSync(ex)) fs.cpSync(ex, dir, { recursive: true });
  fs.rmSync(path.join(dir, 'tools', 'tests', 'example-content'), { recursive: true, force: true });
  const g = (...a) => git(dir, a);
  g('init', '-q'); g('add', '-A'); g('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
  return dir;
}

function build() {
  const want = process.env.HAROLD_TEST_STARTER;
  if (want === 'self') return REPO;
  const commit = want || recordedCommit();
  if (!commit) return exampleCopy();
  if (git(REPO, ['cat-file', '-e', `${commit}^{commit}`]).status !== 0) {
    // Not a failure: a fresh clone has no starter objects. Every test file that needs the example content ends at
    // `if (!SRC) return;`; this one skipped test says why, and the files that do not need it run as usual.
    const why = `needs the starter's example content (starter commit ${commit}, named in ${LAYOUT.upstream}), which is not in this clone. Fetch it once with: git fetch --depth 1 ${(JSON.parse(fs.readFileSync(path.join(REPO, LAYOUT.upstream), 'utf8')).url || '<the starter URL in tools/upstream.json>')} ${commit}`;
    require('node:test')(`starter commit ${commit.slice(0, 8)} not in this clone: ${path.basename(require.main ? require.main.filename : process.argv[1] || 'tests')} skipped`, { skip: why }, () => {});
    return null;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harold-test-fixture-'));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {} });
  const tar = git(REPO, ['archive', '--format=tar', commit]);
  if (tar.status !== 0) throw new Error(`git archive ${commit} failed: ${String(tar.stderr)}`);
  const x = spawnSync('tar', ['-x', '-C', dir], { input: tar.stdout, maxBuffer: 1 << 30 });
  if (x.status !== 0) throw new Error(`tar failed: ${String(x.stderr)}`);
  // This workspace's machinery over the starter's: every file the manifest owns that both have.
  const man = fs.readFileSync(path.join(dir, 'tools/update-manifest.txt'), 'utf8').split('\n').map(l => l.replace(/#.*$/, '').trim())
    .filter(l => l && !l.startsWith('!') && !/^seed\s/.test(l));
  const listed = String(git(REPO, ['ls-tree', '-r', '--name-only', '-z', commit]).stdout).split('\0').filter(Boolean);
  for (const p of listed) {
    if (!man.some(m => matches(p, m)) || CONTENT_SHAPED.some(c => matches(p, c))) continue;
    const src = path.join(REPO, here(p));
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) continue;
    fs.copyFileSync(src, path.join(dir, p));
    fs.chmodSync(path.join(dir, p), fs.statSync(src).mode & 0o777);
  }
  // The layout table and its readers (newer than that commit; bin/harold refuses without them).
  for (const f of ['harold-layout.json', 'harold-layout.js', 'harold_layout.py']) {
    const src = path.join(REPO, 'bin', f);
    if (!fs.existsSync(src)) continue;
    fs.copyFileSync(src, path.join(dir, 'bin', f));
    fs.chmodSync(path.join(dir, 'bin', f), fs.statSync(src).mode & 0o777);
  }
  // Homes the layout table requires that the pinned starter commit predates (content, not machinery): an empty list.
  const fixes = path.join(dir, 'office/fixes.md');
  if (!fs.existsSync(fixes)) { fs.mkdirSync(path.dirname(fixes), { recursive: true }); fs.writeFileSync(fixes, '# Fix list\n\n## Open\n\n'); }
  // Tests added since that commit, and this file itself.
  for (const f of fs.readdirSync(__dirname)) {
    const src = path.join(__dirname, f);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(dir, 'tools/tests', f));
  }
  const g = (...a) => git(dir, a);
  g('init', '-q'); g('add', '-A'); g('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
  return dir;
}

module.exports = { SRC: build(), REPO };   // SRC is null when the starter commit is not in this clone
