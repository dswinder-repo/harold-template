// Test doubles: an in-memory GitHub (contents, tree, search, /user, OAuth).
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

type Json = Record<string, unknown>;
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** A gzipped tar the way GitHub serves a repository: a pax global header, one top folder, long names through pax records. */
export function tarballOf(files: Map<string, string | Buffer>, top = "owner-login-harold-abc1234"): Buffer {
  const blocks: Buffer[] = [];
  const header = (name: string, size: number, type: string, prefix = "") => {
    const h = Buffer.alloc(512);
    h.write(name.slice(0, 100), 0); h.write("0000644\0", 100); h.write("0000000\0", 108); h.write("0000000\0", 116);
    h.write(size.toString(8).padStart(11, "0") + "\0", 124); h.write("00000000000\0", 136); h.write("        ", 148); h.write(type, 156);
    h.write("ustar\0" + "00", 257); h.write(prefix.slice(0, 155), 345);
    let sum = 0; for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
    return h;
  };
  const body = (b: Buffer) => { blocks.push(b); const pad = (512 - (b.length % 512)) % 512; if (pad) blocks.push(Buffer.alloc(pad)); };
  const pax = (rec: Record<string, string>) => Buffer.from(Object.entries(rec).map(([k, v]) => { const base = ` ${k}=${v}\n`; let len = Buffer.byteLength(base) + 1; len = Buffer.byteLength(base) + String(len).length; return `${len} ${k}=${v}\n`; }).join(""));
  const g = pax({ comment: "fake" }); blocks.push(header("pax_global_header", g.length, "g")); body(g);
  blocks.push(header(`${top}/`, 0, "5"));
  for (const [path, text] of files) {
    const data = typeof text === "string" ? Buffer.from(text, "utf8") : text, full = `${top}/${path}`;
    if (full.length > 100) { const x = pax({ path: full }); blocks.push(header("PaxHeader", x.length, "x")); body(x); blocks.push(header(full.slice(-100), data.length, "0")); }
    else blocks.push(header(full, data.length, "0"));
    body(data);
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

export class FakeGithub {
  files = new Map<string, string>();          // path -> content
  bins = new Map<string, Buffer>();           // path -> bytes, for files that are not UTF-8 text (uploads, PDFs, images)
  /** Store bytes where they belong: UTF-8 text with no NUL in files, anything else in bins. */
  store(path: string, b: Buffer) {
    let text: string | null = null;
    if (!b.includes(0)) { try { text = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { text = null; } }
    if (text !== null) { this.files.set(path, text); this.bins.delete(path); } else { this.bins.set(path, b); this.files.delete(path); }
  }
  private bytesOf(path: string): Buffer | undefined { const t = this.files.get(path); return t !== undefined ? Buffer.from(t, "utf8") : this.bins.get(path); }
  private blobBySha(sha: string): Buffer | undefined {
    const b = this.blobs.get(sha); if (b !== undefined) return b;
    for (const p of [...this.files.keys(), ...this.bins.keys()]) { const x = this.bytesOf(p)!; if (this.sha(x) === sha) return x; }
    return undefined;
  }
  puts: { path: string; message: string; author: Json; branch: string }[] = [];
  deletes: { path: string; message: string; branch: string }[] = [];
  users = new Map<string, { login: string; id: number }>();  // token -> user
  oauthCodes = new Map<string, string>();     // github code -> token
  revoked: string[] = [];
  conflictsToInject = 0;                      // next N PUTs answer 409 after sneaking in a concurrent write
  concurrentWrite?: (path: string, current: string | undefined) => string | undefined;
  calls: string[] = [];
  shaOnMissingIs404 = false;                  // a PUT with a sha for a file that is gone answers 404 instead of 422
  userOutage: 0 | 429 | 502 | "network" = 0;  // makes GET /user fail the way a passing GitHub outage does
  searchHits: string[] = [];                  // paths /search/code answers with (GitHub code search)
  commitLog: { date: string; message: string; paths: string[]; files?: { filename: string; status: string; previous_filename?: string }[]; merge?: boolean }[] = [];  // what /repos/:o/:r/commits?path= answers from

  head = createHash("sha1").update(`init${Math.random()}`).digest("hex");
  headCalls = 0; tarballs = 0;
  private counter = 0;
  private blobs = new Map<string, Buffer>();
  private pendingTrees = new Map<string, { path: string; sha: string | null }[]>();
  private pendingCommits = new Map<string, { parent: string; tree: string; message: string }>();
  commits: { sha: string; message: string; paths: string[] }[] = [];
  tarballFailAfter?: number;                 // the next tarball download breaks after this many bytes
  beforeRefUpdate?: () => void;              // runs once just before the next ref update: simulates a concurrent writer
  bump() { this.head = this.sha(`head${++this.counter}`); }

  sha(s: string | Buffer) { return createHash("sha1").update(s).digest("hex"); }

  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method || "GET").toUpperCase();
    this.calls.push(`${method} ${url.pathname}`);
    const auth = new Headers(init?.headers).get("authorization") || "";
    const tok = auth.replace(/^Bearer /i, "");

    if (url.host === "github.com" && url.pathname === "/login/oauth/access_token") {
      const body = JSON.parse(String(init?.body || "{}"));
      const t = this.oauthCodes.get(body.code);
      return res(200, t ? { access_token: t, token_type: "bearer", scope: "repo" } : { error: "bad_verification_code" });
    }
    if (url.pathname === "/user" && this.userOutage === "network") throw new TypeError("fetch failed");
    if (url.pathname === "/user" && typeof this.userOutage === "number" && this.userOutage) return res(this.userOutage, { message: "GitHub is having a moment" });
    if (url.pathname === "/user") { const u = this.users.get(tok); return u ? res(200, u) : res(401, { message: "Bad credentials" }); }
    if (url.pathname.match(/^\/applications\/[^/]+\/grant$/) && method === "DELETE") { this.revoked.push(JSON.parse(String(init?.body)).access_token); return res(204); }
    if (!this.users.has(tok)) return res(401, { message: "Bad credentials" });

    const m = url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/contents\/?(.*)$/);
    if (m) {
      const path = decodeURIComponent(m[1]);
      if (method === "GET") {
        const got = this.bytesOf(path);
        if (got !== undefined) return res(200, { type: "file", path, sha: this.sha(got), size: got.length, ...(got.length > 1_000_000 ? { encoding: "none", content: "" } : { encoding: "base64", content: got.toString("base64") }) });
        const prefix = path ? path + "/" : "";
        const kids = new Map<string, { type: string; size: number; sha: string }>();
        for (const p of [...this.files.keys(), ...this.bins.keys()]) if (p.startsWith(prefix)) { const t = this.bytesOf(p)!; const rest = p.slice(prefix.length); const [head, ...more] = rest.split("/"); kids.set(head, more.length ? { type: "dir", size: 0, sha: "" } : { type: "file", size: t.length, sha: this.sha(t) }); }
        if (!kids.size) return res(404, { message: "Not Found" });
        return res(200, [...kids].map(([name, v]) => ({ name, path: prefix + name, type: v.type, size: v.size, sha: v.sha })));
      }
      if (method === "DELETE") {
        const body = JSON.parse(String(init?.body));
        const cur = this.bytesOf(path);
        if (cur === undefined) return res(404, { message: "Not Found" });
        if (body.sha !== this.sha(cur)) return res(409, { message: "sha mismatch" });
        this.files.delete(path); this.bins.delete(path); this.bump();
        this.deletes.push({ path, message: body.message, branch: body.branch });
        return res(200, { content: null, commit: { sha: this.sha("del" + path + this.deletes.length) } });
      }
      if (method === "PUT") {
        const body = JSON.parse(String(init?.body));
        if (this.conflictsToInject > 0) {
          this.conflictsToInject--;
          if (this.concurrentWrite) { const w = this.concurrentWrite(path, this.files.get(path)); if (w !== undefined) this.files.set(path, w); }
          return res(409, { message: "is at X but expected Y" });
        }
        const cur = this.bytesOf(path);
        if (cur !== undefined && body.sha !== this.sha(cur)) return res(409, { message: "sha mismatch" });
        if (cur === undefined && body.sha) return this.shaOnMissingIs404 ? res(404, { message: "Not Found" }) : res(422, { message: "sha given for new file" });
        if (cur !== undefined && !body.sha) return res(422, { message: "\"sha\" wasn't supplied." });
        const bytes = Buffer.from(body.content, "base64");
        this.store(path, bytes); this.bump();
        this.puts.push({ path, message: body.message, author: body.author, branch: body.branch });
        return res(200, { content: { sha: this.sha(bytes) }, commit: { sha: this.sha(body.message + bytes.toString("latin1") + this.puts.length) } });
      }
    }
    const repoRoot = url.pathname.match(/^\/repos\/[^/]+\/[^/]+(\/.*)$/)?.[1] ?? "";
    if (method === "GET" && /^\/commits\/[^/]+$/.test(repoRoot) && new Headers(init?.headers).get("accept") === "application/vnd.github.sha" && !/^\/commits\/[0-9a-f]{40}$/.test(repoRoot)) { this.headCalls++; return new Response(this.head, { status: 200 }); }
    if (method === "GET" && repoRoot.startsWith("/tarball/")) {
      this.tarballs++;
      const gz = tarballOf(new Map<string, string | Buffer>([...this.files, ...this.bins]));
      const cut = this.tarballFailAfter;
      if (cut === undefined) return new Response(gz as unknown as BodyInit, { status: 200, headers: { "Content-Type": "application/x-gzip" } });
      this.tarballFailAfter = undefined;
      // The download breaks after `cut` bytes, the way a dropped connection does.
      const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(gz.subarray(0, cut))); c.error(new TypeError("terminated")); } });
      return new Response(body, { status: 200, headers: { "Content-Type": "application/x-gzip" } });
    }
    if (method === "GET" && /^\/git\/commits\/[0-9a-f]+$/.test(repoRoot)) return res(200, { sha: repoRoot.slice(13), tree: { sha: `tree-${repoRoot.slice(13)}` } });
    if (method === "POST" && repoRoot === "/git/blobs") { const b = JSON.parse(String(init?.body)); const bytes = b.encoding === "base64" ? Buffer.from(b.content, "base64") : Buffer.from(b.content, "utf8"); const sha = this.sha(bytes); this.blobs.set(sha, bytes); return res(201, { sha }); }
    if (method === "GET" && /^\/git\/blobs\/[0-9a-f]{40}$/.test(repoRoot)) {
      const b = this.blobBySha(repoRoot.slice(11));
      if (!b) return res(404, { message: "Not Found" });
      return /raw/.test(new Headers(init?.headers).get("accept") || "") ? new Response(new Uint8Array(b), { status: 200 }) : res(200, { sha: repoRoot.slice(11), size: b.length, encoding: "base64", content: b.toString("base64") });
    }
    if (method === "POST" && repoRoot === "/git/trees") { const b = JSON.parse(String(init?.body)); const sha = this.sha(`tree${JSON.stringify(b.tree)}${++this.counter}`); this.pendingTrees.set(sha, b.tree); return res(201, { sha }); }
    if (method === "POST" && repoRoot === "/git/commits") { const b = JSON.parse(String(init?.body)); const sha = this.sha(`commit${b.message}${++this.counter}`); this.pendingCommits.set(sha, { parent: b.parents[0], tree: b.tree, message: b.message }); return res(201, { sha }); }
    if (method === "PATCH" && /^\/git\/refs\/heads\/.+$/.test(repoRoot)) {
      if (this.beforeRefUpdate) { const f = this.beforeRefUpdate; this.beforeRefUpdate = undefined; f(); }
      const b = JSON.parse(String(init?.body)), c = this.pendingCommits.get(b.sha);
      if (!c) return res(422, { message: "Object does not exist" });
      if (c.parent !== this.head) return res(422, { message: "Update is not a fast forward" });
      const paths: string[] = [];
      for (const e of this.pendingTrees.get(c.tree) ?? []) { paths.push(e.path); if (e.sha === null) { this.files.delete(e.path); this.bins.delete(e.path); } else this.store(e.path, this.blobBySha(e.sha) ?? Buffer.alloc(0)); }
      this.head = b.sha; this.commits.push({ sha: b.sha, message: c.message, paths });
      return res(200, { ref: repoRoot, object: { sha: b.sha } });
    }
    if (url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/commits$/) && method === "GET") {
      const p = url.searchParams.get("path") || "";
      const since = url.searchParams.get("since");
      const hits = this.commitLog.map((c, i) => ({ c, sha: this.sha(`${c.message}${c.date}${i}`) })).filter(({ c }) => !since || Date.parse(c.date) >= Date.parse(since)).filter(({ c }) => !p || c.paths.some(x => x === p || x.startsWith(`${p}/`)))
        .sort((a, b) => Date.parse(b.c.date) - Date.parse(a.c.date)).slice(0, Number(url.searchParams.get("per_page") || 30));
      return res(200, hits.map(({ c, sha }) => ({ sha, parents: c.merge ? [{}, {}] : [{}], commit: { message: c.message, committer: { date: c.date }, author: { name: "t", email: "t@example.com", date: c.date } } })));
    }
    const cm = url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]+)$/);
    if (cm && method === "GET") {
      this.calls.push(`COMMIT ${cm[1]}`);
      const i = this.commitLog.findIndex((c, k) => this.sha(`${c.message}${c.date}${k}`) === cm[1]);
      if (i < 0) return res(404, { message: "No commit found" });
      const c = this.commitLog[i];
      const all = c.files || c.paths.map(filename => ({ filename, status: "modified" }));
      const per = Number(url.searchParams.get("per_page") || 300), page = Number(url.searchParams.get("page") || 1);
      return res(200, { sha: cm[1], files: all.slice((page - 1) * per, page * per) });
    }
    if (url.pathname === "/graphql" && method === "POST") {
      this.calls.push("GRAPHQL");
      const v = JSON.parse(String(init?.body)).variables as { expr: string };
      const dir = v.expr.slice(v.expr.indexOf(":") + 1) + "/";
      const entries = [...this.files].filter(([p]) => p.startsWith(dir) && !p.slice(dir.length).includes("/"))
        .map(([p, t]) => ({ name: p.slice(dir.length), type: "blob", object: { oid: this.sha(t), text: t, isBinary: false, isTruncated: false } }));
      return res(200, { data: { repository: { object: entries.length ? { entries } : null } } });
    }
    if (url.pathname.match(/\/git\/trees\//)) return res(200, { tree: [...this.files.keys()].map(p => ({ path: p, type: "blob", size: this.files.get(p)!.length })) });
    if (url.pathname === "/search/code") return res(200, { items: this.searchHits.map(path => ({ path, text_matches: [] })) });
    return res(404, { message: `fake: no route ${method} ${url.pathname}` });
  };
}
