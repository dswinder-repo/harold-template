// Full-text search and the link graph, over a snapshot held in memory (see snapshot.ts). There is no separate
// index: search, related notes and backlinks are worked out from the snapshot. Search is word-based and ignores case and accents ("nunez" finds "Núñez"), ranked (BM25 with extra weight
// for title and path hits), and every hit carries a snippet and its top linked notes. Built lazily, once per snapshot.

import { addDays, fm, type Files } from "./cards.js";

export type DocType = "person" | "company" | "task" | "project" | "project-file" | "meeting" | "research" | "daily" | "role" | "playbook" | "format" | "archive" | "office" | "other";
export const DOC_TYPES: DocType[] = ["person", "company", "task", "project", "project-file", "meeting", "research", "daily", "role", "playbook", "format", "archive", "office", "other"];

export function docType(path: string): DocType {
  const parts = path.split("/"), top = parts[0];
  if (parts.slice(0, -1).includes("archive")) return "archive";
  if (top === "people") return "person";
  if (top === "companies") return "company";
  if (top === "tasks") return "task";
  if (top === "meetings") return "meeting";
  if (top === "research") return "research";
  if (top === "daily") return "daily";
  if (top === "roles") return "role";
  if (top === "playbooks") return "playbook";
  if (top === "formats") return "format";
  if (top === "office") return "office";
  if (top === "projects") { const m = path.match(/^projects\/(?:.+\/)?([^/]+)\/([^/]+)\.md$/); return m && m[1] === m[2] ? "project" : "project-file"; }
  return "other";
}

interface Doc { path: string; type: DocType; title: string; lower: string; ftitle: string; fpath: string; len: number; date: string }
interface Graph { out: Map<string, Set<string>>; inn: Map<string, Set<string>>; broken: Map<string, string[]>; docs: Map<string, Doc> }
interface Prepared { docs: Doc[]; graph: Graph; avgLen: number }

