import importlib.machinery, importlib.util, os, re, glob, unittest
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_l = importlib.machinery.SourceFileLoader('hfc', os.path.join(ROOT, 'bin', 'harold-format-check'))
hfc = importlib.util.module_from_spec(importlib.util.spec_from_loader('hfc', _l)); _l.exec_module(hfc)

class TitleCase(unittest.TestCase):
    def test_title_case(self):
        self.assertEqual(hfc.title_case('Who they are'), 'Who They Are')
        self.assertEqual(hfc.title_case('What it means for us'), 'What It Means for Us')
        self.assertEqual(hfc.title_case('People and links'), 'People and Links')
        self.assertEqual(hfc.title_case('Q&A for iOS'), 'Q&A for iOS')

    def test_every_format_title_is_title_case(self):
        files = glob.glob(os.path.join(ROOT, hfc.home('templates'), '*.md'))
        self.assertTrue(files, 'no formats found in the templates home')
        for f in files:
            text = open(f, encoding='utf-8').read().split('<!-- FORMAT')[0]
            for h in re.findall(r'^## (.+?)\s*$', text, re.M):
                if '{{' not in h: self.assertEqual(h, hfc.title_case(h), f'{os.path.basename(f)}: {h}')

class RolesAndSkills(unittest.TestCase):
    """Roles and playbooks are checked against formats/role.md and formats/playbook.md: structure only, warnings only."""
    def test_the_role_and_skill_formats_exist_with_their_sections(self):
        self.assertEqual(hfc.template_headings('playbook'), ['Steps', 'Rules That Apply Throughout', 'What Done Looks Like', 'Completion Checklist'])
        self.assertEqual(hfc.template_headings('role'), ['Who This Role Is', 'What It Owns', 'Steps', 'Rules That Apply Throughout', 'Completion Checklist'])

    def test_files_are_typed_by_home(self):
        self.assertEqual(hfc.procedure_kind(hfc.home('roles') + '/chief-of-staff.md')[0], 'role')
        self.assertEqual(hfc.procedure_kind(hfc.home('playbooks') + '/analyst/SKILL.md')[0], 'playbook')
        self.assertIsNone(hfc.procedure_kind(hfc.home('playbooks') + '/README.md'))

    def test_every_skill_has_standard_frontmatter_matching_its_folder(self):
        playbooks = glob.glob(os.path.join(ROOT, hfc.home('playbooks'), '**', 'SKILL.md'), recursive=True)
        self.assertTrue(playbooks, 'no playbooks found')
        for f in playbooks:
            rel = os.path.relpath(f, ROOT)
            fails, warns = hfc.check_procedure(rel, hfc.procedure_kind(rel))
            self.assertEqual(fails, [], rel)
            self.assertEqual([w for w in warns if w.startswith('frontmatter')], [], rel)

    def test_a_skill_without_frontmatter_or_sections_is_warned_never_failed(self):
        import tempfile, shutil
        d = os.path.join(ROOT, hfc.home('playbooks'), 'zz-format-test')
        os.makedirs(d, exist_ok=True)
        try:
            with open(os.path.join(d, 'SKILL.md'), 'w') as fh: fh.write('# Some playbook\n\n## random notes\n\n```\n## Not A Section\n```\n')
            fails, warns = hfc.check_procedure(os.path.relpath(os.path.join(d, 'SKILL.md'), ROOT), ('playbook', 250))
            self.assertEqual(fails, [])
            self.assertTrue(any(w.startswith('frontmatter missing') for w in warns), warns)
            self.assertTrue(any(w.startswith('sections missing: Steps') for w in warns), warns)
            self.assertTrue(any('random notes' in w for w in warns if w.startswith('extra sections')), warns)
            self.assertFalse(any('Not A Section' in w for w in warns), 'a heading inside a code block is not a section')
        finally:
            shutil.rmtree(d)

