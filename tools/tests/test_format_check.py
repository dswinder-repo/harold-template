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

if __name__ == '__main__': unittest.main()