const prepared = new WeakMap<Files, Prepared>();
/** Lower case with accents removed, so "nunez" finds "Núñez" and "Núñez" still does. Plain ASCII is unchanged. */
export const fold = (s: string) => {
  const l = s.toLowerCase();
  return /[^\x00-\x7f]/.test(l) ? l.normalize("NFD").replace(/\p{M}+/gu, "") : l;
};
const titleOf = (path: string, text: string) => (text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").match(/^# (.+)$/m) || [])[1]?.trim() || path.replace(/^.*\//, "").replace(/\.md$/, "");
const DATE = /(\d{4}-\d{2}-\d{2})/;
function dateOfDoc(path: string, type: DocType, f: Record<string, string>): string {
  const fname = (path.replace(/^.*\//, "").match(/^(\d{4}-\d{2}-\d{2})/) || [])[1];
  if ((type === "meeting" || type === "daily" || type === "research") && fname) return fname;
  for (const k of type === "meeting" || type === "daily" || type === "research" ? ["date", "last_updated", "updated"] : ["last_updated", "updated", "date"]) { const d = (f[k] || "").match(DATE); if (d) return d[1]; }
  return fname || "";
}

export function prepare(files: Files): Prepared {
  const hit = prepared.get(files);
  if (hit) return hit;
  const docs: Doc[] = [];
  for (const [path, text] of files) {
    if (!path.endsWith(".md")) continue;
    const type = docType(path);
    const title = titleOf(path, text);
    docs.push({ path, type, title, lower: fold(text), ftitle: fold(title), fpath: fold(path), len: text.length, date: dateOfDoc(path, type, fm(text)) });
  }
  const graph = buildGraph(files, docs);
  const p = { docs, graph, avgLen: docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length) };
  prepared.set(files, p);
  return p;
}

// ───────────── link graph ─────────────

const stripFences = (t: string) => t.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "");
function buildGraph(files: Files, docs: Doc[]): Graph {
  const byName = new Map<string, string[]>(), byTitle = new Map<string, string[]>(), byAlias = new Map<string, string[]>();
  const put = (m: Map<string, string[]>, k: string, p: string) => { const key = k.toLowerCase().trim(); if (key) (m.get(key) ?? m.set(key, []).get(key)!).push(p); };
  for (const d of docs) {
    put(byName, d.path.replace(/^.*\//, "").replace(/\.md$/, ""), d.path); put(byTitle, d.title, d.path);
    for (const a of (fm(files.get(d.path) ?? "").aliases || "").match(/[^,[\]"']+/g) ?? []) put(byAlias, a, d.path);
  }
  const resolve = (target: string, from: string): string | null => {
    const t = target.trim().replace(/\.md$/i, "");
    if (!t) return null;
    const pick = (c?: string[]) => (c && c.length ? (c.length === 1 ? c[0] : c.find(x => x.split("/")[0] === from.split("/")[0]) ?? [...c].sort((a, b) => a.length - b.length)[0]) : null);
    if (t.includes("/")) { const suf = `${t.toLowerCase()}.md`; return pick(docs.map(d => d.path).filter(p => p.toLowerCase() === suf || p.toLowerCase().endsWith(`/${suf}`))); }
    const k = t.toLowerCase();
    return pick(byName.get(k)) ?? pick(byTitle.get(k)) ?? pick(byAlias.get(k));
  };
  const out = new Map<string, Set<string>>(), inn = new Map<string, Set<string>>(), broken = new Map<string, string[]>();
  for (const d of docs) {
    const text = stripFences(files.get(d.path) ?? "");
    for (const m of text.matchAll(/\[\[([^\]\n]+?)\]\]/g)) {
      const target = m[1].split("|")[0].split("#")[0];
      const to = resolve(target, d.path);
      if (!to) { if (target.trim()) (broken.get(d.path) ?? broken.set(d.path, []).get(d.path)!).push(target.trim()); continue; }
      if (to === d.path) continue;
      (out.get(d.path) ?? out.set(d.path, new Set()).get(d.path)!).add(to);
      (inn.get(to) ?? inn.set(to, new Set()).get(to)!).add(d.path);
    }
  }
  return { out, inn, broken, docs: new Map(docs.map(d => [d.path, d])) };
}
const degree = (g: Graph, p: string) => (g.out.get(p)?.size ?? 0) + (g.inn.get(p)?.size ?? 0);
function topLinks(g: Graph, p: string, k = 3): { path: string; title: string }[] {
  const all = new Set([...(g.out.get(p) ?? []), ...(g.inn.get(p) ?? [])]);
  return [...all].map(x => ({ x, d: degree(g, x) })).sort((a, b) => b.d - a.d || a.x.localeCompare(b.x)).slice(0, k).map(({ x }) => ({ path: x, title: g.docs.get(x)?.title ?? x }));
}

// ───────────── search ─────────────

interface Term { text: string; phrase: boolean; prefix: boolean }
export function parseQuery(q: string): { terms: Term[]; any: boolean } {
  const terms: Term[] = [];
  let any = false;
  const re = /"([^"]+)"|(\S+)/g;
  for (let m; (m = re.exec(q));) {
    if (m[1]) { terms.push({ text: fold(m[1]).replace(/\s+/g, " ").trim(), phrase: true, prefix: false }); continue; }
    const w = m[2];
    if (w === "OR") { any = true; continue; }
    if (w === "AND" || w === "NOT") continue;
    const prefix = w.endsWith("*");
    for (const piece of fold(w).replace(/\*$/, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean)) terms.push({ text: piece, phrase: false, prefix });
  }
  return { terms: terms.filter(t => t.text), any };
}
const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
function countIn(lower: string, t: Term): { n: number; first: number } {
  let n = 0, first = -1, i = 0;
  while ((i = lower.indexOf(t.text, i)) >= 0) {
    const before = lower[i - 1], after = lower[i + t.text.length];
    if (!isWordChar(before) && (t.phrase || t.prefix || !isWordChar(after))) { if (first < 0) first = i; n++; }
    i += t.text.length;
  }
  return { n, first };
}

function snippet(text: string, lower: string, at: number): { snippet: string; heading: string } {
  const a = Math.max(0, at - 110), b = Math.min(text.length, at + 190);
  let s = text.slice(a, b).replace(/\s+/g, " ").trim();
  if (a > 0) s = `…${s}`; if (b < text.length) s = `${s}…`;
  let heading = "";
  for (const m of text.slice(0, at).matchAll(/^#{1,6}\s+(.+)$/gm)) heading = m[1].trim();
  void lower;
  return { snippet: s, heading };
}

export interface SearchHit { path: string; type: DocType; title: string; heading: string; snippet: string; score: number; date?: string; linked: { path: string; title: string }[] }
export function search(files: Files, query: string, opts: { types?: string[]; limit?: number } = {}): { hits: SearchHit[]; total: number; mode: "all" | "any"; terms: string[] } {
  const P = prepare(files), { terms, any } = parseQuery(query);
  if (!terms.length) return { hits: [], total: 0, mode: "all", terms: [] };
  const want = opts.types?.length ? new Set(opts.types) : null;
  const pool = P.docs.filter(d => !want || want.has(d.type));
  const scan = pool.map(d => ({ d, per: terms.map(t => countIn(d.lower, t)) }));
  const N = P.docs.length;
  const idf = terms.map((_, i) => { const df = scan.reduce((a, s) => a + (s.per[i].n > 0 ? 1 : 0), 0); return Math.log(1 + (N - df + 0.5) / (df + 0.5)); });
  const run = (anyMode: boolean) => scan.filter(s => (anyMode ? s.per.some(x => x.n > 0) : s.per.every(x => x.n > 0))).map(s => {
    let score = 0;
    terms.forEach((t, i) => {
      const tf = s.per[i].n; if (!tf) return;
      const norm = tf / (tf + 1.2 * (0.25 + 0.75 * (s.d.len / P.avgLen)));
      score += idf[i] * norm * 2.2;
      if (s.d.ftitle.includes(t.text)) score += 4 * idf[i] / 2;
      if (s.d.fpath.includes(t.text)) score += 1.5;
    });
    return { s, score };
  }).sort((a, b) => b.score - a.score || a.s.d.path.localeCompare(b.s.d.path));
  let ranked = run(any), mode: "all" | "any" = any ? "any" : "all";
  if (!ranked.length && !any && terms.length > 1) { ranked = run(true); mode = "any"; }
  const limit = Math.min(Math.max(opts.limit ?? 10, 1), 50);
  const hits = ranked.slice(0, limit).map(({ s, score }) => {
    const text = files.get(s.d.path) ?? "";
    const firsts = s.per.map(x => x.first).filter(x => x >= 0);
    const { snippet: sn, heading } = snippet(text, s.d.lower, firsts.length ? Math.min(...firsts) : 0);
    return { path: s.d.path, type: s.d.type, title: s.d.title, heading, snippet: sn, score: Math.round(score * 100) / 100, ...(s.d.date ? { date: s.d.date } : {}), linked: topLinks(P.graph, s.d.path) };
  });
  return { hits, total: ranked.length, mode, terms: terms.map(t => t.text) };
}

// ───────────── related ─────────────

/** Find the note a name or topic means: a path, an exact file name, title or alias, else the best search hit. */
export function findNote(files: Files, q: string): { path: string; how: string } | null {
  const P = prepare(files), k = q.trim().replace(/^\[\[|\]\]$/g, "").replace(/\.md$/i, "").toLowerCase();
  if (!k) return null;
  if (files.has(q.trim())) return { path: q.trim(), how: "path" };
  const exact = P.docs.filter(d => d.path.toLowerCase() === `${k}.md` || d.path.replace(/^.*\//, "").replace(/\.md$/, "").toLowerCase() === k);
  const pick = (c: Doc[]) => [...c].sort((a, b) => (a.type === "archive" ? 1 : 0) - (b.type === "archive" ? 1 : 0) || degree(P.graph, b.path) - degree(P.graph, a.path))[0];
  if (exact.length) return { path: pick(exact).path, how: "name" };
  const byTitle = P.docs.filter(d => d.title.toLowerCase() === k);
  if (byTitle.length) return { path: pick(byTitle).path, how: "title" };
  const alias = P.docs.filter(d => ((fm(files.get(d.path) ?? "").aliases || "").match(/[^,[\]"']+/g) ?? []).some(a => a.trim().toLowerCase() === k));
  if (alias.length) return { path: pick(alias).path, how: "alias" };
  const fk = fold(k), base = (d: Doc) => fold(d.path.replace(/^.*\//, "").replace(/\.md$/, ""));
  const near = P.docs.filter(d => base(d) === fk || d.ftitle === fk);
  if (near.length) return { path: pick(near).path, how: "name" };
  const s = search(files, q, { limit: 1 });
  return s.hits[0] ? { path: s.hits[0].path, how: "search" } : null;
}

const HUB = 40;
const STALE_TYPES = new Set<DocType>(["project", "person", "company", "research", "role", "playbook", "format"]);
export interface Neighbour { path: string; title: string; type: DocType; date?: string; stale?: boolean; relation: "links to" | "linked from" | "both" }
export function related(files: Files, q: string, opts: { depth?: number; limit?: number; today: string; staleDays?: number }) {
  const P = prepare(files), start = findNote(files, q);
  if (!start) return null;
  const g = P.graph, limit = Math.min(Math.max(opts.limit ?? 15, 1), 60), staleDays = opts.staleDays ?? 30;
  const cutoff = addDays(opts.today, -staleDays);
  const info = (p: string): Omit<Neighbour, "relation"> => { const d = g.docs.get(p)!; return { path: p, title: d.title, type: d.type, ...(d.date ? { date: d.date } : {}), ...(d.date && STALE_TYPES.has(d.type) && d.date < cutoff ? { stale: true } : {}) }; };
  const outs = g.out.get(start.path) ?? new Set<string>(), ins = g.inn.get(start.path) ?? new Set<string>();
  const all = new Set([...outs, ...ins]);
  const near: Neighbour[] = [...all].map(p => ({ ...info(p), relation: (outs.has(p) && ins.has(p) ? "both" : outs.has(p) ? "links to" : "linked from") as Neighbour["relation"] }))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.path.localeCompare(b.path));
  const second: { path: string; title: string; type: DocType; via: string }[] = [];
  if ((opts.depth ?? 1) >= 2) {
    const seen = new Set([start.path, ...all]);
    for (const n of near) {
      if (degree(g, n.path) > HUB) continue;
      for (const p of new Set([...(g.out.get(n.path) ?? []), ...(g.inn.get(n.path) ?? [])])) { if (seen.has(p)) continue; seen.add(p); const i = info(p); second.push({ path: p, title: i.title, type: i.type, via: n.path }); }
    }
  }
  const d = g.docs.get(start.path)!;
  return {
    note: { path: start.path, title: d.title, type: d.type, found_by: start.how, ...(d.date ? { date: d.date } : {}), links: outs.size, linked_from: ins.size },
    neighbours: near.slice(0, limit), neighbours_total: near.length,
    ...(second.length ? { second_degree: second.slice(0, limit), second_degree_total: second.length } : {}),
    stale: near.filter(n => n.stale).map(n => n.path),
    gaps: { broken_links: [...new Set(g.broken.get(start.path) ?? [])], isolated: near.length === 0 },
  };
}
