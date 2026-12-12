/*
 * harold-layout — the Node reader of bin/harold-layout.json, the one table naming where each of Harold's homes lives.
 * Used by bin/harold and tests/fixture.js; bin/harold_layout.py is its Python twin (bin/harold-index,
 * bin/harold-format-check). Zero dependencies.
 *
 * Defaults come from bin/harold-layout.json. A repository moves a home with HAROLD_PATH_<KEY> in its committed settings
 * file (the first of the table's `settings` candidates that exists); the environment overrides that. A missing or
 * unreadable table throws: nothing falls back to a guessed path.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const TABLE_FILE = path.join(path.dirname(fs.realpathSync(__filename)), 'harold-layout.json');

let cached = null;
function table() {
  if (cached) return cached;
  let j;
  try { j = JSON.parse(fs.readFileSync(TABLE_FILE, 'utf8')); } catch (e) { throw new Error(`⛔ HAROLD: layout table unreadable: ${TABLE_FILE} (${e.code || e.message})`); }
  let bad = null;
  if (!j || typeof j !== 'object' || Array.isArray(j)) bad = 'not a JSON object';
  else if (!Array.isArray(j.settings) || !j.settings.length || j.settings.some(s => typeof s !== 'string' || !s.trim())) bad = '"settings" is not a list of paths';
  else { const k = Object.keys(j).find(k => !k.startsWith('_') && k !== 'settings' && (typeof j[k] !== 'string' || !j[k].replace(/\/+$/, '').trim())); if (k) bad = `"${k}" is not a path`; }
  if (bad) throw new Error(`⛔ HAROLD: layout table unreadable: ${TABLE_FILE} (${bad})`);
  cached = j;
  return j;
}

// {key: default relative path}, trailing slash stripped. `settings` and `_` comment keys are not homes.
function defaults() {
  const out = {};
  for (const [k, v] of Object.entries(table())) if (!k.startsWith('_') && k !== 'settings') out[k] = v.replace(/\/+$/, '');
  return out;
}

// The committed settings file: the first candidate that exists under root (the last candidate when none does).
function settingsFile(root) {
  const cands = table().settings;
  for (const c of cands) { try { if (root && fs.statSync(path.join(root, c)).isFile()) return c; } catch (_) {} }
  return cands[cands.length - 1];
}

function settingFrom(text, name) {
  const m = String(text).match(new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(?:"([^"\\n]*)"|'([^'\\n]*)'|([^\\s#\\n]*))`, 'm'));
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
}
const overrideName = key => `HAROLD_PATH_${key.toUpperCase()}`;

// {key: relative path} with overrides applied. settingFn(name) → value or '' replaces the default lookup
// (the environment, then the committed settings file).
function load(root, settingFn) {
  let text = null;
  const lookup = settingFn || (name => {
    const v = (process.env[name] || '').trim(); if (v) return v;
    if (text === null) { try { text = fs.readFileSync(path.join(root, settingsFile(root)), 'utf8'); } catch (_) { text = ''; } }
    return settingFrom(text, name).trim();
  });
  const out = {};
  for (const [k, v] of Object.entries(defaults())) out[k] = (String(lookup(overrideName(k)) || '').trim() || v).replace(/\/+$/, '');
  return out;
}

// Map a path in the default (starter) layout to this repository's layout, by the longest matching default home.
function relocate(rel, layout) {
  const d = defaults(); let best = null;
  for (const [k, v] of Object.entries(d)) if ((rel === v || rel.startsWith(v + '/')) && (!best || v.length > d[best].length)) best = k;
  return best ? layout[best] + rel.slice(d[best].length) : rel;
}
// The inverse: a path in this repository's layout back to the default (starter) layout.
function unrelocate(rel, layout) {
  const d = defaults(); let best = null;
  for (const [k, v] of Object.entries(layout)) if ((rel === v || rel.startsWith(v + '/')) && (!best || v.length > layout[best].length)) best = k;
  return best ? d[best] + rel.slice(layout[best].length) : rel;
}

module.exports = { TABLE_FILE, table, defaults, settingsFile, load, relocate, unrelocate, overrideName, settingFrom };