class NewProcedureFormat(unittest.TestCase):
    def test_a_playbook_in_the_new_format_has_no_warnings_and_old_lines_are_warned(self):
        import shutil
        d = os.path.join(ROOT, hfc.home('playbooks'), 'zz-format-new')
        os.makedirs(d, exist_ok=True)
        rel = os.path.relpath(os.path.join(d, 'SKILL.md'), ROOT)
        good = ('---\nname: zz-format-new\ndescription: "Does a thing. Use when asked."\n---\n# Playbook: Zz\n\n## Steps\n\n1. **A.** x\n\n'
                '## Rules That Apply Throughout\n\n- x\n\n## What Done Looks Like\n\nx\n\n## Completion Checklist\n\n- [ ] x\n')
        try:
            with open(os.path.join(d, 'SKILL.md'), 'w') as fh: fh.write(good)
            self.assertEqual(hfc.check_procedure(rel, ('playbook', 250)), ([], []))
            with open(os.path.join(d, 'SKILL.md'), 'w') as fh: fh.write(good.replace('# Playbook: Zz\n', '# Playbook: Zz\n\n**Purpose:** x\n**Trigger:** y\n'))
            warns = hfc.check_procedure(rel, ('playbook', 250))[1]
            self.assertTrue(any('Purpose' in w for w in warns) and any('Trigger' in w for w in warns), warns)
            with open(os.path.join(d, 'SKILL.md'), 'w') as fh: fh.write(good + '\n## Decisions Behind This Playbook\n\n- x\n')
            self.assertTrue(any('Decisions Behind This Playbook' in w for w in hfc.check_procedure(rel, ('playbook', 250))[1]))
        finally:
            shutil.rmtree(d)

class MeetingPrep(unittest.TestCase):
    def test_a_meeting_note_may_carry_a_prep_section_beyond_the_line_budget(self):
        d = os.path.join(ROOT, hfc.home('meetings'))
        f = os.path.join(d, '2099-01-01-zz-format-test.md')
        os.makedirs(d, exist_ok=True)
        body = '---\ntags: [meeting]\ndate: 2099-01-01\n---\n# Test\n\n## Summary\n\nx\n\n## Prep\n\n' + 'prep line\n' * 90 + '\n## Action Items\n\n- x\n\n## Key Points\n\n- x\n\n## Related\n\n- x\n'
        try:
            with open(f, 'w') as fh: fh.write(body)
            fails, warns = hfc.check(os.path.relpath(f, ROOT), 'HEAD')
            self.assertFalse(any('extra sections' in w for w in warns), warns)
            self.assertFalse(any('lines, budget' in w for w in warns), warns)
            self.assertEqual([x for x in fails if 'section' in x], [], fails)
        finally:
            os.remove(f)

class NoBlockerCards(unittest.TestCase):
    def test_blockers_are_tasks_so_no_folder_is_checked_against_a_blocker_format(self):
        self.assertNotIn('blockers', hfc.LAYOUT)
        self.assertNotIn('blocker', [t for t, _ in hfc.TYPES.values()])

SEVEN = """- **Where it stands:** going well.
- **Just finished:** the first draft.
- **Running:** nothing.
- **Waiting on the operator:** nothing.
- **Next step:** send it (asked 9 Dec).
- **Detail:** documents/plan.md
- **Paused work:** none.
"""
def project_page(status=SEVEN, details='### Scope\n\nThings.\n', stamp='_Updated 2026-12-10 09:00 UTC by the PM_', last_updated='2026-12-10', extra=''):
    return (f'---\ntags: [project]\nstatus: active\nlast_updated: {last_updated}\n---\n\n# Zz\n\nWhat it is.\n\n## Goal\n\nOne line.\n\n'
            f'## Current Status\n\n{stamp}\n\n{status}\n{extra}## Details\n\n{details}\n## People and Links\n\n- x\n\n## History\n\n- **10 Dec** — x\n')

