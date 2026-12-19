// A snapshot of Harold's text at one commit, for the tools that work over every record (search, related, where, status,
// check). There is no local index and no server: the repository comes down as ONE gzipped tarball from the GitHub API
// (all text in a single request, no call per folder or file), is read as it downloads (gunzip and untar on each chunk, the bodies of binary files dropped), and is kept per branch keyed by the
// commit it was taken at. Each call first asks GitHub for the branch's current commit (one tiny request); the cached
// snapshot is reused when it is unchanged and rebuilt when anything was pushed, so results are never stale, whatever
// wrote to the repository (this connector, a code session, a scheduled job). On a warm Vercel instance a call costs
// one small request; on a cold one it costs one download of the repository's text.

import { createGunzip, gunzipSync } from "node:zlib";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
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

/** The same files as filesFromTarball, read while the tarball downloads: gunzip and untar run on each chunk as it arrives,
 *  and the body of every entry that is not kept (PDFs, images, decks) is skipped without being held, so neither the
 *  compressed nor the uncompressed archive is ever in memory whole. A stream that fails or ends inside an entry throws. */
export async function filesFromStream(body: AsyncIterable<Uint8Array> | ReadableStream<Uint8Array>): Promise<{ files: Files; bytes: number }> {
  const files: Files = new Map(); let bytes = 0;
  const tar = new TarStream((path, data) => {
    if (data.subarray(0, 8000).includes(0)) return;
    files.set(path, data.toString("utf8")); bytes += data.length;
  }, (path, size) => KEEP(path) && size <= MAX_FILE);
  const source = Symbol.asyncIterator in body ? (body as AsyncIterable<Uint8Array>) : Readable.fromWeb(body as NodeReadableStream<Uint8Array>);
  await pipeline(source, createGunzip(), async (unzipped: AsyncIterable<Buffer>) => { for await (const chunk of unzipped) tar.push(chunk); });
  tar.end();
  return { files, bytes };
}

/** A tar reader fed chunk by chunk: ustar/pax/GNU long names as untar() reads them. `want` decides from the path and size
 *  whether an entry's body is collected; `entry` receives each collected body. */
export class TarStream {
  private pending: Buffer[] = []; private pendingLen = 0;
  private need = 512;            // bytes the current state waits for
  private state: "header" | "body" | "skip" | "done" = "header";
  private cur: { kind: "file" | "pax" | "long" | "other"; path: string; size: number; keep: boolean; pad: number } | null = null;
  private body: Buffer[] = []; private bodyLen = 0;
  private pax: Record<string, string> = {}; private longName: string | null = null;
  constructor(private entry: (path: string, data: Buffer) => void, private want: (path: string, size: number) => boolean) {}

  push(chunk: Buffer) {
    let off = 0;
    while (off < chunk.length && this.state !== "done") {
      if (this.state === "skip" || (this.state === "body" && !this.cur!.keep && this.cur!.kind === "file")) {
        const n = Math.min(this.need, chunk.length - off);
        off += n; this.need -= n;
        if (!this.need) this.finishBody();
        continue;
      }
      if (this.state === "body") {
        const n = Math.min(this.need, chunk.length - off);
        this.body.push(chunk.subarray(off, off + n)); this.bodyLen += n;
        off += n; this.need -= n;
        if (!this.need) this.finishBody();
        continue;
      }
      // header: gather 512 bytes
      const n = Math.min(this.need - this.pendingLen, chunk.length - off);
      this.pending.push(chunk.subarray(off, off + n)); this.pendingLen += n; off += n;
      if (this.pendingLen === this.need) { const h = Buffer.concat(this.pending); this.pending = []; this.pendingLen = 0; this.header(h); }
    }
  }

  private header(h: Buffer) {
    if (h.every(b => b === 0)) { this.state = "done"; return; }
    const str = (a: number, n: number) => { const s = h.subarray(a, a + n); const z = s.indexOf(0); return s.subarray(0, z < 0 ? n : z).toString("utf8"); };
    const name = str(0, 100), size = parseInt(str(124, 12).trim() || "0", 8), type = String.fromCharCode(h[156] || 48), prefix = str(345, 155);
    const pad = Math.ceil(size / 512) * 512 - size;
    let kind: "file" | "pax" | "long" | "other" = "other", path = "", keep = false;
    if (type === "x") { kind = "pax"; keep = true; }
    else if (type === "L") { kind = "long"; keep = true; }
    else if (type === "0" || type === "\0") {
      kind = "file";
      const full = this.pax.path ?? this.longName ?? (prefix ? `${prefix}/${name}` : name);
      path = full.split("/").slice(1).join("/");
      keep = !!path && this.want(path, size);
    }
    if (type !== "x" && type !== "g" && type !== "L") { this.pax = {}; this.longName = null; }
    this.cur = { kind, path, size, keep, pad };
    this.body = []; this.bodyLen = 0;
    if (kind === "other" || (kind === "file" && !keep)) { this.state = "skip"; this.need = size + pad; if (!this.need) this.finishBody(); return; }
    this.state = "body"; this.need = size;
    if (!this.need) this.finishBody();
  }

  private finishBody() {
    const c = this.cur!;
    if (this.state === "body") {
      const data = Buffer.concat(this.body, this.bodyLen); this.body = []; this.bodyLen = 0;
      if (c.kind === "pax") this.pax = parsePax(data.toString("utf8"));
      else if (c.kind === "long") this.longName = data.toString("utf8").replace(/\0+$/, "");
      else if (c.kind === "file" && c.keep) this.entry(c.path, data);
      if (c.pad) { this.state = "skip"; this.need = c.pad; this.cur = { ...c, kind: "other", pad: 0 }; return; }
    }
    this.state = "header"; this.need = 512; this.cur = null;
  }

  /** The stream is over: anything but a clean break between entries (or the end-of-archive block) means it was cut short. */
  end() {
    if (this.state === "done") return;
    if (this.state !== "header" || this.pendingLen) throw new Error("the repository download ended in the middle of a file");
  }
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
    const { files, bytes } = await filesFromStream(await repo.tarballStream(head));
    const snap: Snapshot = { head, files, bytes, takenAt: Date.now() };
    cache.delete(key); cache.set(key, snap);
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
    return snap;
  })().finally(() => inflight.delete(flightKey));
  inflight.set(flightKey, p);
  return p;
}

export function clearSnapshots() { cache.clear(); inflight.clear(); }
