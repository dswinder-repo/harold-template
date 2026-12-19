// The Harold repository (HAROLD_REPO), through the GitHub REST API, as the signed-in user.

import { commitAuthor } from "./config.js";
import { GITHUB_API, UA, type FetchLike } from "./identity.js";
import { BINARY_EXT, isProbablyBinary, secretScan } from "./text.js";

export class GithubError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export type RepoFile =
  | { kind: "file"; path: string; sha: string; size: number; text: string }
  | { kind: "binary"; path: string; sha: string; size: number }
  | { kind: "dir"; path: string; entries: DirEntry[] };

export interface DirEntry { name: string; path: string; type: string; size: number }

/** One path in a commitEntries commit: new text, new bytes, an existing blob, or null (sha: null) to delete. */
export type CommitEntry = { path: string; text: string } | { path: string; bytes: Uint8Array } | { path: string; sha: string | null };

const encPath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

/** Normalise a repo-relative path and refuse anything that tries to climb out or is absolute. */
export function cleanPath(p: string): string {
  const s = String(p || "").trim().replace(/\\/g, "/").replace(/^\.?\/+/, "").replace(/\/+$/, "");
  if (s.split("/").some(seg => seg === ".." || seg === ".")) throw new GithubError(400, "Path may not contain . or .. segments");
  if (/^[A-Za-z]:/.test(s) || s.startsWith("~")) throw new GithubError(400, "Use a path relative to the Harold repo root, e.g. people/Jane Doe.md");
  return s;
}

/** A GitHub token, or (GitHub App mode) a function that mints or reuses an installation token. */
export type TokenSource = string | (() => Promise<string>);

export class HaroldRepo {
  constructor(private token: TokenSource, public repo: string, public branch: string, private fetchImpl: FetchLike = fetch) {}

  /** The same repository and credentials on another branch (the desk names a ref per call). */
  withBranch(branch: string): HaroldRepo { return new HaroldRepo(this.token, this.repo, branch, this.fetchImpl); }