class ProjectPageBudgets(unittest.TestCase):
    """Project pages are measured in characters, per section (formats/project.md)."""
    def test_the_budgets_come_from_the_housekeeping_settings_and_match_the_format(self):
        b = hfc.PAGE_BUDGETS
        self.assertEqual((b['status_chars'], b['status_warn_chars'], b['status_bullets'], b['details_chars'], b['page_chars'], b['lines']), (700, 900, 7, 6000, 12000, 120))
        fmt = open(os.path.join(ROOT, hfc.home('templates'), 'project.md'), encoding='utf-8').read()
        for n in ('700 characters', '900', '6,000 characters', '12,000 characters', '120 lines'): self.assertIn(n, fmt, n)
        self.assertEqual(hfc.status_labels(), ['Where it stands', 'Just finished', 'Running', 'Waiting on the operator', 'Next step', 'Detail', 'Paused work'])

    def test_a_page_in_budget_has_no_size_warnings(self):
        self.assertEqual(hfc.page_size_warnings(project_page()), [])

    def test_a_page_packed_into_long_lines_is_caught_by_characters_not_lines(self):
        long_line = 'word ' * 800 + '\n'   # 4,000 characters on one line
        page = project_page(details='### Scope\n\n' + long_line * 4)
        self.assertLess(page.count('\n'), 120, 'few lines: the old line budget passes it')
        w = hfc.page_size_warnings(page)
        self.assertTrue(any(x.startswith('Details is 16,0') for x in w), w)
        self.assertTrue(any(x.startswith('page is ') for x in w), w)

    def test_current_status_over_900_characters_or_not_seven_bullets_is_warned(self):
        big = SEVEN.replace('going well.', 'going well. ' + 'x' * 400).replace('the first draft.', 'the first draft. ' + 'y' * 300)
        self.assertTrue(any(x.startswith('Current Status is ') for x in hfc.page_size_warnings(project_page(big))))
        self.assertFalse(any(x.startswith('Current Status is ') for x in hfc.page_size_warnings(project_page(SEVEN.replace('going well.', 'going well. ' + 'x' * 150)))), 'about 700 is fine; the warning is over 900')
        six = SEVEN.replace('- **Paused work:** none.\n', '')
        self.assertIn('Current Status has 6 bullets, the format names exactly 7 (missing: Paused work)', hfc.page_size_warnings(project_page(six)))
        nine = SEVEN + '- Merged 9 Dec: the sign-up form.\n- Decided the vendor.\n'
        self.assertTrue(any(x.startswith('Current Status has 9 bullets') for x in hfc.page_size_warnings(project_page(nine))))

    def test_appending_to_current_status_is_caught_against_the_page_as_it_was(self):
        old = project_page()
        self.assertEqual(hfc.appended_status(old, old), [], 'unchanged: not judged')
        replaced = project_page(SEVEN.replace('the first draft.', 'the second draft.'), stamp='_Updated 2026-12-12 10:00 UTC by the PM_', last_updated='2026-12-12')
        self.assertEqual(hfc.appended_status(old, replaced), [], 'replaced whole with a fresh stamp')
        appended = project_page(SEVEN + '- **Merged 9 Dec** — the sign-up form.\n- Decided to drop the vendor.\n', stamp='_Updated 2026-12-12 10:00 UTC by the PM_', last_updated='2026-12-12')
        w = hfc.appended_status(old, appended)
        self.assertEqual(len(w), 1, w)
        self.assertIn('9 bullets, not 7', w[0]); self.assertIn('dated progress bullets', w[0]); self.assertIn('move dated progress to the day', w[0])
        second = project_page(SEVEN.replace('nothing.', 'the build.', 1), stamp='_Updated 2026-12-12 10:00 UTC by the PM_', last_updated='2026-12-12',
                              extra='### Earlier\n\n_Updated 2026-12-01 09:00 UTC by the PM_\n\n- old status\n\n')
        self.assertIn('a second status block', hfc.appended_status(old, second)[0])
        stale = project_page(SEVEN.replace('nothing.', 'the build.', 1), last_updated='2026-12-12')
        self.assertIn('"_Updated" stamp was left at 2026-12-10', hfc.appended_status(old, stale)[0])
        older = project_page(SEVEN.replace('nothing.', 'the build.', 1), stamp='_Updated 2026-12-11 09:00 UTC by the PM_', last_updated='2026-12-12')
        self.assertIn("older than the page's last change (2026-12-12)", hfc.appended_status(old, older)[0])

    def test_a_dated_waiting_item_under_its_own_label_is_not_appending(self):
        old = project_page()
        new = project_page(SEVEN.replace('- **Waiting on the operator:** nothing.', '- **Waiting on the operator:** the vendor choice (asked 9 Dec).'), stamp='_Updated 2026-12-12 10:00 UTC by the PM_', last_updated='2026-12-12')
        self.assertEqual(hfc.appended_status(old, new), [])

    def test_sizes_mode_reports_every_measure(self):
        import io, contextlib, json as j
        d = os.path.join(ROOT, hfc.home('project_cards'), 'zz-sizes-test')
        os.makedirs(d, exist_ok=True)
        f = os.path.join(d, 'Zz.md')
        try:
            with open(f, 'w') as fh: fh.write(project_page(SEVEN + '- extra\n'))
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf): self.assertEqual(hfc.sizes(['--json', f]), 0)
            row = j.loads(buf.getvalue())['pages'][0]
            self.assertEqual(row['status_bullets'], 8)
            for k in ('chars', 'lines', 'status_chars', 'details_chars'): self.assertIsInstance(row[k], int, k)
            self.assertTrue(any(w.startswith('Current Status has 8 bullets') for w in row['warnings']), row['warnings'])
        finally:
            import shutil; shutil.rmtree(d)

if __name__ == '__main__': unittest.main()
