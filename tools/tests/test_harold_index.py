"""Tests for bin/harold-index: link resolution, backlinks, traversal, stale and broken flags,
incremental rebuilds, archives and the graph file. Run: python3 -m unittest discover -s tools/tests -p 'test_*.py'
(index.test.js beside it runs it as part of the node suite)."""
import contextlib, importlib.machinery, importlib.util, io, json, os, re, shutil, sqlite3, tempfile, textwrap, time, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
# The workspace root: the nearest folder above this file holding bin/harold-layout.json (tools/tests/ here, or wherever the layout key "tests" puts them).
ROOT = HERE
while not os.path.exists(os.path.join(ROOT, 'bin', 'harold-layout.json')) and os.path.dirname(ROOT) != ROOT: ROOT = os.path.dirname(ROOT)
_loader = importlib.machinery.SourceFileLoader('harold_index', os.path.join(ROOT, 'bin', 'harold-index'))
_spec = importlib.util.spec_from_loader('harold_index', _loader)
hi = importlib.util.module_from_spec(_spec)
_loader.exec_module(hi)

TODAY = '2026-06-30'
NOTES = {
    'people/Jane Doe.md': '''
        ---
        tags: [person]
        company: Acme Corp
        last_updated: 2026-06-25
        ---
        # Jane Doe

        CEO of [[Acme Corp#Team|Acme]].
        ''',
    'companies/Acme Corp.md': '''
        ---
        tags: [company]
        aliases:
          - Acme Inc
        last_updated: 2026-05-01
        ---
        # Acme Corp

        Run by [[jane doe]]. Building [[projects/rocket/rocket]].
        Still to write up: [[Missing Note]].
        Advisor: [Bob](../people/Bob%20Smith.md)
        ''',
    'people/Bob Smith.md': '''
        ---
        last_updated: 2026-06-20
        ---
        # Bob Smith

        Advises [[Acme Inc]].
        ''',
    'projects/rocket/rocket.md': '''
        ---
        last_updated: 2026-06-28
        ---
        # Rocket

        Lead: [[Bob Smith]]. See [[D-1]].
        ''',
    'research/D-1.md': '''
        ---
        date: 2026-06-01
        ---
        # D-1: Build the rocket

        For [[Rocket]].
        ''',
    'meetings/2026-01-01-kickoff.md': '''
        ---
        date: 2026-01-01
        attendees: [Jane Doe, Bob Smith]   # who was there
        ---
        # Kickoff

        `[[Not A Link]]` is how you write a link.
        ''',
    'archive/Old Partner.md': '''
        ---
        last_updated: 2024-01-01
        ---
        # Old Partner

        Once worked with [[Acme Corp]] on the zeppelin.
        ''',
    'office/CLAUDE-archive.md': '''
        # Working memory archive

        The 2025 zeppelin plan, moved out of working memory.
        ''',
    'projects/side/notes.md': '''
        # Side project notes

        Talk to [[Bob Smith]] about the hovercraft.
        ''',
    'office/projects.md': '''
        # Project map

        ## Side
        - folder: projects/side

        ## Rocket
        - folder: projects/rocket
        ''',
    'people/Lonely.md': '''
        ---
        last_updated: 2026-06-29
        ---
        # Lonely

        Nobody links here.
        ''',
}


