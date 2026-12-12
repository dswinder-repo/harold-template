import importlib.machinery, importlib.util, os, re, glob, unittest, json, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_l = importlib.machinery.SourceFileLoader('hfc', os.path.join(ROOT, 'bin', 'harold-format-check'))
hfc = importlib.util.module_from_spec(importlib.util.spec_from_loader('hfc', _l)); _l.exec_module(hfc)

SMALL_WORDS = {'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'vs', 'via', 'per', 'with'}
def title_case(h):
    """Title Case as Harold writes it: words keep their capitals; small words stay lower after the first."""
    out = []
    for i, w in enumerate(h.split(' ')):
        if not re.search(r'[A-Za-z]', w) or any(c.isupper() for c in w) or re.search(r'[\d`\[\]_/@\\.:]|https?', w) or (i and w.lower() in SMALL_WORDS): out.append(w)
        else: out.append('-'.join(p[:1].upper() + p[1:] for p in w.split('-')))
    return ' '.join(out)

class FrontmatterComments(unittest.TestCase):
    def test_a_comment_is_never_a_value(self):
        fm = hfc.frontmatter("---\nname: x   # the folder's name\ndescription: # what it does\ntitle: PR #40 merged\n---\n")
        self.assertEqual((fm['name'], fm['description'], fm['title']), ('x', '', 'PR #40 merged'))

class FrontmatterYaml(unittest.TestCase):
    """Frontmatter must be valid YAML (checked with the standard library only)."""
    def test_valid_values_pass(self):
        ok = ['title: "CEO: Africa & Middle East"', 'label: "@founder"', 'location: "#1 Main St"', "name: 'it''s'", 'tags: [task]',
              'people: [[Jane Doe]]', 'company: "[[Acme, Inc.]]"', 'due: 2026-12-12', 'url: https://x.com/a', 'time: 10:30', 'note: PR #40 merged',
              'blocked_by:    # optional', 'aliases:\n  - Jo\n  - "J: D"', 'labels: ["@founder", "board, advisory"]', 'empty:']
        for v in ok: self.assertEqual(hfc.frontmatter_problems(v), [], v)
    def test_invalid_values_fail(self):
        bad = {'title: CEO: Africa': 'unquoted ": "', 'label: @founder': '"@"', 'people: [[A]], [[B]]': 'after a closing bracket',
               'x: "unclosed': 'never closed', 'x: [a, b': 'never closed', 'x: "a \\d"': 'not a YAML escape', 'x: `y`': '"`"',
               'x: - item': '"- "', 'just text': 'not a "key: value"', 'x: | text': 'block indicator', 'date: {{date}}': '"{{"', '\tx: 1': 'a tab indents it'}
        for v, why in bad.items():
            p = hfc.frontmatter_problems(v)
            self.assertTrue(p and why in p[0], f'{v!r}: {p}')
    def test_check_fails_a_task_card_or_daily_note_with_invalid_yaml(self):
        self.assertIn('frontmatter is not valid YAML', hfc.yaml_failure('---\ntitle: Plan: Q1\n---\n# Plan\n'))
        self.assertIsNone(hfc.yaml_failure('---\ntitle: "Plan: Q1"\n---\n# Plan\n'))

class TitleCase(unittest.TestCase):
    """The check has no Title Case finding of its own: a record's titles must match its format's
    exactly, so the formats' own titles carry the rule. They are checked here."""
    def test_every_format_title_is_title_case(self):
        self.assertEqual(title_case('What it means for us'), 'What It Means for Us')
        files = glob.glob(os.path.join(ROOT, hfc.home('templates'), '*.md'))
        self.assertTrue(files, 'no formats found in the templates home')
        for f in files:
            text = open(f, encoding='utf-8').read().split('<!-- FORMAT')[0]
            for h in re.findall(r'^## (.+?)\s*$', text, re.M):
                if '{{' not in h: self.assertEqual(h, title_case(h), f'{os.path.basename(f)}: {h}')

    def test_no_title_case_or_lost_number_findings(self):
        self.assertFalse(hasattr(hfc, 'title_case') or hasattr(hfc, 'numbers') or hasattr(hfc, 'dates'))
        old = project_page(details='### Money\n\nThe printer quoted $4,200 on 3 Dec 2026.\n')
        new = old.replace('$4,200 on 3 Dec 2026', '$5,100 on 9 Dec 2026')
        self.assertFalse([m for m in hfc.archive_first('projects/Zz/Zz.md', old, new)], 'an edited fact is not a cut')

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

    def test_two_replacements_on_one_day_compare_the_whole_stamp(self):
        morning = project_page(SEVEN.replace('the first draft.', 'the second draft.'), stamp='_Updated 2026-12-12 07:55 UTC by the PM_', last_updated='2026-12-12')
        later = project_page(SEVEN.replace('the first draft.', 'the third draft.'), stamp='_Updated 2026-12-12 10:20 UTC by the PM_', last_updated='2026-12-12')
        self.assertEqual(hfc.appended_status(morning, later), [], 'replaced whole twice in one day, each with its own time: not flagged')
        same = project_page(SEVEN.replace('the first draft.', 'the third draft.'), stamp='_Updated 2026-12-12 07:55 UTC by the PM_', last_updated='2026-12-12')
        w = hfc.appended_status(morning, same)
        self.assertEqual(len(w), 1, w)
        self.assertIn('"_Updated" stamp was left at 2026-12-12 07:55', w[0])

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

class Severity(unittest.TestCase):
    """Each finding close-out acts on is warn or block from one setting, close_checks."""
    MSGS = {'page_appended': 'Current Status appended to, not replaced (x)',
            'page_status_hard': 'Current Status is 1,500 characters, over the hard limit of 1,400 (budget about 700)',
            'page_status_size': 'Current Status is 1,000 characters, over its limit of 900 (budget about 700)',
            'page_status_bullets': 'Current Status has 6 bullets, the format names exactly 7',
            'page_details_hard': 'Details is 9,500 characters, over the hard limit of 9,000 (budget 6,000)',
            'page_details_size': 'Details is 7,000 characters, budget 6,000',
            'page_hard': 'page is 19,000 characters, over the hard limit of 18,000 (budget 12,000)',
            'page_size': 'page is 13,000 characters, budget 12,000',
            'page_archive_first': 'lines removed with no archive copy (1): "x"',
            'format_sections': 'sections missing: Goal', 'format_frontmatter': 'no frontmatter', 'format_block': 'FORMAT block copied into the record'}

    def test_every_finding_has_its_key(self):
        for k, m in self.MSGS.items(): self.assertEqual(hfc.finding_key(m), k, m)
        self.assertEqual(hfc.finding_key('frontmatter missing: name, description'), 'format_frontmatter')
        self.assertEqual(hfc.finding_key('sections out of order: A / B'), 'format_sections')

    def test_the_shipped_setting_blocks_the_size_and_structure_findings_and_warns_the_rest(self):
        blocks = {k for k, m in self.MSGS.items() if hfc.severity(m) == 'block'}
        self.assertEqual(blocks, {'page_appended', 'page_status_hard', 'page_status_bullets', 'page_details_hard', 'page_hard', 'page_archive_first',
                                  'format_sections', 'format_frontmatter', 'format_block'})
        for w in ('extra sections: Notes', '130 lines, budget about 120', 'links lost: x'):
            self.assertEqual(hfc.severity(w), 'warn', w)

    def test_unset_is_warn(self):
        self.assertTrue(all(hfc.severity(m, {}) == 'warn' for m in self.MSGS.values()))
        self.assertEqual(hfc.severity(self.MSGS['page_appended'], {'page_appended': 'BLOCK'}), 'block')

class ArchiveFirst(unittest.TestCase):
    """Lines cut from a project page must already be in its project folder's archive/ or documents/ folder."""
    def setUp(self):
        import tempfile
        self.d = tempfile.mkdtemp(dir=os.path.join(ROOT, hfc.home('project_cards')) if os.path.isdir(os.path.join(ROOT, hfc.home('project_cards'))) else ROOT)
        self.rel = os.path.relpath(os.path.join(self.d, 'Zz Atlas.md'), ROOT)
    def tearDown(self):
        import shutil; shutil.rmtree(self.d)
    def test_cut_lines_must_be_archived_and_current_status_is_exempt(self):
        old = project_page(details='### Money\n\nThe printer quoted $4,200.\n')
        new = project_page(SEVEN.replace('going well.', 'going better.'), details='### Scope\n\nThings.\n')
        w = hfc.archive_first(self.rel, old, new)
        self.assertEqual(len(w), 1, w)
        self.assertIn('"The printer quoted $4,200."', w[0])
        self.assertIn(os.path.relpath(self.d, ROOT) + '/archive/Zz Atlas YYYY-MM.md', w[0], "the page's own folder's archive/")
        self.assertNotIn('archive/projects/', w[0])
        self.assertNotIn('going well', w[0], 'Current Status is replaced by design')
        os.makedirs(os.path.join(self.d, 'archive'))
        with open(os.path.join(self.d, 'archive', 'Zz Atlas 2026-12.md'), 'w') as fh: fh.write('- The printer quoted $4,200.\n')
        self.assertEqual(hfc.archive_first(self.rel, old, new), [], "a copy in the project folder's archive/ counts")
        os.remove(os.path.join(self.d, 'archive', 'Zz Atlas 2026-12.md'))
        os.makedirs(os.path.join(self.d, 'documents'))
        with open(os.path.join(self.d, 'documents', 'money.md'), 'w') as fh: fh.write('The printer\nquoted $4,200.\n')
        self.assertEqual(hfc.archive_first(self.rel, old, new), [], 'whitespace is normalised')

    def test_a_history_line_rewritten_for_the_same_day_is_not_cut(self):
        old = project_page().replace('- **10 Dec** — x', '- **10 Dec** — started.')
        new = project_page().replace('- **10 Dec** — x', '- **10 Dec** — started and planned.')
        self.assertEqual(hfc.archive_first(self.rel, old, new), [])

    def test_a_line_edited_in_place_is_revised_not_cut(self):
        # A fuller intro line, and a link added to a line, are revisions, not cuts.
        intro = "The studio. Atlas helps small teams publish their own books (editing, printing, distribution)."
        old = project_page(details=f'### Scope\n\n{intro}\nDecision links and routes: [[archive/projects/zz-atlas-2026-11]]\n')
        new = project_page(details=f'### Scope\n\n{intro[:-1]}, translation). The lead is the operator.\n'
                                   'Decision links and routes: [[archive/projects/zz-atlas-2026-11]] · Details before the trim: [[archive/projects/zz-atlas-2026-12]]\n')
        self.assertEqual(hfc.archive_first(self.rel, old, new), [])
        cut = project_page(details='### Scope\n\nA short summary.\n')
        self.assertEqual(len(hfc.archive_first(self.rel, old, cut)), 1, 'a real cut still counts')

    def test_bases_gives_each_file_its_own_base(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'bin', 'harold-format-check'), '--base', 'HEAD', '--bases', json.dumps({'formats/project.md': 'HEAD'}), 'formats/project.md'], capture_output=True, text=True, cwd=ROOT)
        self.assertNotIn('Traceback', r.stderr)

if __name__ == '__main__': unittest.main()
