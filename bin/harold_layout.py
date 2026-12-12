"""
harold_layout — the Python reader of bin/harold-layout.json, the one table naming where each of Harold's homes lives.
Used by bin/harold-index and bin/harold-format-check; bin/harold reads the same table in Node.

Defaults come from bin/harold-layout.json. A repository moves a home with HAROLD_PATH_<KEY> in its committed settings
file (the first of the table's `settings` candidates that exists); the environment overrides that. A missing or
unreadable table raises: nothing falls back to a guessed path.
"""
import json, os, re

HERE = os.path.dirname(os.path.realpath(__file__))
TABLE_FILE = os.path.join(HERE, 'harold-layout.json')


def _table():
    try:
        with open(TABLE_FILE, encoding='utf-8') as fh:
            return json.load(fh)
    except Exception as e:  # never guess a layout
        raise SystemExit(f'⛔ HAROLD: layout table unreadable: {TABLE_FILE} ({e})')


def _setting(text, name):
    m = re.search(r'^\s*(?:export\s+)?' + re.escape(name) + r'\s*=\s*(?:"([^"\n]*)"|\'([^\'\n]*)\'|([^\s#\n]*))', text, re.M)
    if not m: return ''
    return next((g for g in m.groups() if g is not None), '')


def settings_file(root):
    """The committed settings file: the first candidate that exists (the last candidate when none does)."""
    cands = _table()['settings']
    for c in cands:
        if os.path.isfile(os.path.join(root, c)): return c
    return cands[-1]


def defaults():
    return {k: v.rstrip('/') for k, v in _table().items() if not k.startswith('_') and k != 'settings'}


def load(root):
    """{key: relative path} with overrides applied."""
    try:
        with open(os.path.join(root, settings_file(root)), encoding='utf-8', errors='replace') as fh: text = fh.read()
    except OSError:
        text = ''
    out = {}
    for k, v in defaults().items():
        name = 'HAROLD_PATH_' + k.upper()
        val = (os.environ.get(name) or '').strip() or _setting(text, name).strip() or v
        out[k] = val.rstrip('/')
    return out


def relocate(rel, layout):
    """Map a path in the default (starter) layout to this repository's layout, by the longest matching default home."""
    best = None
    for k, d in defaults().items():
        if rel == d or rel.startswith(d + '/'):
            if best is None or len(d) > len(defaults()[best]): best = k
    if best is None: return rel
    d = defaults()[best]
    return layout[best] + rel[len(d):]