def write(root, rel, text):
    p = os.path.join(root, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w') as fh: fh.write(textwrap.dedent(text).lstrip('\n'))
    st = os.stat(p); os.utime(p, (st.st_atime, st.st_mtime + 2))  # a distinct mtime even within one second


class IndexTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix='harold-index-test-')
        os.makedirs(os.path.join(self.root, 'harold'))
        for rel, text in NOTES.items(): write(self.root, rel, text)
        self.env = {k: os.environ.get(k) for k in ('HAROLD_TODAY', 'HAROLD_STALE_DAYS')}
        os.environ['HAROLD_TODAY'] = TODAY
        os.environ.pop('HAROLD_STALE_DAYS', None)
        hi.set_root(self.root)
        self.build()

    def tearDown(self):
        for k, v in self.env.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v
        shutil.rmtree(self.root)

    def build(self, full=False):
        return hi.build(full=full, quiet=True)

    def graph(self):
        con = sqlite3.connect(hi.DB)
        try: return hi.Graph(con)
        finally: con.close()

    def edges(self):
        con = sqlite3.connect(hi.DB)
        try: return {(s, d, k) for s, d, k in con.execute('SELECT src, dst, kind FROM edges')}
        finally: con.close()

    # ── resolution ──
    def test_wikilink_with_heading_and_alias_text(self):
        self.assertIn(('people/Jane Doe.md', 'companies/Acme Corp.md', 'wikilink'), self.edges())

    def test_wikilink_case_insensitive(self):
        self.assertIn(('companies/Acme Corp.md', 'people/Jane Doe.md', 'wikilink'), self.edges())

    def test_wikilink_to_frontmatter_alias(self):
        self.assertIn(('people/Bob Smith.md', 'companies/Acme Corp.md', 'wikilink'), self.edges())

    def test_wikilink_by_path_and_by_title(self):
        e = self.edges()
        self.assertIn(('companies/Acme Corp.md', 'projects/rocket/rocket.md', 'wikilink'), e)  # [[projects/rocket]]
        self.assertIn(('research/D-1.md', 'projects/rocket/rocket.md', 'wikilink'), e)        # [[Rocket]]: filename rocket.md

    def test_markdown_link_relative_and_url_encoded(self):
        self.assertIn(('companies/Acme Corp.md', 'people/Bob Smith.md', 'mdlink'), self.edges())

    def test_frontmatter_fields(self):
        e = self.edges()
        self.assertIn(('people/Jane Doe.md', 'companies/Acme Corp.md', 'frontmatter:company'), e)
        self.assertIn(('meetings/2026-01-01-kickoff.md', 'people/Jane Doe.md', 'frontmatter:attendees'), e)
        self.assertIn(('meetings/2026-01-01-kickoff.md', 'people/Bob Smith.md', 'frontmatter:attendees'), e)

    def test_names_as_written(self):
        # Notes named as written, date first, and the old lowercase-hyphen names side by side: both are dated and linked.
        write(self.root, 'meetings/2026-02-03 Acme Kickoff.md', '---\ntags: [meeting]\n---\n# Acme Kickoff\n\nWith [[Jane Doe]].\n')
        write(self.root, 'research/Pricing Benchmarks.md', '---\ntags: [intel]\ndate: 2026-01-20\n---\n# Pricing Benchmarks\n\nFor [[Acme Corp]].\n')
        write(self.root, 'daily/2026-02-03 Chief of Staff.md', '# 2026-02-03 — Chief of Staff\n\nFiled [[2026-02-03 Acme Kickoff]], read [[Pricing Benchmarks]] and [[2026-01-01-kickoff]].\n')
        self.build()
        e, g = self.edges(), self.graph()
        for dst in ('meetings/2026-02-03 Acme Kickoff.md', 'research/Pricing Benchmarks.md', 'meetings/2026-01-01-kickoff.md'):
            self.assertIn(('daily/2026-02-03 Chief of Staff.md', dst, 'wikilink'), e)
        self.assertNotIn('daily/2026-02-03 Chief of Staff.md', g.broken)
        self.assertEqual(g.nodes['meetings/2026-02-03 Acme Kickoff.md']['last_updated'], '2026-02-03')   # the name's date
        self.assertEqual(g.nodes['research/Pricing Benchmarks.md']['last_updated'], '2026-01-20')          # no date in the name: date:
        self.assertEqual(g.nodes['daily/2026-02-03 Chief of Staff.md']['last_updated'], '2026-02-03')

    def test_frontmatter_comments_are_never_values(self):
        fm, _ = hi.frontmatter("---\nmanager:   # session id of the project's manager, e.g. session_...; blank when none\n"
                               "status: active  # a note\ntitle: Merge the starter (harold-template #40)\nquoted: \"a # b\"  # c\n"
                               "tag: #hashtag\nprojects:\n  - Atlas   # main\n  - # a hint\n---\nbody\n")
        self.assertEqual(fm['manager'], '', 'a copied comment is not a manager')
        self.assertEqual(fm['status'], 'active')
        self.assertEqual(fm['title'], 'Merge the starter (harold-template #40)', 'a # with no space after it is part of the value')
        self.assertEqual(fm['quoted'], 'a # b')
        self.assertEqual(fm['tag'], '', 'a value that starts with # is blank')
        self.assertEqual(fm['projects'], '[Atlas]')
        self.assertEqual(hi.fm_next_step("---\nnext_step: Send the deck  # by Friday\n---\n"), 'Send the deck')

    def test_inline_code_is_not_a_link(self):
        g = self.graph()
        self.assertNotIn('meetings/2026-01-01-kickoff.md', g.broken)

    # ── backlinks and traversal ──
    def test_backlinks(self):
        g = self.graph()
        self.assertEqual(set(g.inn['companies/Acme Corp.md']), {'people/Jane Doe.md', 'people/Bob Smith.md', 'archive/Old Partner.md'})
        out = io.StringIO()
        with contextlib.redirect_stdout(out): hi.cmd_backlinks('Acme Corp')
        self.assertIn('3 backlinks', out.getvalue())
        self.assertIn('Advises [[Acme Inc]]', out.getvalue())

    def test_related_direct_first_then_depth_two(self):
        g = self.graph()
        rows, _, _ = hi.related(g, ['people/Jane Doe.md'], depth=1)
        paths = [r['path'] for r in rows]
        self.assertEqual(paths[0], 'companies/Acme Corp.md')  # linked both ways
        self.assertEqual(rows[0]['relation'], 'both')
        self.assertNotIn('projects/rocket/rocket.md', paths)       # two hops away
        rows2, _, _ = hi.related(g, ['people/Jane Doe.md'], depth=2)
        by = {r['path']: r for r in rows2}
        self.assertIn('projects/rocket/rocket.md', by)
        self.assertEqual(by['projects/rocket/rocket.md']['relation'], 'via')
        self.assertIn('Acme Corp', by['projects/rocket/rocket.md']['shared_via'])
        direct = [r for r in rows2 if r['relation'] in ('both', 'outgoing', 'backlink')]
        self.assertEqual(rows2[:len(direct)], direct)  # direct links rank above two-hop notes

    def test_shared_links_at_depth_one(self):
        # Bob and Jane share two connectors (Acme Corp, the kickoff meeting) without linking each other
        rows, _, _ = hi.related(self.graph(), ['people/Jane Doe.md'], depth=1)
        bob = [r for r in rows if r['path'] == 'people/Bob Smith.md']
        self.assertEqual(len(bob), 1)
        self.assertEqual(bob[0]['relation'], 'shared')
        self.assertEqual(bob[0]['shared'], 2)

    def test_start_resolution(self):
        g = self.graph()
        con = sqlite3.connect(hi.DB)
        try:
            self.assertEqual(hi.find_start(g, con, 'people/Jane Doe.md')[0], ['people/Jane Doe.md'])
            self.assertEqual(hi.find_start(g, con, 'acme inc'), (['companies/Acme Corp.md'], 'name'))
            starts, how = hi.find_start(g, con, 'rocket build')
            self.assertEqual(how, 'search'); self.assertTrue(starts)
        finally: con.close()

    # ── what it doesn't know ──
    def test_stale_flag_and_threshold(self):
        g = self.graph()
        self.assertTrue(hi.is_stale(g.node('companies/Acme Corp.md')))       # 60 days
        self.assertFalse(hi.is_stale(g.node('people/Jane Doe.md')))          # 5 days
        self.assertFalse(hi.is_stale(g.node('meetings/2026-01-01-kickoff.md')))  # dated record, never stale
        os.environ['HAROLD_STALE_DAYS'] = '90'
        self.assertFalse(hi.is_stale(g.node('companies/Acme Corp.md')))

    def test_broken_and_orphan_gaps(self):
        g = self.graph()
        self.assertEqual([t for t, _, _ in g.broken['companies/Acme Corp.md']], ['Missing Note'])
        gaps = ' '.join(hi.gaps(g, 'companies/Acme Corp.md', []))
        self.assertIn('last updated 60 days ago', gaps)
        self.assertIn('1 broken link ([[Missing Note]])', gaps)
        self.assertIn('orphan', ' '.join(hi.gaps(g, 'people/Lonely.md', [])))
        self.assertIn('no meeting notes linked', gaps)

    def test_related_output_ends_with_gaps_line(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out): hi.cmd_related('Acme Corp')
        last = out.getvalue().strip().split('\n')[-1]
        self.assertTrue(last.startswith('gaps: Acme Corp: last updated 60 days ago'), last)

    def test_search_lists_links_per_hit(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out): hi.search('Advises')
        self.assertIn('↳ links: Acme Corp', out.getvalue())

    # ── always up to date ──
    def test_incremental_picks_up_new_note_and_deleted_link(self):
        self.assertEqual(hi.stale_reason(), '')
        write(self.root, 'research/missing-note.md', '# Missing Note\n\nNow written.\n')
        self.assertTrue(hi.stale_reason().startswith('stale'))
        msg = self.build()
        self.assertIn('(1 read,', msg)
        g = self.graph()
        self.assertNotIn('companies/Acme Corp.md', g.broken)  # unchanged file's broken link now resolves
        self.assertIn('research/missing-note.md', g.out['companies/Acme Corp.md'])
        write(self.root, 'people/Jane Doe.md', NOTES['people/Jane Doe.md'].replace('CEO of [[Acme Corp#Team|Acme]].', 'CEO.'))
        self.build()
        e = self.edges()
        self.assertNotIn(('people/Jane Doe.md', 'companies/Acme Corp.md', 'wikilink'), e)
        self.assertIn(('people/Jane Doe.md', 'companies/Acme Corp.md', 'frontmatter:company'), e)

    def test_incremental_notices_deleted_file(self):
        os.remove(os.path.join(self.root, 'projects/rocket/rocket.md'))
        self.assertIn('1 deleted', hi.stale_reason())
        hi.refresh()
        g = self.graph()
        self.assertNotIn('projects/rocket/rocket.md', g.nodes)
        self.assertIn('projects/rocket/rocket', [t for t, _, _ in g.broken['companies/Acme Corp.md']])

    def test_incremental_matches_full(self):
        write(self.root, 'people/Carol.md', '# Carol\n\nWorks with [[Bob Smith]] at [[Acme Inc]].\n')
        self.build(); inc = self.edges()
        self.build(full=True)
        self.assertEqual(inc, self.edges())

    # ── archives and project folders ──
    def test_archives_are_searchable_and_never_stale(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out): hi.search('zeppelin')
        self.assertIn('archive/Old Partner.md', out.getvalue())
        self.assertIn('office/CLAUDE-archive.md', out.getvalue())
        g = self.graph()
        self.assertEqual(g.node('archive/Old Partner.md')['type'], 'archive')
        self.assertEqual(g.node('office/CLAUDE-archive.md')['type'], 'archive')
        self.assertFalse(hi.is_stale(g.node('archive/Old Partner.md')))  # two years old, archived
        self.assertIn('archive/Old Partner.md', g.inn['companies/Acme Corp.md'])

    def test_live_note_beats_archived_namesake(self):
        write(self.root, 'archive/Jane Doe.md', '# Jane Doe\n\nThe old card.\n')
        self.build()
        self.assertIn(('companies/Acme Corp.md', 'people/Jane Doe.md', 'wikilink'), self.edges())

    def test_project_map_folders_are_indexed(self):
        self.assertIn(('projects/side/notes.md', 'people/Bob Smith.md', 'wikilink'), self.edges())

    def test_a_project_folder_missing_from_the_map_is_indexed_too(self):
        write(self.root, 'projects/unmapped/plan.md', '# Plan\n\nOwner: [[Bob Smith]].\n')
        self.build()
        self.assertTrue(any(s == 'projects/unmapped/plan.md' and d.endswith('people/Bob Smith.md') for s, d, k in self.edges()))

    def test_project_global_is_never_a_broken_link(self):
        write(self.root, 'tasks/Call the bank.md', '---\ntags: [task]\nid: H-1\ntitle: Call the bank\nproject: global\nstatus: open\n---\n# Call the bank\n')
        self.build()
        g = self.graph()
        self.assertEqual([t for t, _, _ in g.broken.get('tasks/Call the bank.md', [])], [])

    def test_nested_repository_is_not_indexed(self):
        write(self.root, 'projects/side/app/README.md', '# App\n\nSee [[Bob Smith]].\n')
        os.makedirs(os.path.join(self.root, 'projects/side/app/.git'))
        write(self.root, 'projects/side/more.md', '# More\n\nSee [[Bob Smith]].\n')
        self.build()
        srcs = {s for s, d, k in self.edges()}
        self.assertIn('projects/side/more.md', srcs)
        self.assertNotIn('projects/side/app/README.md', srcs)

    def test_graph_json_written_only_when_changed_and_has_no_text(self):
        self.assertTrue(hi.graph_json(quiet=True))
        self.assertFalse(hi.graph_json(quiet=True))
        with open(hi.GRAPH_JSON) as fh: raw = fh.read()
        j = json.loads(raw)
        self.assertEqual(j['node_fields'], ['path', 'title', 'type', 'last_updated'])
        self.assertIn(['people/Jane Doe.md', 'Jane Doe', 'person', '2026-06-25'], j['nodes'])
        self.assertIn(['people/Jane Doe.md', 'companies/Acme Corp.md', 'wikilink'], j['edges'])
        self.assertIn(['companies/Acme Corp.md', 'Missing Note', 'wikilink'], j['broken'])
        self.assertNotIn('CEO of', raw)
        write(self.root, 'people/Dan.md', '# Dan\n')
        self.assertTrue(hi.graph_json(quiet=True))  # refreshes the index first, then rewrites