  private async api(method: string, url: string, body?: unknown, accept = "application/vnd.github+json"): Promise<Response> {
    const token = typeof this.token === "string" ? this.token : await this.token();
    const r = await this.fetchImpl(url.startsWith("http") ? url : `${GITHUB_API}${url}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`, Accept: accept, "User-Agent": UA, "X-GitHub-Api-Version": "2022-11-28",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return r;
  }

  private async fail(r: Response, what: string): Promise<never> {
    let msg = "";
    try { msg = ((await r.json()) as { message?: string }).message || ""; } catch { /* ignore */ }
    throw new GithubError(r.status, `${what}: GitHub ${r.status}${msg ? ` ${msg}` : ""}`);
  }

  /** The files directly inside one folder, with their blob shas (subfolders omitted). [] when the folder does not exist. */
  async listFiles(dir: string): Promise<{ path: string; name: string; sha: string }[]> {
    const d = cleanPath(dir);
    const r = await this.api("GET", `/repos/${this.repo}/contents/${d ? encPath(d) : ""}?ref=${encodeURIComponent(this.branch)}`);
    if (r.status === 404) return [];
    if (!r.ok) await this.fail(r, `list ${d || "/"}`);
    const j = (await r.json()) as unknown;
    if (!Array.isArray(j)) return [];
    return j.filter((e: Record<string, unknown>) => e.type === "file").map((e: Record<string, unknown>) => ({ path: String(e.path), name: String(e.name), sha: String(e.sha) }));
  }

  async get(path: string): Promise<RepoFile | null> {
    const p = cleanPath(path);
    const r = await this.api("GET", `/repos/${this.repo}/contents/${encPath(p)}?ref=${encodeURIComponent(this.branch)}`);
    if (r.status === 404) return null;
    if (!r.ok) await this.fail(r, `read ${p}`);
    const j = (await r.json()) as unknown;
    if (Array.isArray(j)) {
      return { kind: "dir", path: p, entries: j.map((e: Record<string, unknown>) => ({ name: String(e.name), path: String(e.path), type: String(e.type), size: Number(e.size) || 0 })) };
    }
    const f = j as { type: string; sha: string; size: number; content?: string; encoding?: string; path: string };
    if (f.type !== "file") return { kind: "binary", path: p, sha: f.sha, size: f.size }; // symlink/submodule: not readable text
    let buf: Buffer;
    if (f.encoding === "base64" && f.content) buf = Buffer.from(f.content, "base64");
    else if (f.size === 0) buf = Buffer.alloc(0);
    else {
      // Files over 1 MB come back without content; fetch the raw bytes instead.
      const raw = await this.api("GET", `/repos/${this.repo}/contents/${encPath(p)}?ref=${encodeURIComponent(this.branch)}`, undefined, "application/vnd.github.raw+json");
      if (!raw.ok) await this.fail(raw, `read ${p}`);
      buf = Buffer.from(await raw.arrayBuffer());
    }
    if (BINARY_EXT.test(p) || isProbablyBinary(buf)) return { kind: "binary", path: p, sha: f.sha, size: f.size };
    return { kind: "file", path: p, sha: f.sha, size: f.size, text: buf.toString("utf8") };
  }

  async getText(path: string): Promise<{ text: string; sha: string } | null> {
    const f = await this.get(path);
    if (!f) return null;
    if (f.kind !== "file") throw new GithubError(400, `${path} is not a text file`);
    return { text: f.text, sha: f.sha };
  }

  async put(path: string, text: string, message: string, sha?: string): Promise<{ commit: string; sha: string }> {
    const p = cleanPath(path);
    const r = await this.api("PUT", `/repos/${this.repo}/contents/${encPath(p)}`, {
      message, content: Buffer.from(text, "utf8").toString("base64"), branch: this.branch,
      author: commitAuthor(), committer: commitAuthor(), ...(sha ? { sha } : {}),
    });
    if (!r.ok) await this.fail(r, `write ${p}`);
    const j = (await r.json()) as { commit: { sha: string }; content: { sha: string } };
    return { commit: j.commit.sha, sha: j.content.sha };
  }

  async del(path: string, message: string, sha: string): Promise<{ commit: string }> {
    const p = cleanPath(path);
    const r = await this.api("DELETE", `/repos/${this.repo}/contents/${encPath(p)}`, { message, sha, branch: this.branch, author: commitAuthor(), committer: commitAuthor() });
    if (!r.ok) await this.fail(r, `delete ${p}`);
    return { commit: ((await r.json()) as { commit: { sha: string } }).commit.sha };
  }

  /** The commit the branch (or any ref) points at now. One small call; the answer is a bare sha. */
  async headSha(): Promise<string> {
    const r = await this.api("GET", `/repos/${this.repo}/commits/${encodeURIComponent(this.branch)}`, undefined, "application/vnd.github.sha");
    if (!r.ok) await this.fail(r, `resolve ${this.branch}`);
    const sha = (await r.text()).trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new GithubError(502, `resolve ${this.branch}: unexpected answer`);
    return sha;
  }

  /** The whole repository at one commit as a gzipped tar: one request, every file's text with it. */
  async tarball(sha: string): Promise<Buffer> {
    const r = await this.api("GET", `/repos/${this.repo}/tarball/${sha}`, undefined, "application/vnd.github+json");
    if (!r.ok) await this.fail(r, "download repository");
    return Buffer.from(await r.arrayBuffer());
  }

  /** The same tarball as a stream, read as it downloads (getSnapshot), so the archive is never held whole. */
  async tarballStream(sha: string): Promise<ReadableStream<Uint8Array>> {
    const r = await this.api("GET", `/repos/${this.repo}/tarball/${sha}`, undefined, "application/vnd.github+json");
    if (!r.ok) await this.fail(r, "download repository");
    if (!r.body) throw new GithubError(502, "download repository: GitHub sent no body");
    return r.body as ReadableStream<Uint8Array>;
  }

  /** One commit that adds or replaces files, accepted only if the branch is still at `expectedHead`: the branch update is a
   *  fast-forward or it is refused (GithubError 409/422), so two writers can never both build on the same parent. */
  async commitAtHead(expectedHead: string, files: { path: string; text: string | null }[], message: string): Promise<{ commit: string }> {
    const r = await this.commitEntries(expectedHead, files.map(f => (f.text === null ? { path: f.path, sha: null } : { path: f.path, text: f.text })), message);
    return { commit: r.commit };
  }

  /** commitAtHead for any mix of entries: text, raw bytes, an existing blob by sha (no re-upload), or null to delete.
   *  Returns the commit and the blob sha each written path now has. */
  async commitEntries(expectedHead: string, entries: CommitEntry[], message: string): Promise<{ commit: string; blobs: Record<string, string> }> {
    const post = async (url: string, body: unknown, what: string) => {
      const r = await this.api("POST", url, body);
      if (!r.ok) await this.fail(r, what);
      return (await r.json()) as Record<string, any>;
    };
    const head = (await (await this.apiOk("GET", `/repos/${this.repo}/git/commits/${expectedHead}`, "read head commit")).json()) as { tree: { sha: string } };
    const tree: { path: string; mode: string; type: string; sha: string | null }[] = [];
    const blobs: Record<string, string> = {};
    for (const f of entries) {
      const p = cleanPath(f.path);
      let sha: string | null;
      if ("sha" in f) sha = f.sha;
      else if ("bytes" in f) sha = String((await post(`/repos/${this.repo}/git/blobs`, { content: Buffer.from(f.bytes).toString("base64"), encoding: "base64" }, `store ${p}`)).sha);
      else sha = String((await post(`/repos/${this.repo}/git/blobs`, { content: f.text, encoding: "utf-8" }, `store ${p}`)).sha);
      if (sha !== null) blobs[p] = sha;
      tree.push({ path: p, mode: "100644", type: "blob", sha });
    }
    const t = await post(`/repos/${this.repo}/git/trees`, { base_tree: head.tree.sha, tree }, "build tree");
    const c = await post(`/repos/${this.repo}/git/commits`, { message, tree: t.sha, parents: [expectedHead], author: commitAuthor(), committer: commitAuthor() }, "create commit");
    const upd = await this.api("PATCH", `/repos/${this.repo}/git/refs/heads/${encPath(this.branch)}`, { sha: c.sha, force: false });
    if (!upd.ok) await this.fail(upd, `move ${this.branch}`);
    return { commit: String(c.sha), blobs };
  }

  /** One path's blob sha and size without its bytes: {kind: "file"}, {kind: "dir", entries}, or null when it does not exist. */
  async stat(path: string): Promise<{ kind: "file"; path: string; sha: string; size: number } | { kind: "dir"; path: string; entries: (DirEntry & { sha: string })[] } | null> {
    const p = cleanPath(path);
    const r = await this.api("GET", `/repos/${this.repo}/contents/${encPath(p)}?ref=${encodeURIComponent(this.branch)}`);
    if (r.status === 404) return null;
    if (!r.ok) await this.fail(r, `read ${p}`);
    const j = (await r.json()) as unknown;
    if (Array.isArray(j)) return { kind: "dir", path: p, entries: j.map((e: Record<string, unknown>) => ({ name: String(e.name), path: String(e.path), type: String(e.type), size: Number(e.size) || 0, sha: String(e.sha ?? "") })) };
    const f = j as { type: string; sha: string; size: number };
    if (f.type !== "file") return null;
    return { kind: "file", path: p, sha: f.sha, size: Number(f.size) || 0 };
  }

  /** A blob's raw bytes by sha (the git data API serves blobs up to 100 MB, where the contents API stops at 1 MB). */
  async blob(sha: string): Promise<Buffer> {
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new GithubError(400, `not a blob sha: ${sha}`);
    const r = await this.api("GET", `/repos/${this.repo}/git/blobs/${sha}`, undefined, "application/vnd.github.raw+json");
    if (!r.ok) await this.fail(r, `read blob ${sha.slice(0, 7)}`);
    return Buffer.from(await r.arrayBuffer());
  }

  /** Create one file from raw bytes as one commit (contents API). Without sha it only creates: an existing file is a 422. */
  async putBytes(path: string, bytes: Uint8Array, message: string, sha?: string): Promise<{ commit: string; sha: string }> {
    const p = cleanPath(path);
    const r = await this.api("PUT", `/repos/${this.repo}/contents/${encPath(p)}`, {
      message, content: Buffer.from(bytes).toString("base64"), branch: this.branch,
      author: commitAuthor(), committer: commitAuthor(), ...(sha ? { sha } : {}),
    });
    if (!r.ok) await this.fail(r, `write ${p}`);
    const j = (await r.json()) as { commit: { sha: string }; content: { sha: string } };
    return { commit: j.commit.sha, sha: j.content.sha };
  }

  private async apiOk(method: string, url: string, what: string): Promise<Response> {
    const r = await this.api(method, url);
    if (!r.ok) await this.fail(r, what);
    return r;
  }

  /** The committer date of a commit, as an ISO time. */
  async commitDate(sha: string): Promise<string> {
    const r = await this.apiOk("GET", `/repos/${this.repo}/commits/${encodeURIComponent(sha)}`, `read commit ${sha.slice(0, 7)}`);
    const j = (await r.json()) as { commit: { committer?: { date: string } } };
    if (!j.commit.committer?.date) throw new GithubError(502, `commit ${sha.slice(0, 7)} has no date`);
    return j.commit.committer.date;
  }

  /** Commits on the branch since a time, newest first, each with the paths it touched (one detail call per commit). */
  async changesSince(sinceIso: string, max = 60): Promise<{ sha: string; message: string; date: string; files: { path: string; status: string }[] }[]> {
    const r = await this.apiOk("GET", `/repos/${this.repo}/commits?sha=${encodeURIComponent(this.branch)}&since=${encodeURIComponent(sinceIso)}&per_page=${Math.min(max, 100)}`, "list commits");
    const list = (await r.json()) as { sha: string; parents?: unknown[]; commit: { message: string; committer?: { date: string } } }[];
    const out: { sha: string; message: string; date: string; files: { path: string; status: string }[] }[] = [];
    await Promise.all(list.slice(0, max).map(async c => {
      const d = (await (await this.apiOk("GET", `/repos/${this.repo}/commits/${c.sha}?per_page=300`, `read commit ${c.sha.slice(0, 7)}`)).json()) as { files?: { filename: string; status: string }[] };
      out.push({ sha: c.sha, message: c.commit.message.split("\n")[0], date: c.commit.committer?.date ?? "", files: (d.files ?? []).map(f => ({ path: f.filename, status: f.status })) });
    }));
    return out.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }

  /** Every file directly inside one folder, with its text, in a single GraphQL call (no call per file). Files GraphQL
   *  cannot return as text (binary, truncated) come back with text null. null when the folder does not exist. */
  async folderTexts(dir: string): Promise<{ name: string; sha: string; text: string | null }[] | null> {
    const d = cleanPath(dir);
    const [owner, name] = this.repo.split("/");
    const r = await this.api("POST", "/graphql", {
      query: "query($owner:String!,$name:String!,$expr:String!){repository(owner:$owner,name:$name){object(expression:$expr){... on Tree{entries{name type object{... on Blob{oid text isBinary isTruncated}}}}}}}",
      variables: { owner, name, expr: `${this.branch}:${d}` },
    });
    if (!r.ok) await this.fail(r, `list ${d}`);
    const j = (await r.json()) as { errors?: { message: string }[]; data?: { repository?: { object?: { entries?: { name: string; type: string; object?: { oid: string; text?: string | null; isBinary?: boolean; isTruncated?: boolean } }[] } | null } | null } };
    if (j.errors?.length) throw new GithubError(502, `list ${d}: GitHub GraphQL ${j.errors.map(e => e.message).join("; ")}`);
    const entries = j.data?.repository?.object?.entries;
    if (!entries) return null;
    return entries.filter(e => e.type === "blob" && e.object).map(e => ({
      name: e.name, sha: e.object!.oid, text: e.object!.isBinary || e.object!.isTruncated || typeof e.object!.text !== "string" ? null : e.object!.text,
    }));
  }
}
