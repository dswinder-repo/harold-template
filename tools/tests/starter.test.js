// Checks of the starter's own rules: the files the connector reads are present and well formed, every path the rules
// name exists, nothing names the retired programs, and the starter carries no one's content. Run: node --test tools/tests/*.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..", "..");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const exists = p => fs.existsSync(path.join(ROOT, p));
const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => {
  const p = path.posix.join(dir, e.name);
  return e.isDirectory() ? walk(p) : [p];
});

// The rules every session reads, and the office pages and job prompts that go with them.
const RULES = ["AGENTS.md", ...walk("roles"), ...walk("playbooks"), ...walk("formats"), ...walk("tools/jobs"),
  ...walk("office").filter(p => !p.endsWith(".gitkeep"))];

const frontmatter = text => {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1");
  }
  return out;
};

test("the files the connector reads are present", () => {
  for (const p of ["AGENTS.md", "office/settings", "office/projects.md", "tools/jobs/housekeeping.json", "formats/project.md"]) {
    assert.ok(exists(p), `${p} is missing`);
  }
  assert.ok(walk("roles").some(p => p.endsWith(".md")), "no roles");
  assert.ok(walk("playbooks").some(p => p.endsWith("/SKILL.md")), "no playbooks");
});

test("every playbook has a name matching its folder and a description with a 'Use' sentence", () => {
  for (const p of walk("playbooks").filter(p => p.endsWith("/SKILL.md"))) {
    const fm = frontmatter(read(p));
    assert.ok(fm, `${p}: no frontmatter`);
    assert.strictEqual(fm.name, p.split("/")[1], `${p}: name does not match its folder`);
    assert.match(fm.description || "", /(^|\. )Use /, `${p}: the description has no sentence starting "Use"`);
  }
});

test("every role has the role format's sections", () => {
  for (const p of walk("roles").filter(p => p.endsWith(".md"))) {
    const t = read(p);
    for (const h of ["## Who This Role Is", "## What It Owns", "## Steps", "## Rules That Apply Throughout", "## Completion Checklist"]) {
      assert.ok(t.includes(`\n${h}\n`), `${p}: missing "${h}"`);
    }
  }
});

test("the housekeeping settings are valid JSON with the project-page budgets", () => {
  const j = JSON.parse(read("tools/jobs/housekeeping.json"));
  assert.ok(j.size_budgets && j.size_budgets.project_page, "size_budgets.project_page is missing");
  assert.ok(j.close_checks && typeof j.close_checks === "object", "close_checks is missing");
});