# ───────────────────────── project pulse ─────────────────────────
# tools/tests/pulse-fixture.json is a small example repository and the graph.json and pulse text it must produce.
FIXTURE = os.path.join(HERE, 'pulse-fixture.json')


class PulseTest(unittest.TestCase):
    def setUp(self):
        with open(FIXTURE, encoding='utf-8') as fh: self.fx = json.load(fh)
        self.root = tempfile.mkdtemp(prefix='harold-pulse-test-')
        self.env = {k: os.environ.get(k) for k in ('HAROLD_TODAY', 'HAROLD_STALE_DAYS', 'HAROLD_PULSE_DAYS', 'HAROLD_TZ')}
        os.environ.update(HAROLD_TODAY=self.fx['today'], HAROLD_TZ=self.fx['tz'])
        os.environ.pop('HAROLD_STALE_DAYS', None); os.environ.pop('HAROLD_PULSE_DAYS', None)
        for rel, text in self.fx['files'].items():
            self.put(rel, text)
            if rel == 'office/tasks-snapshot.md': self.put_task_cards(text)
        self.git('init', '-q'); self.git('add', '-A'); self.git('commit', '-qm', 'init', date=self.fx['initial_commit'])
        for c in self.fx['commits']:
            for rel, text in c['files'].items():
                if text is None: os.remove(os.path.join(self.root, rel))   # null in the fixture: the commit deletes the file
                else: self.put(rel, text)
            self.git('add', '-A'); self.git('commit', '-qm', c['message'], date=c['date'])
        hi.set_root(self.root)
        hi.build(quiet=True)

    def tearDown(self):
        for k, v in self.env.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v
        shutil.rmtree(self.root)

    def put_task_cards(self, snapshot):
        # The shared fixture still describes tasks as a snapshot; bin/harold reads task cards (tasks/H-n.md), so the
        # same open tasks are written as cards.
        for m in re.finditer(r'^- \*\*(H-\d+)\*\* · (.+?) · (.+?) · due (\d{4}-\d\d-\d\d) · (\w+)( · in progress)?$', snapshot, re.M):
            ref, title, proj, due, _, prog = m.groups()
            self.put(f"{hi.home('tasks')}/{ref}.md", f'---\ntitle: "{title}"\nproject: {proj}\ndue: {due}\nstatus: {"in progress" if prog else "open"}\n---\n# {title}\n')

    def expected_text(self, text):
        return text.replace('open tasks due (office/tasks-snapshot.md)', f"open task cards due ({hi.home('tasks')}/)")

    def put(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w', encoding='utf-8') as fh: fh.write(text)
        st = os.stat(p); os.utime(p, (st.st_atime, st.st_mtime + 2))

    def git(self, *a, date=None):
        env = dict(os.environ, **({'GIT_AUTHOR_DATE': date, 'GIT_COMMITTER_DATE': date} if date else {}))
        import subprocess
        subprocess.run(['git', '-C', self.root, '-c', 'user.email=t@example.com', '-c', 'user.name=T', '-c', 'commit.gpgsign=false', *a],
                       check=True, env=env, capture_output=True)

    def test_same_graph_json_and_text_as_the_fixture(self):
        hi.graph_json(quiet=True)
        with open(hi.GRAPH_JSON, encoding='utf-8') as fh: self.assertEqual(fh.read(), self.fx['graph_json'])
        self.assertEqual(hi.pulse_text(hi.pulse_data()), self.expected_text(self.fx['expected']['text']))
        self.assertEqual(hi.pulse_text(hi.pulse_data(include_inactive=True), True), self.expected_text(self.fx['expected']['text_all']))
        self.assertEqual(hi.pulse_boot(hi.pulse_data()), self.fx['expected']['boot'])

    def test_only_commits_that_add_or_change_files_in_few_projects_count(self):
        # The fixture's 2026-10-05 commit adds files in 4 project folders (housekeeping), the 2026-10-06 one only deletes one.
        d = {p['name']: p for p in hi.pulse_data(include_inactive=True)['projects']}
        self.assertIsNone(d['Delta']['last']); self.assertTrue(d['Delta']['quiet'])      # delete-only and 4-project commits do not count
        self.assertEqual(d['Beta Launch']['last']['date'], '2026-10-03')                  # the single-project commit does, the bulk one after it does not
        self.assertEqual((d['Echo']['last']['via'], d['Echo']['last']['date']), ('heartbeat', '2026-09-06'))  # its heartbeat names 6 Sep, newer than its folder commit

    def test_commit_counts_rule(self):
        folders = {'A': 'a', 'B': 'b', 'C': 'c', 'D': 'd', 'A2': 'a/sub'}
        self.assertTrue(hi.commit_counts([('A', 'a/x')], 'a', folders))
        self.assertTrue(hi.commit_counts([('M', 'a/x'), ('M', 'archive/y'), ('M', 'bin/z')], 'a', folders))   # files outside every folder do not count toward the 3
        self.assertTrue(hi.commit_counts([('R', 'a/new'), ('D', 'b/old')], 'a', folders))                    # renamed into the folder
        self.assertFalse(hi.commit_counts([('D', 'a/x')], 'a', folders))                                      # delete-only
        self.assertFalse(hi.commit_counts([('D', 'a/x'), ('D', 'a/y')], 'a', folders))
        self.assertTrue(hi.commit_counts([('A', 'a/x'), ('A', 'b/x'), ('M', 'c/x')], 'a', folders))          # 3 projects
        self.assertFalse(hi.commit_counts([('A', 'a/x'), ('A', 'b/x'), ('M', 'c/x'), ('M', 'd/x')], 'a', folders))  # 4 projects
        self.assertTrue(hi.commit_counts([('A', 'a/sub/x'), ('A', 'b/x')], 'a/sub', folders))                # nested: a/sub/x is in A and A2, plus B = 3
        self.assertFalse(hi.commit_counts([('A', 'a/sub/x'), ('A', 'b/x'), ('A', 'c/x')], 'a', folders))     # nested counts separately: A, A2, B, C = 4
        self.assertFalse(hi.commit_counts([('A', 'a/documents/.gitkeep'), ('A', 'a/archive/.gitkeep')], 'a', folders))  # an empty part held open is not work
        self.assertTrue(hi.commit_counts([('A', 'a/assets/.gitkeep'), ('A', 'a/a.md')], 'a', folders))

    def test_activity_sources_and_next_step_sources(self):
        d = {p['name']: p for p in hi.pulse_data(include_inactive=True)['projects']}
        self.assertEqual(d['Pilot Program']['last']['path'], 'meetings/2026-09-18-acme-kickoff.md')  # the 2026-11-20 meeting is beyond the window
        self.assertEqual(d['Pilot Program']['next_step_source'], 'projects/pilot/pilot.md (frontmatter)')
        self.assertEqual((d['Beta Launch']['last']['kind'], d['Beta Launch']['last']['date']), ('commit', '2026-10-03'))
        self.assertEqual(d['Beta Launch']['next_step_source'], 'projects/beta/README.md')  # the card's next_step is a placeholder comment
        self.assertEqual((d['Gamma Research']['card'], d['Gamma Research']['last']['via']), ('projects/gamma/gamma-research.md', 'mention'))
        self.assertEqual(d['Gamma Research']['next_step_source'], 'office/projects.md')
        self.assertEqual((d['Echo']['last']['via'], d['Echo']['next_step']), ('heartbeat', 'call Bob'))
        self.assertIsNone(d['Delta']['last'])
        self.assertTrue(d['Delta']['quiet'])

    def test_noop_heartbeats_are_not_activity(self):
        # Housekeeping heartbeats such as "nothing recorded since 19 Nov" record no work, so they never make a project active.
        for text in ('nothing recorded.', 'Nothing recorded since 19 Nov.', 'nothing new since it was registered (11 Nov).', 'None', 'No new work this week', 'n/a'):
            self.assertTrue(hi.hb_is_noop({'done': text}), text)
        for text in ('Shipped the site copy.', 'Project created and the idea written down.', 'Notes on nothing-burger pricing'):
            self.assertFalse(hi.hb_is_noop({'done': text}), text)
        p = {'name': 'Echo'}
        rel = hi.heartbeat_rel(p)
        self.put(rel, json.dumps({'date': '2026-10-03', 'time': '09:00', 'done': 'Real work shipped'}) + '\n'
                 + json.dumps({'date': '2026-10-05', 'time': '09:00', 'done': 'nothing recorded since 3 Oct.'}) + '\n')
        self.assertEqual(hi.latest_heartbeat(p, self.fx['today'])['done'], 'Real work shipped')   # the newer no-op line is skipped
        self.put(rel, json.dumps({'date': '2026-10-05', 'time': '09:00', 'done': 'nothing recorded.'}) + '\n')
        self.assertIsNone(hi.latest_heartbeat(p, self.fx['today']))                                # a project with only no-ops has no heartbeat

    def test_activity_is_dated_by_the_work_not_the_rewrite(self):
        # A reformat-style heartbeat filed today that restates older events is dated by the newest date it names.
        p = {'name': 'Foxtrot'}
        rel = hi.heartbeat_rel(p)
        self.put(rel, json.dumps({'date': '2026-10-05', 'time': '09:00', 'done': 'phase 1 approval (6 Sep 2026).'}) + '\n')
        self.assertEqual(hi.latest_heartbeat(p, self.fx['today'])['date'], '2026-09-06')
        self.put(rel, json.dumps({'date': '2026-10-05', 'time': '09:00', 'done': 'the 11 Nov message and proposal v2 (2025-09-08).'}) + '\n')
        self.assertEqual(hi.latest_heartbeat(p, self.fx['today'])['date'], '2025-11-11')   # 11 Nov is after the filing date, so last year's
        self.put(rel, json.dumps({'date': '2026-10-05', 'time': '09:00', 'done': 'Shipped the site copy.'}) + '\n')
        self.assertEqual(hi.latest_heartbeat(p, self.fx['today'])['date'], '2026-10-05')   # no dates named: filed date is the work date
        # A meeting note is dated by its filename, an intel note by its date:, never by a later last_updated: rewrite.
        _, _, d, src = hi.node_meta('misc/2026-09-02-old-call.md', {'tags': '[meeting]', 'last_updated': '2026-10-05'}, 'Old call')
        self.assertEqual((d, src), ('2026-09-02', 'filename'))
        _, _, d, src = hi.node_meta('misc/pricing.md', {'tags': '[intel]', 'date': '2026-02-26', 'last_updated': '2026-10-05'}, 'Pricing')
        self.assertEqual((d, src), ('2026-02-26', 'frontmatter'))

    def test_threshold_setting(self):
        os.environ['HAROLD_PULSE_DAYS'] = '400'
        data = hi.pulse_data()
        self.assertEqual([p['name'] for p in data['projects'] if p['quiet']], ['Old Thing'])   # Delta's task due in 30 days is inside a 400-day window; Old Thing has no dated activity
        self.assertEqual(data['pulse_days'], 400)
        hi.graph_json(quiet=True)
        with open(hi.GRAPH_JSON, encoding='utf-8') as fh: self.assertIn('"pulse_days":400,', fh.readline())

    # ── derived status: a manager named on the project page, or activity within HAROLD_PULSE_DAYS ──
    PAGES = {'Pilot Program': 'projects/pilot/pilot.md', 'Beta Launch': 'projects/beta/beta.md', 'Echo': 'projects/echo/echo.md',
             'Gamma Research': 'projects/gamma/gamma-research.md', 'Old Thing': 'projects/old/old.md', 'Delta': 'projects/delta/delta.md',
             'Foxtrot': 'projects/old/old.md', 'Sentinel': 'projects/old/old.md'}

    def set_manager(self, name, session):
        rel = self.PAGES[name]
        path = os.path.join(self.root, rel)
        text = open(path, encoding='utf-8').read() if os.path.exists(path) else f'---\ntags: [project]\n---\n# {name}\n'
        text = re.sub(r'^manager:.*\n', '', text, flags=re.M)
        text = text.replace('---\n', f'---\nmanager: {session}\n', 1)
        self.put(rel, text)

    def managers(self, *rows):
        # The page's `manager:` field names the session; rows are (project, session or '' for none). Every fixture manager is cleared first.
        for name in ('Pilot Program', 'Beta Launch', 'Echo'): self.set_manager(name, '')
        for name, session in rows: self.set_manager(name, session)
        return {p['name']: p for p in hi.pulse_data(include_inactive=True)['projects']}

    def test_derived_status_from_the_shared_fixture(self):
        data = hi.pulse_data(include_inactive=True)
        self.assertEqual([(p['name'], p['status'], p['active_because']) for p in data['projects']], [
            ('Gamma Research', 'active', 'activity'), ('Beta Launch', 'active', 'both'), ('Pilot Program', 'active', 'manager'),
            ('Echo', 'active', 'manager'), ('Delta', 'quiet', None), ('Old Thing', 'quiet', None),
            ('Foxtrot', 'archived', None), ('Sentinel', 'autonomous', None)])
        self.assertEqual((data['active'], data['quiet'], data['managers']), (4, 2, 3))
        d = {p['name']: p for p in data['projects']}
        self.assertEqual(d['Echo']['manager'], 'session_echo')
        self.assertEqual(d['Pilot Program']['set_status'], 'active')   # a legacy hand value, kept as set_status, ignored
        self.assertEqual(d['Old Thing']['set_status'], 'paused')
        self.assertEqual(d['Sentinel']['set_status'], 'autonomous')

    def test_a_manager_on_the_page_makes_a_project_with_old_activity_active(self):
        d = self.managers()
        self.assertEqual((d['Echo']['status'], d['Echo']['days']), ('quiet', 31))   # dated by the heartbeat's named date, 6 Sep
        d = self.managers(('Echo', 'session_echo'))
        self.assertEqual((d['Echo']['status'], d['Echo']['active_because'], d['Echo']['quiet']), ('active', 'manager', False))

    def test_any_named_manager_counts_but_a_blank_field_does_not(self):
        d = self.managers(('Echo', 'session_e'), ('Delta', 'session_d'), ('Old Thing', ''), ('Pilot Program', ''), ('Gamma Research', 'session_g'))
        self.assertEqual(d['Echo']['active_because'], 'manager')
        self.assertEqual(d['Delta']['active_because'], 'manager')   # no dated activity at all, still active; its page is <folder>/delta.md
        self.assertEqual(d['Old Thing']['status'], 'quiet')
        self.assertIsNone(d['Pilot Program']['manager'])
        self.assertEqual(d['Gamma Research']['active_because'], 'both')
        order = [p['name'] for p in hi.pulse_data()['projects'] if p['status'] == 'active']
        self.assertEqual(order[-1], 'Delta')   # a manager with no dated activity comes last among the active

    def test_a_page_without_a_manager_field_means_no_managers(self):
        d = self.managers()
        data = hi.pulse_data()
        self.assertEqual((data['managers'], data['active']), (0, 2))
        self.assertTrue(all(p['manager'] is None for p in d.values()))
        self.assertNotIn('unmatched_managers', data)
        self.assertNotIn('Roster', hi.pulse_text(data))

    def test_terminal_statuses_are_never_judged(self):
        d = self.managers(('Foxtrot', 'session_f'), ('Sentinel', 'session_s'))
        for n, st in (('Foxtrot', 'archived'), ('Sentinel', 'autonomous')):
            self.assertEqual((d[n]['status'], d[n]['quiet'], d[n]['days'], d[n]['last'], d[n]['active_because']), (st, None, None, None, None))
        data = hi.pulse_data()
        self.assertNotIn('Foxtrot', [p['name'] for p in data['projects']])   # only with include_inactive
        self.assertNotIn('Sentinel', hi.pulse_text(data))
        self.assertIn('- Sentinel [autonomous]', hi.pulse_text(hi.pulse_data(include_inactive=True), True))

    def test_a_page_reads_archived_but_never_autonomous(self):
        # autonomous is set only on the map entry; a page's own status: counts only when it says archived
        rel = self.PAGES['Delta']
        path = os.path.join(self.root, rel)
        text = open(path, encoding='utf-8').read() if os.path.exists(path) else '---\ntags: [project]\n---\n# Delta\n'
        text = re.sub(r'^status:.*\n', '', text, flags=re.M)
        for word, want in (('autonomous', 'quiet'), ('archived', 'archived')):
            self.put(rel, text.replace('---\n', f'---\nstatus: {word}\n', 1))
            d = {p['name']: p for p in hi.pulse_data(include_inactive=True)['projects']}
            self.assertEqual(d['Delta']['status'], want, word)

    def test_legacy_active_and_paused_are_ignored(self):
        pm = self.fx['files']['office/projects.md']
        self.put('office/projects.md', pm.replace('- status: active\n', '').replace('- status: paused\n', ''))
        hi.build(quiet=True)
        bare = [(p['name'], p['status']) for p in hi.pulse_data()['projects']]
        self.put('office/projects.md', pm.replace('## Delta\n', '## Delta\n- status: active\n').replace('- status: active\n- aliases: the pilot', '- status: paused\n- aliases: the pilot'))
        hi.build(quiet=True)
        self.assertEqual([(p['name'], p['status']) for p in hi.pulse_data()['projects']], bare)
        self.assertIn(('Delta', 'quiet'), bare)

    def test_boot_never_lists_quiet_projects(self):
        boot = hi.pulse_boot(hi.pulse_data())
        self.assertEqual(boot.split('\n')[0], '## Project pulse: 4 active (3 with a manager), 2 quiet; active means a manager or activity within 14 days (bin/harold pulse)')
        for n in ('Delta', 'Old Thing', 'quiet 36', 'no next step'): self.assertNotIn(n, boot)
        self.assertNotIn('Old Thing', hi.pulse_text(hi.pulse_data()).split('Quiet (')[0])   # not with the active, no next step asked

    def test_set_status_reads_only_the_terminal_word(self):
        self.assertEqual(hi.set_status({'status': 'Autonomous (side project; never surfaced)'}), 'autonomous')
        self.assertEqual(hi.set_status({}), '')

    def test_without_git_commits_are_not_counted_and_it_says_so(self):
        shutil.rmtree(os.path.join(self.root, '.git'))
        data = hi.pulse_data()
        self.assertEqual(data['git'], 'not a git repository')
        text = hi.pulse_text(data)
        self.assertIn('- Beta Launch — no dated activity found; has a manager; next step: Book the venue', text)
        self.assertIn('Git history not used here (not a git repository): commits were not counted.', text)

    # ── what counts as activity: the card's own date and cards linking to it do not ──
    def delta(self):
        return {p['name']: p for p in hi.pulse_data(include_inactive=True)['projects']}['Delta']

    def test_a_card_edited_today_with_no_other_work_is_quiet(self):
        self.put('projects/delta/delta.md', '---\ntags: [project]\nlast_updated: 2026-10-07\n---\n# Delta\n')
        hi.build(quiet=True)
        d = self.delta()
        self.assertEqual((d['card'], d['status'], d['last']), ('projects/delta/delta.md', 'quiet', None))

    def test_a_person_card_linking_to_the_project_card_does_not_make_it_active(self):
        self.put('projects/delta/delta.md', '---\ntags: [project]\nlast_updated: 2026-10-01\n---\n# Delta\n')
        self.put('people/Jane.md', '---\nlast_updated: 2026-10-07\n---\n# Jane\n\nWorks on [[Delta]].\n')
        self.put('research/delta-note.md', '---\nlast_updated: 2026-10-07\n---\n# Delta intel\n\nSee [[Delta]].\n')
        hi.build(quiet=True)
        d = self.delta()
        self.assertEqual((d['status'], d['last']), ('quiet', None))

    def test_a_daily_note_that_only_names_the_project_does_not_count_but_one_that_links_the_card_does(self):
        self.put('projects/delta/delta.md', '---\ntags: [project]\nlast_updated: 2026-10-01\n---\n# Delta\n')
        self.put('daily/2026-10-07-work.md', '# Work log\n\nTalked about Delta all day.\n')
        hi.build(quiet=True)
        self.assertEqual((self.delta()['status'], self.delta()['last']), ('quiet', None))
        self.put('daily/2026-10-07-work.md', '# Work log\n\nTalked about [[Delta]] all day.\n')
        hi.build(quiet=True)
        d = self.delta()
        self.assertEqual((d['status'], d['last']['via'], d['last']['date'], d['last']['label']), ('active', 'link', '2026-10-07', 'daily note'))

    # ── forward-looking work: open tasks and meeting notes dated ahead, within HAROLD_PULSE_DAYS ──
    def snapshot(self, *rows):
        td = os.path.join(self.root, 'tasks')
        for f in (os.listdir(td) if os.path.isdir(td) else []): os.remove(os.path.join(td, f))
        for i, (t, p, d) in enumerate(rows, 40):
            self.put(f'tasks/{t}.md', f'---\ntags: [task]\nid: H-{i}\ntitle: {t}\nproject: {p}\ndue: {d}\nurgency: medium\nstatus: open\n---\n# {t}\n')

    def test_an_open_task_due_in_7_days_makes_a_quiet_project_active(self):
        self.snapshot(('Plan the retro', 'delta', '2026-10-14'))   # project matched case-insensitively
        d = self.delta()
        self.assertEqual((d['status'], d['active_because'], d['days'], d['last']['label'], d['last']['title']), ('active', 'activity', -7, 'task due', 'Plan the retro'))
        self.assertIn('- Delta — upcoming: task due in 7 days (2026-10-14, "Plan the retro")', hi.pulse_text(hi.pulse_data()))

    def test_an_overdue_open_task_inside_the_window_counts_and_outside_it_does_not(self):
        self.snapshot(('Late thing', 'Delta', '2026-10-01'))
        d = self.delta()
        self.assertEqual((d['status'], d['days'], d['last']['label']), ('active', 6, 'task due'))
        self.snapshot(('Very late thing', 'Delta', '2026-09-01'))
        self.assertEqual(self.delta()['status'], 'quiet')

    def test_a_task_due_in_30_days_or_for_another_project_does_not_make_it_active(self):
        self.snapshot(('Plan the retro', 'Delta', '2026-11-06'), ('Elsewhere', 'Delta Force', '2026-10-09'))
        self.assertEqual((self.delta()['status'], self.delta()['last']), ('quiet', None))

    def test_the_calendar_is_not_read(self):
        # The calendar is the only list of events: a snapshot file naming the project changes nothing.
        self.put('office/calendar-7d.md', '# Calendar\n\n## Friday 2026-10-09\n| Time | Event | Calendar | Location / Link | Attendees |\n|---|---|---|---|---|\n| 10:00-11:00 | Delta kickoff | Calendar |  |  |\n')
        self.assertEqual(self.delta()['status'], 'quiet')

    def test_a_meeting_note_dated_ahead_makes_it_active_inside_the_window_only(self):
        self.put('projects/delta/delta.md', '---\ntags: [project]\nlast_updated: 2026-10-01\n---\n# Delta\n')
        self.put('meetings/2026-10-12-delta-planning.md', '---\ndate: 2026-10-12\n---\n# Delta planning\n\nWith [[Delta]].\n')
        self.put('meetings/2026-11-12-delta-later.md', '---\ndate: 2026-11-12\n---\n# Delta later\n\nWith [[Delta]].\n')
        hi.build(quiet=True)
        d = self.delta()
        self.assertEqual((d['status'], d['days'], d['last']['label'], d['last']['date']), ('active', -5, 'upcoming meeting', '2026-10-12'))
        os.remove(os.path.join(self.root, 'meetings/2026-10-12-delta-planning.md')); hi.build(quiet=True)
        self.assertEqual(self.delta()['status'], 'quiet')   # the one in November is beyond 14 days

    def test_past_activity_in_the_window_beats_a_future_item(self):
        self.snapshot(('Soon', 'Beta Launch', '2026-10-09'))
        b = {p['name']: p for p in hi.pulse_data(include_inactive=True)['projects']}['Beta Launch']
        self.assertEqual((b['last']['kind'], b['days']), ('commit', 4))

    def test_mentions_whole_words_and_short_aliases_by_case(self):
        self.put('office/projects.md', self.fx['files']['office/projects.md'] + '\n## Zed\n- folder: projects/zed\n- aliases: ZD\n')
        self.put('daily/2026-10-01-a.md', '# A\n\nThe ZD numbers came in. Pilots everywhere.\n')
        self.put('daily/2026-10-02-b.md', '# B\n\nzd lowercase is not the project.\n')
        hi.build(quiet=True)
        m = set(hi.graph_rows()['mentions'])
        self.assertIn(('daily/2026-10-01-a.md', 'Zed'), m)
        self.assertNotIn(('daily/2026-10-02-b.md', 'Zed'), m)
        self.assertNotIn(('daily/2026-10-01-a.md', 'Pilot Program'), m)  # "Pilots" is not "the pilot"

    def test_a_roll_up_note_is_not_activity_for_every_project_it_names(self):
        self.put('daily/2026-10-05-month-end.md', '# Month-end review\n\nPilot Program, Beta Launch, Delta and Echo: all reviewed.\n')
        self.put('daily/2026-10-05-delta.md', '# Delta: first call\n\nAlso touched on Pilot Program, Beta Launch and Echo.\n')
        hi.build(quiet=True)
        m = set(hi.graph_rows()['mentions'])
        self.assertFalse({x for x in m if x[0] == 'daily/2026-10-05-month-end.md'})   # four projects, none in a heading
        self.assertEqual({p for s, p in m if s == 'daily/2026-10-05-delta.md'}, {'Delta'})  # named in the title

    def test_next_step_parsing(self):
        self.assertEqual(hi.fm_next_step('---\nnext_step: "call Jane"\n---\n# X\n'), 'call Jane')
        self.assertEqual(hi.fm_next_step('---\nnext_step:   # one line\n---\n'), '')
        self.assertEqual(hi.body_next_step('# X\n\n**Next step:** send the deck\n'), 'send the deck')
        self.assertEqual(hi.body_next_step('# X\n- Next steps: book it\n'), 'book it')
        self.assertEqual(hi.body_next_step('# X\n\n## Next step\n\n1. [x] sign the NDA\n'), 'sign the NDA')
        self.assertEqual(hi.body_next_step('# X\n<!-- Next step: hidden -->\n```\nNext step: code\n```\n'), '')
        self.assertEqual(hi.body_next_step('# X\nNext steps need an API key.\n'), '')
        self.assertEqual(hi.clean_step('{{what happens next}}'), '')
        self.assertEqual(len(hi.clean_step('x' * 250)), 200)


class OrganisationPulseTest(unittest.TestCase):
    """Organisations (type: organisation) are not counted as projects; each shows active when a project inside it is."""
    PROJECTS = [
        {'name': 'Acme', 'type': 'organisation', 'folder': 'projects/Acme', 'aliases': 'Acme'},
        {'name': 'Umbrella', 'type': 'organisation', 'folder': 'projects/Umbrella'},
        {'name': 'Site', 'type': 'workstream', 'folder': 'projects/Acme/Site'},
        {'name': 'Deal', 'type': 'workstream', 'folder': 'projects/Acme/Deal'},
        {'name': 'Moved', 'type': 'workstream', 'folder': 'projects/Elsewhere/Moved', 'parent': 'Acme'},
        {'name': 'Solo', 'type': 'workstream', 'folder': 'projects/Other/Solo'},
    ]

    def test_is_organisation(self):
        self.assertEqual([p['name'] for p in self.PROJECTS if hi.is_organisation(p)], ['Acme', 'Umbrella'])
        self.assertFalse(hi.is_organisation({'name': 'Old', 'type': 'organisation', 'status': 'archived'}))

    def test_rollup_counts_projects_inside_by_folder_or_parent(self):
        status = {'Site': 'active', 'Deal': 'quiet', 'Moved': 'quiet', 'Solo': 'active'}
        orgs = [p for p in self.PROJECTS if hi.is_organisation(p)]
        r = {o['name']: o for o in hi.organisation_rollup(orgs, self.PROJECTS, status)}
        self.assertEqual((r['Acme']['status'], r['Acme']['active_projects'], r['Acme']['quiet_projects']), ('active', 1, 2))
        self.assertEqual((r['Umbrella']['status'], r['Umbrella']['active_projects'], r['Umbrella']['quiet_projects']), ('quiet', 0, 0))


class HeartbeatZoneTest(unittest.TestCase):
    def test_old_heartbeat_file_times_follow_harold_tz(self):
        old = os.environ.get('HAROLD_TZ')
        try:
            os.environ['HAROLD_TZ'] = 'America/New_York'
            self.assertEqual(hi.hb_utc_key({'date': '2026-12-12', 'time': '09:30'}), '2026-12-12T14:30')
            os.environ['HAROLD_TZ'] = 'Africa/Nairobi'
            self.assertEqual(hi.hb_utc_key({'date': '2026-12-12', 'time': '09:30'}), '2026-12-12T06:30')
            self.assertEqual(hi.hb_utc_key({'date': '2026-12-12', 'time': '09:30', 'zone': 'UTC'}), '2026-12-12T09:30')  # page times are UTC already
        finally:
            if old is None: os.environ.pop('HAROLD_TZ', None)
            else: os.environ['HAROLD_TZ'] = old


if __name__ == '__main__':
    unittest.main()
