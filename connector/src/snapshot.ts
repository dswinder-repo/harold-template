// A snapshot of Harold's text at one commit, for the tools that work over every record (search, related, where, status,
// check). There is no local index and no server: the repository comes down as ONE gzipped tarball from the GitHub API
// (all text in a single request, no call per folder or file), is parsed in memory, and is kept per branch keyed by the
// commit it was taken at. Each call first asks GitHub for the branch's current commit (one tiny request); the cached
// snapshot is reused when it is unchanged and rebuilt when anything was pushed, so results are never stale, whatever
// wrote to the repository (this connector, a code session, a scheduled job). On a warm Vercel instance a call costs
// one small request; on a cold one it costs one download of the repository's text.

import { gunzipSync } from "node:zlib";
import type { HaroldRepo } from "./github.js";
import type { Files } from "./cards.js";

export interface Snapshot { head: string; files: Files; bytes: number; takenAt: number }

const MAX_FILE = 1_500_000;
/** Text worth keeping: markdown, plus the two settings files the tools read. */
const KEEP = (p: string) => (/\.md$/i.test(p) && !/(^|\/)(node_modules|\.git|\.claude|\.obsidian)\//.test(p)) || p === "office/settings" || p === "tools/jobs/housekeeping.json";

/** Read a ustar/pax/GNU tar, yielding regular files (path without the archive's top folder). */
export function* untar(buf: Buffer): Generator<{ path: string; data: Buffer }> {
  let off = 0, longName: string | null = null, pax: Record<string, string> = {};
  const str = (a: number, n: number) => { const s = buf.subarray(a, a + n); const z = s.indexOf(0); return s.subarray(0, z < 0 ? n : z).toString("utf8"); };
  while (off + 512 <= buf.length) {
    if (buf.subarray(off, off + 512).every(b => b === 0)) break;
    const name = str(off, 100), size = parseInt(str(off + 124, 12).trim() || "0", 8), type = String.fromCharCode(buf[off + 156] || 48), prefix = str(off + 345, 155);
    const dataAt = off + 512, next = dataAt + Math.ceil(size / 512) * 512;
    if (type === "x") { pax = parsePax(buf.subarray(dataAt, dataAt + size).toString("utf8")); }
    else if (type === "g") { /* global header: ignored */ }
    else if (type === "L") { longName = buf.subarray(dataAt, dataAt + size).toString("utf8").replace(/\0+$/, ""); }
    else {
      if (type === "0" || type === "\0") {
        const full = pax.path ?? longName ?? (prefix ? `${prefix}/${name}` : name);
        const rel = full.split("/").slice(1).join("/");
        if (rel) yield { path: rel, data: buf.subarray(dataAt, dataAt + size) };
      }
      pax = {}; longName = null;
    }
    off = next;
  }
}
function parsePax(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  const b = Buffer.from(s, "utf8");
  while (i < b.length) {
    const sp = b.indexOf(0x20, i); if (sp < 0) break;
    const len = parseInt(b.subarray(i, sp).toString(), 10); if (!len) break;
    const rec = b.subarray(sp + 1, i + len - 1).toString("utf8");
    const eq = rec.indexOf("="); if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1);
    i += len;
  }
  return out;
}

export function filesFromTarball(gz: Buffer): { files: Files; bytes: number } {
  const files: Files = new Map(); let bytes = 0;
  for (const { path, data } of untar(gunzipSync(gz))) {
    if (!KEEP(path) || data.length > MAX_FILE || data.subarray(0, 8000).includes(0)) continue;
    files.set(path, data.toString("utf8")); bytes += data.length;
  }
  return { files, bytes };
}

const cache = new Map<string, Snapshot>();
const inflight = new Map<string, Promise<Snapshot>>();
const MAX_CACHED = 4;

/** The repository's text at the branch's current commit; cached per repo and branch, keyed by that commit. */
export async function getSnapshot(repo: HaroldRepo): Promise<Snapshot> {
  const head = await repo.headSha();
  const key = `${repo.repo}@${repo.branch}`;
  const hit = cache.get(key);
  if (hit && hit.head === head) return hit;
  const flightKey = `${key}#${head}`;
  const running = inflight.get(flightKey);
  if (running) return running;
  const p = (async () => {
    const { files, bytes } = filesFromTarball(await repo.tarball(head));
    const snap: Snapshot = { head, files, bytes, takenAt: Date.now() };
    cache.delete(key); cache.set(key, snap);
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
    return snap;
  })().finally(() => inflight.delete(flightKey));
  inflight.set(flightKey, p);
  return p;
}

export function clearSnapshots() { cache.clear(); inflight.clear(); }
