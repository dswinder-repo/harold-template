# Playbook: Ship to GitHub

**Purpose:** Commit, push and (for live projects) open a pull request at the end of every coding session without leaking secrets, test every change on a preview before it reaches production, and verify every deploy before calling it live.
**Trigger:** End of any coding session; "push this", "ship it", "commit and push", "deploy this", "ship to prod", "is it live"; a new product that needs a repository.

---

## Standing rules (moved from `AGENTS.md`, "Git & GitHub Workflow")

**Identity:** Commit with the operator's own name and email, set once in git's global config (`git config --global user.name` and `user.email`). Never invent one.

**Rules (always apply):**
- Every project must be a git repo with a GitHub remote. This workspace is a **private** repo.
- No AI attribution trailers in commits (no Co-Authored-By, model or session lines); see AGENTS.md.
- Never `git add .` blindly. Check for secrets first. Stage specific files. (`bin/harold close` stages this workspace with its own secret scan.)
- One logical change per commit. Prefix: `feat:`, `fix:`, `docs:`, `refactor:`, `style:`, `chore:`, `test:`
- **Live projects** (anything that serves a website or API to real users) MUST use branches + PRs. Direct-to-main only for experiments/prototypes.
- When the operator approves a pull request, or asks for a fix, merge it yourself once checks pass (`gh pr merge`); never hand a merge or an open pull request back to them. After every merge to a project that deploys, confirm the deploy check passed and `curl` the live site; a passing GitHub workflow does not mean the host deployed. Keep a safety guard in its own commit so a revert cannot remove it.
- A product gets its own repository (step 4), never a folder or branch inside another project's repo; it holds everything belonging to the product (code, design files, logos, assets, product docs), while the project's management stays in Harold. A repository is proposed to the operator only when the work becomes a product shipped or published on its own; scripts and one-off files for a project stay in Harold.

**Procedures:** See the `push` and `done` skills (where your harness offers them) and the steps below for step-by-step workflows.

---

## 0. Pre-flight: Check what you're about to commit

```bash
git status
git diff --stat
```

**Before staging anything:**
- Scan for secrets: `.env`, credentials, API keys, tokens. If found, add to `.gitignore` first.
- Check for generated files: `dist/`, `build/`, `.next/`, `node_modules/`. These should be in `.gitignore`, not committed.
- Never use `git add .` blindly. Prefer `git add <specific files>` or review with `git add -p`.

---

## 1. Commit with a meaningful message

**One logical change per commit.** Don't bundle unrelated changes.

```bash
git add src/components/NewFeature.tsx src/utils/helper.ts
git commit -m "$(cat <<'EOF'
feat: add bulk import with duplicate detection
EOF
)"
```

**Commit message rules:**
- Use conventional prefixes: `feat:`, `fix:`, `docs:`, `refactor:`, `style:`, `chore:`, `test:`
- First line: what was done (imperative mood, under 72 chars)
- If needed, blank line + body explaining WHY
- Never add a Co-Authored-By, model or session trailer

**Bad examples (don't do this):**
- `update files` -- says nothing
- `feat: visual polish batch 3 + bug reporter + button UX` -- three unrelated things
- `fix stuff` -- useless

**Good examples:**
- `feat: add bulk import for records`
- `fix: donut chart crash when data array is empty`
- `refactor: extract filing into a reusable cascade`

---

## 2. Use branches for live projects

**For any project that serves a live website or API** (anything that serves a website or API to real users):

```bash
# Create a feature branch
git checkout -b feat/descriptive-name

# Do your work, commit as you go
git add <files>
git commit -m "feat: description"

# Push the branch
git push -u origin feat/descriptive-name

# Open a PR
gh pr create --title "feat: description" --body "## Summary
- What changed and why

## Test plan
- [ ] Verified locally
- [ ] Checked on mobile"
```

**When to merge:**
- User reviews and approves (can do from phone)
- The preview deploy looks good
- Then: `gh pr merge --merge` or merge via GitHub UI

**When branches are NOT needed:**
- Personal experiments, prototypes, one-off scripts
- Initial project setup (first few commits can go to main)

---

## 3. Push to GitHub

```bash
git push
```

If the branch has no upstream yet:
```bash
git push -u origin main
```

**NEVER end a session with unpushed commits.** This workspace is pushed by `bin/harold close` every turn; every other repo is pushed by the session before it ends, so the operator never has to ask "did you push?". Run `git log --oneline @{u}..HEAD 2>/dev/null` to check.

---

## 4. If It's a New Product (No Repository Yet)

```bash
cd <project-dir>
git init && git branch -m main

# Create .gitignore FIRST
cat > .gitignore << 'GITIGNORE'
.DS_Store
.env
.env.local
.venv/
node_modules/
dist/
build/
__pycache__/
*.pyc
*.pyo
.next/
.vercel/
GITIGNORE

git add .
git commit -m "$(cat <<'EOF'
feat: initial build — <description>
EOF
)"

gh repo create <owner>/<project-name> \
  --private \
  --description "<one line>" \
  --source=. \
  --remote=origin \
  --push
```

---

## 5. Preview, Then Verify the Deploy

Test every change on a preview before it reaches production.

**Hosts with pull-request previews** (most hosting platforms connected to GitHub): every pull request gets a preview URL, usually posted as a comment on the pull request. Test it on desktop and phone before merging; merging to `main` deploys to production.

**Hosts without previews** (such as GitHub Pages): Pages deploys from `main`. Preview locally (`npx serve .` or `python3 -m http.server 8000`), or push a branch, open a pull request and review the diff before merging. The safety net is the branch workflow plus release tags.

**Test before reporting.** A deployment is never reported as working until it has been tested with `curl` or a browser (`AGENTS.md` → Getting It Right). After every deploy, preview or live, fetch the URL and check both the status and the content that changed, then say what was checked:

```bash
curl -s -o /dev/null -w "%{http_code}" https://your-url.com
```

A deploy that cannot be tested yet is reported as deployed and untested, with what remains to check.

**Rollback.** Hosted platforms: revert the merge commit, or redeploy a previous commit from the dashboard. GitHub Pages: `git revert HEAD && git push`. Any platform: check out the last tagged release, verify it, and open a `fix/rollback` pull request from it.

---

## 6. Tag releases at milestones

When a project reaches a meaningful state:

```bash
git tag -a v1.0.0 -m "v1.0.0: first public release"
git push origin v1.0.0
```

Or create a GitHub release with notes:
```bash
gh release create v1.0.0 --title "v1.0.0" --notes "## What's included
- Feature one
- Feature two"
```

This creates a snapshot you can roll back to if a future deploy breaks things.

---

## Common Gotchas

| Problem | Fix |
|---------|-----|
| Commits not showing on graph | Email in commit must match a verified email on GitHub account |
| "remote: Repository not found" | `gh auth status` then `gh auth login` |
| Accidentally committed `.env` | `git rm --cached .env && echo ".env" >> .gitignore` |
| Working on wrong branch | `git checkout -b main` or `git branch -m main` |
| PR merge conflicts | `git checkout main && git pull && git checkout feat/x && git merge main` |
| Need to undo last commit | `git reset --soft HEAD~1` (keeps changes staged) |
| Deployed broken code | `git revert HEAD && git push` (creates a new commit that undoes it) |