test("every role, playbook, format, job and office page the rules name exists", () => {
  // Pages Harold writes while it runs (About Me, the day's brief, housekeeping notes) are created then, not shipped.
  const RUNTIME = /^office\/(about-me\.md|briefs\/(<[^>]+>|YYYY-MM-DD|housekeeping-notes)[^`]*)$/;
  const missing = [];
  for (const p of RULES.filter(p => /\.(md|json)$/.test(p) || p === "office/settings")) {
    for (const m of read(p).matchAll(/`((?:roles|playbooks|formats|tools\/jobs|office)\/[^`\s]+)`/g)) {
      const ref = m[1].replace(/[),.;:]+$/, "");
      if (/[<>*{]/.test(ref) && !RUNTIME.test(ref)) continue;  // a pattern, not a path
      if (RUNTIME.test(ref) || ref.endsWith("/")) continue;
      if (!exists(ref)) missing.push(`${p} names ${ref}`);
    }
  }
  assert.deepStrictEqual(missing, []);
});

test("nothing names the retired start-up and close-out programs, hooks or harness wiring", () => {
  const RETIRED = /bin\/harold|harold boot|harold close|close-out|\.claude\/|\.codex\/|\.cursor\/|\.agents\/|\.grok\/|\.qwen\/|\.amp\/|\.kimi\/|\.hermes\/|tools\/harnesses|update-manifest|upstream\.json|workflows-optional|\[question\]|playbooks\/desk\//;
  const files = [...RULES, "README.md", "CONTRIBUTING.md", ".gitignore", ...walk(".github")];
  const hits = [];
  for (const p of files) {
    read(p).split("\n").forEach((line, i) => {
      // The connector reference says, once, that there are no start-up or close-out programs or hooks.
      if (RETIRED.test(line) && !/there are no start-up or close-out programs or hooks/.test(line)) hits.push(`${p}:${i + 1}`);
    });
  }
  assert.deepStrictEqual(hits, []);
});

test("the starter carries no one's content", () => {
  for (const dir of ["people", "companies", "tasks", "meetings", "research", "daily", "archive"]) {
    const files = walk(dir).filter(p => !p.endsWith(".gitkeep"));
    assert.deepStrictEqual(files, [], `${dir}/ should hold only .gitkeep`);
  }
  assert.ok(!exists("office/about-me.md"), "office/about-me.md is written by setup, not shipped");
  const projects = walk("projects").filter(p => !p.endsWith(".gitkeep"));
  assert.deepStrictEqual(projects, ["projects/Example Project/Example Project.md"]);
});

// The starter ships mechanism only, so the original owner's first name appears nowhere but the LICENSE's copyright line
// (the pattern is built from parts so this file does not match itself).
test("the original owner's name appears only in the LICENSE", () => {
  const NAME = new RegExp(["dus", "tyn"].join(""), "i");
  const skip = p => p.startsWith(".git/") || p.includes("node_modules/") || p === "LICENSE";
  const files = fs.readdirSync(ROOT, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => path.posix.join(path.relative(ROOT, e.parentPath ?? e.path).split(path.sep).join("/"), e.name)).filter(p => !skip(p));
  const hits = [];
  for (const p of files) {
    let text; try { text = read(p); } catch { continue; }
    if (NAME.test(p)) hits.push(p);
    text.split("\n").forEach((line, i) => { if (NAME.test(line)) hits.push(`${p}:${i + 1}`); });
  }
  assert.deepStrictEqual(hits, []);
});

test("text files use LF line endings", () => {
  const crlf = [...RULES, "README.md", "vercel.json", "connector/ignore-build.sh"].filter(p => read(p).includes("\r\n"));
  assert.deepStrictEqual(crlf, []);
});

test("the Deploy-button build is wired to the connector and skips records-only changes", () => {
  const v = JSON.parse(read("vercel.json"));
  assert.match(v.installCommand, /connector/);
  assert.match(v.buildCommand, /connector/);
  assert.match(v.ignoreCommand, /connector\/ignore-build\.sh/);
  assert.ok(exists("connector/ignore-build.sh") && exists("connector/package.json") && exists("connector/src/app.ts"));
});

// The setup page's preview deployment is named only by one temporary commit on the setup-flow branch (two exact lines in
// connector/src/setup.ts, for the end-to-end test of setup). Anywhere else, or on main, the release is not ready.
test("the setup preview is named only by the temporary end-to-end test lines, and never on main", () => {
  const PREVIEW = "harold-setup-preview";
  const TEMP = [
    'export const DEFAULT_RETURN = "https://harold-setup-preview.vercel.app/setup/";',
    'const ok = (u.protocol === "https:" && (host === "harold.works" || host === "www.harold.works" || host === "harold-setup-preview.vercel.app" || extra.includes(host)))',
  ];
  const skip = p => p.startsWith(".git/") || p.includes("node_modules/") || p === "tools/tests/starter.test.js" || p === "connector/test/unit/release.test.ts";
  const files = fs.readdirSync(ROOT, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => path.posix.join(path.relative(ROOT, e.parentPath ?? e.path).split(path.sep).join("/"), e.name)).filter(p => !skip(p));
  const hits = [];
  for (const p of files) {
    let text; try { text = read(p); } catch { continue; }
    text.split("\n").forEach((line, i) => { if (line.includes(PREVIEW)) hits.push({ at: `${p}:${i + 1}`, temp: p === "connector/src/setup.ts" && TEMP.includes(line.trim()) }); });
  }
  assert.deepStrictEqual(hits.filter(h => !h.temp).map(h => h.at), [], "the setup preview is named outside the temporary lines");
  let branch = process.env.GITHUB_REF_NAME || process.env.VERCEL_GIT_COMMIT_REF || "";
  if (!branch) { try { branch = require("node:child_process").execSync("git rev-parse --abbrev-ref HEAD", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { branch = ""; } }
  if (branch === "main") assert.deepStrictEqual(hits.map(h => h.at), [], "revert the temporary end-to-end test commit before main");
});
