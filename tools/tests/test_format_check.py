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
        for f in glob.glob(os.path.join(ROOT, 'playbooks', 'record-formats', '*.md')):
            text = open(f, encoding='utf-8').read().split('<!-- FORMAT')[0]
            for h in re.findall(r'^## (.+?)\s*$', text, re.M):
                if '{{' not in h: self.assertEqual(h, hfc.title_case(h), f'{os.path.basename(f)}: {h}')

class NoBlockerCards(unittest.TestCase):
    def test_blockers_are_tasks_so_no_folder_is_checked_against_a_blocker_format(self):
        self.assertNotIn('blockers', hfc.LAYOUT)
        self.assertNotIn('blocker', [t for t, _ in hfc.TYPES.values()])

if __name__ == '__main__': unittest.main()
