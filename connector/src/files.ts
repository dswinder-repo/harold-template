// The editor's file tools: record_edit (replace one text record, checked like file_write), file_download (any non-Markdown
// file in chunks, up to 100 MB), file_upload (a file in chunks into office/uploads/<recipient>/, assembled in one commit)
// and file_promote (a staged upload replaces an existing file, in one commit). Uploads are create-only and typed: the
// extension must be on the allowlist and the bytes must look like that type.

import { GithubError, type HaroldRepo } from "./github.js";
import { checkInbox, isoMinute } from "./mail.js";
import { runFilingChecks, refusalMessage } from "./filing.js";
import { secretScan } from "./text.js";
import { FileToolError, MAX_WRITE_BYTES, safePath, writablePath } from "./toolkit.js";

const MiB = 1024 * 1024;
export const UPLOADS_DIR = "office/uploads";
export const CHUNK_DEFAULT = 2 * MiB;
/** 3 MiB of bytes is 4 MiB of base64: a chunk stays under the 4.5 MB a Vercel function may answer or accept. */
export const CHUNK_MAX = 3 * MiB;
export const UPLOAD_MAX = 25 * MiB;
export const DOWNLOAD_MAX = 100 * MiB;
export const PART_MAX = 999;
export const PART_AGE_HOURS = 24;

/** What may be uploaded, by extension. jpeg is read as jpg. */
export const UPLOAD_TYPES = ["docx", "xlsx", "pptx", "doc", "xls", "ppt", "pdf", "png", "jpg", "gif", "webp", "heic", "csv", "txt", "md"] as const;
const TEXT_TYPES = new Set(["csv", "txt", "md"]);

const MIME: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", heic: "image/heic", svg: "image/svg+xml",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  doc: "application/msword", xls: "application/vnd.ms-excel", ppt: "application/vnd.ms-powerpoint",
  csv: "text/csv", txt: "text/plain", md: "text/markdown", json: "application/json", html: "text/html", zip: "application/zip",
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", mp4: "video/mp4", mov: "video/quicktime",
};

/** A path's extension, lowercased, with jpeg read as jpg. "" when it has none. */
export function extOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1), i = name.lastIndexOf(".");
  const e = i > 0 ? name.slice(i + 1).toLowerCase() : "";
  return e === "jpeg" ? "jpg" : e;
}
export const mimeOf = (path: string) => MIME[extOf(path)] ?? "application/octet-stream";

const startsWith = (b: Uint8Array, sig: number[], at = 0) => b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);
const ascii = (b: Uint8Array, from: number, to: number) => Buffer.from(b.subarray(from, to)).toString("latin1");
const ZIP = [0x50, 0x4b, 0x03, 0x04], OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
/** An Office Open XML file is a zip whose entry names (stored uncompressed in each local header) include its part folder. */
const ooxml = (b: Uint8Array, folder: string) => startsWith(b, ZIP) && Buffer.from(b).includes(`${folder}/`, 0, "latin1");

/** Whether the bytes look like the type the extension names (the file's signature, not only its name). */
export function magicMatches(ext: string, b: Uint8Array): boolean {
  switch (ext) {
    case "pdf": return ascii(b, 0, 5) === "%PDF-";
    case "png": return startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg": return startsWith(b, [0xff, 0xd8, 0xff]);
    case "gif": return ["GIF87a", "GIF89a"].includes(ascii(b, 0, 6));
    case "webp": return ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP";
    case "heic": return ascii(b, 4, 8) === "ftyp" && ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(ascii(b, 8, 12));
    case "docx": return ooxml(b, "word");
    case "xlsx": return ooxml(b, "xl");
    case "pptx": return ooxml(b, "ppt");
    case "doc": case "xls": case "ppt": return startsWith(b, OLE);
    case "csv": case "txt": case "md": return utf8(b) !== null;
    default: return false;
  }
}

/** The text when the bytes are valid UTF-8 with no NUL byte, else null. */
export function utf8(b: Uint8Array): string | null {
  if (b.includes(0)) return null;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return null; }
}

/** A file name safe for office/uploads/: no path separators, reserved or control characters, no leading dot; spaces collapsed;
 *  at most 120 characters with the extension kept. "" when nothing usable is left. */
export function uploadName(raw: string): string {
  const t = raw.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\\/:*?"<>|#[\]^`{}]/g, " ").replace(/\s+/g, " ").trim().replace(/^[.\s-]+/, "").replace(/[.\s]+$/, "");
  const i = t.lastIndexOf(".");
  if (i <= 0) return t;
  const base = t.slice(0, i).trim(), ext = t.slice(i);
  if ([...base].length + ext.length <= 120) return `${base}${ext}`;
  return `${[...base].slice(0, 120 - ext.length).join("").trim()}${ext}`;
}

/** The "YYYY-MM-DD HHmm" stamp file names in office/ use, in UTC (as memos). */
export const stampOf = (d: Date) => { const s = isoMinute(d); return `${s.slice(0, 10)} ${s.slice(11, 13)}${s.slice(14, 16)}`; };
const PART_RE = /^(\d{4}-\d{2}-\d{2} \d{4}) (.+)\.part(\d{3})$/;
const pad3 = (n: number) => String(n).padStart(3, "0");
const stampTime = (s: string) => Date.parse(`${s.slice(0, 10)}T${s.slice(11, 13)}:${s.slice(13, 15)}:00Z`);

// ───────────── record_edit ─────────────

/** Records the editor may not touch: the rules (roles, playbooks, formats, AGENTS.md), every README.md, and office/settings. */
const EDIT_FORBIDDEN = /^(roles|playbooks|formats)\/|^AGENTS\.md$|(^|\/)README\.md$|^office\/settings/i;

/** The path record_edit (and file_promote over a text record) accepts, or refused with code "forbidden". */
export function editablePath(raw: string): string {
  const p = writablePath(raw);
  if (EDIT_FORBIDDEN.test(p)) throw new FileToolError("forbidden", `${p} is one of Harold's rules or settings (roles/, playbooks/, formats/, AGENTS.md, README.md, office/settings): it is not changed from the editor`);
  if (!["md", "txt"].includes(extOf(p))) throw new FileToolError("forbidden", `${p}: only .md and .txt records are edited as text; use file_upload and file_promote for other files`);
  return p;
}

async function checkText(repo: HaroldRepo, path: string, text: string, message: string): Promise<string[]> {
  const hit = secretScan(text);
  if (hit) throw new FileToolError("secret", `Refused: the content looks like it contains a secret (pattern ${hit}). Secrets never go into the knowledge base; remove it and try again.`);
  const filing = await runFilingChecks(repo, { path, text, message }, { uniqueTaskId: true });
  if (filing.blocks.length) {
    throw new FileToolError("filing", refusalMessage(path, filing.blocks), {
      problems: filing.blocks.map(b => ({ check: b.check, message: b.message })),
      warnings: filing.warnings.map(w => w.message),
    });
  }
  return filing.warnings.map(w => w.message);
}

const STALE = (p: string) => new FileToolError("conflict", `${p} changed since you opened it: reload it, re-apply your edit and save again`);

/** Replace one existing .md or .txt record, only if it is still at `sha`. Same checks as file_write. */
export async function recordEdit(repo: HaroldRepo, input: { path: string; text: string; sha: string }): Promise<{ sha: string; commit: string; warnings: string[] }> {
  const p = editablePath(input.path);
  const sha = input.sha.trim();
  if (!sha) throw new FileToolError("invalid", "sha is required: the sha the record was opened at");
  if (Buffer.byteLength(input.text, "utf8") > MAX_WRITE_BYTES) throw new FileToolError("too_large", `File is over ${MAX_WRITE_BYTES} bytes`);
  if (input.text.includes("\u0000")) throw new FileToolError("forbidden", `${p}: the text contains a NUL byte; binary content is not edited as text`);
  const cur = await repo.get(p);
  if (!cur) throw new FileToolError("not_found", `${p} does not exist: record_edit only replaces an existing record`);
  if (cur.kind === "dir") throw new FileToolError("invalid", `${p} is a folder`);
  if (cur.kind === "binary") throw new FileToolError("forbidden", `${p} is not a text file`);
  if (cur.sha !== sha) throw STALE(p);
  const message = `desk: edit ${p}`;
  const warnings = await checkText(repo, p, input.text, message);
  try {
    const r = await repo.put(p, input.text, message, sha);
    return { sha: r.sha, commit: r.commit, warnings };
  } catch (e) {
    if (e instanceof GithubError && [404, 409, 422].includes(e.status)) throw STALE(p);
    throw e;
  }
}

// ───────────── file_download ─────────────

let lastBlob: { key: string; bytes: Buffer } | null = null;
/** The bytes of the blob a chunked download is reading, kept for the next chunk (one blob, at most 30 MiB). */
async function blobBytes(repo: HaroldRepo, sha: string): Promise<Buffer> {
  const key = `${repo.repo}@${sha}`;
  if (lastBlob?.key === key) return lastBlob.bytes;
  const bytes = await repo.blob(sha);
  lastBlob = bytes.length <= 30 * MiB ? { key, bytes } : null;
  return bytes;
}
export const _resetBlobCache = () => { lastBlob = null; };

/** One chunk of a non-Markdown file in the allowed folders, as base64. */
export async function fileDownload(repo: HaroldRepo, input: { path: string; offset?: number; length?: number }) {
  const p = writablePath(input.path);
  if (extOf(p) === "md") throw new FileToolError("invalid", `${p} is a Markdown record: read it with file_read`);
  const offset = input.offset ?? 0, length = input.length ?? CHUNK_DEFAULT;
  if (!Number.isInteger(offset) || offset < 0) throw new FileToolError("invalid", "offset must be a whole number of bytes, 0 or more");
  if (!Number.isInteger(length) || length < 1 || length > CHUNK_MAX) throw new FileToolError("invalid", `length must be 1 to ${CHUNK_MAX} bytes (default ${CHUNK_DEFAULT})`);
  const st = await repo.stat(p);
  if (!st) throw new FileToolError("not_found", `${p} does not exist`);
  if (st.kind === "dir") throw new FileToolError("invalid", `${p} is a folder: use file_list`);
  if (st.size > DOWNLOAD_MAX) throw new FileToolError("too_large", `${p} is ${st.size} bytes, over the ${DOWNLOAD_MAX}-byte download limit`);
  if (offset > st.size) throw new FileToolError("invalid", `offset ${offset} is past the end of ${p} (${st.size} bytes)`);
  const bytes = await blobBytes(repo, st.sha);
  const chunk = bytes.subarray(offset, Math.min(offset + length, bytes.length));
  return { size: bytes.length, mime: mimeOf(p), sha: st.sha, offset, length: chunk.length, data: Buffer.from(chunk).toString("base64"), done: offset + chunk.length >= bytes.length };
}

// ───────────── file_upload ─────────────

export interface UploadInput { recipient: string; name: string; index: number; data: string; done: boolean }

function decodeChunk(data: string): Buffer {
  const s = data.replace(/\s+/g, "");
  if (!s || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new FileToolError("invalid", "data must be non-empty standard base64");
  const b = Buffer.from(s, "base64");
  if (b.length > CHUNK_MAX) throw new FileToolError("too_large", `a chunk is at most ${CHUNK_MAX} bytes (${b.length} given): send smaller chunks`);
  return b;
}

/** Store one chunk as <stamp> <name>.partNNN (create-only); with done, join the parts, check the whole file and replace the
 *  parts with it in one commit. Chunk 0 starts an upload stamped now; later chunks join the newest upload of that name
 *  that has every earlier part. */
export async function fileUpload(repo: HaroldRepo, input: UploadInput, now: Date = new Date()) {
  const recipient = await checkInbox(repo, input.recipient, "recipient");
  if (/[/\\]|\.\./.test(input.name)) throw new FileToolError("forbidden", `"${input.name}" is a path: name is a file name only`);
  const name = uploadName(input.name);
  if (!name) throw new FileToolError("invalid", "the name is empty once characters that cannot go in a file name are removed");
  const ext = extOf(name);
  if (!(UPLOAD_TYPES as readonly string[]).includes(ext)) throw new FileToolError("forbidden", `${name}: .${ext || "(none)"} files cannot be uploaded. Allowed: ${UPLOAD_TYPES.join(", ")}`);
  if (!Number.isInteger(input.index) || input.index < 0 || input.index > PART_MAX) throw new FileToolError("invalid", `index must be 0 to ${PART_MAX}`);
  const index = input.index, chunk = decodeChunk(input.data), text = TEXT_TYPES.has(ext);
  // A text type is checked as UTF-8 once whole (a chunk may end inside a character); its first chunk only must not be binary.
  if (index === 0 && !(text ? !chunk.includes(0) : magicMatches(ext, chunk))) throw new FileToolError("invalid", `${name}: the content is not a .${ext} file (its first bytes do not match the type)`);
  if (text) {
    const hit = secretScan(chunk.toString("utf8"));
    if (hit) throw new FileToolError("secret", `Refused: the upload looks like it contains a secret (pattern ${hit}). Uploads are committed to git; leave credentials out.`);
  }

  const dir = `${UPLOADS_DIR}/${recipient}`;
  const listing = await repo.stat(dir);
  const entries = listing?.kind === "dir" ? listing.entries.filter(e => e.type === "file") : [];
  const parts = new Map<string, Map<number, { path: string; sha: string; size: number }>>();
  for (const e of entries) {
    const m = PART_RE.exec(e.name);
    if (!m || m[2] !== name) continue;
    const g = parts.get(m[1]) ?? parts.set(m[1], new Map()).get(m[1])!;
    g.set(Number(m[3]), { path: e.path, sha: e.sha, size: e.size });
  }
  let stamp: string;
  if (index === 0) {
    stamp = stampOf(now);
    if (parts.has(stamp) || entries.some(e => e.name === `${stamp} ${name}`)) throw new FileToolError("conflict", `an upload of ${name} for ${recipient} already started this minute (${stamp}): finish that one, or start again in a minute`);
  } else {
    const ok = [...parts.entries()].filter(([, g]) => Array.from({ length: index }, (_, i) => i).every(i => g.has(i))).map(([s]) => s).sort();
    if (!ok.length) throw new FileToolError("invalid", `part ${index - 1} of ${name} for ${recipient} has not been uploaded: send the parts in order, starting at index 0`);
    stamp = ok[ok.length - 1];
  }
  const group = parts.get(stamp) ?? new Map();
  if (group.has(index)) throw new FileToolError("conflict", `part ${index} of ${stamp} ${name} is already uploaded: parts are never replaced`);
  const before = [...group.entries()].filter(([i]) => i < index).reduce((n, [, x]) => n + x.size, 0);
  if (before + chunk.length > UPLOAD_MAX) throw new FileToolError("too_large", `${name} would be over ${UPLOAD_MAX} bytes (25 MiB): uploads stop there`);

  const partPath = `${dir}/${stamp} ${name}.part${pad3(index)}`;
  let partSha: string;
  try { partSha = (await repo.putBytes(partPath, chunk, `upload: ${name} for ${recipient}, part ${index}`)).sha; }
  catch (e) {
    if (e instanceof GithubError && (e.status === 409 || e.status === 422)) throw new FileToolError("conflict", `part ${index} of ${stamp} ${name} already exists: parts are never replaced`);
    throw e;
  }
  if (!input.done) return { part: partPath, index, bytes: chunk.length, received: before + chunk.length, done: false };

  // done: every part 0..index, in order, joined
  group.set(index, { path: partPath, sha: partSha, size: chunk.length });
  const all = Array.from({ length: index + 1 }, (_, i) => group.get(i));
  if (all.some(x => !x)) throw new FileToolError("invalid", `${name}: a part is missing; send the parts in order, starting at index 0`);
  const bufs = await Promise.all(all.map((x, i) => (i === index ? Promise.resolve(chunk) : repo.blob(x!.sha))));
  const whole = Buffer.concat(bufs);
  if (whole.length > UPLOAD_MAX) throw new FileToolError("too_large", `${name} is ${whole.length} bytes, over ${UPLOAD_MAX} (25 MiB)`);
  if (!magicMatches(ext, whole)) throw new FileToolError("invalid", `${name}: the content is not a .${ext} file (its bytes do not match the type)`);
  if (text) {
    const hit = secretScan(whole.toString("utf8"));
    if (hit) throw new FileToolError("secret", `Refused: the upload looks like it contains a secret (pattern ${hit}). Remove the parts with file_remove and upload it again without the credential.`);
  }
  const path = `${dir}/${stamp} ${name}`;
  const message = `upload: ${name} for ${recipient} (${whole.length} bytes, ${all.length} part${all.length === 1 ? "" : "s"})`;
  for (let tries = 0; ; tries++) {
    const head = await repo.headSha();
    const there = await repo.withBranch(head).stat(path);
    if (there) throw new FileToolError("conflict", `${path} already exists: uploads never replace a file`);
    try {
      const r = await repo.commitEntries(head, [{ path, bytes: whole }, ...all.map(x => ({ path: x!.path, sha: null }))], message);
      return { path, size: whole.length, sha: r.blobs[path], commit: r.commit };
    } catch (e) {
      // Someone else committed between reading the head and moving the branch: build on the new head.
      if (e instanceof GithubError && (e.status === 409 || e.status === 422) && tries < 2) continue;
      throw e;
    }
  }
}

// ───────────── file_promote ─────────────

/** A staged upload replaces an existing file of the same type, in one commit that also removes the staged file. */
export async function filePromote(repo: HaroldRepo, input: { staging_path: string; target_path: string }) {
  const staging = safePath(input.staging_path, "staging_path");
  if (!staging.startsWith(`${UPLOADS_DIR}/`) || PART_RE.test(staging.slice(staging.lastIndexOf("/") + 1))) throw new FileToolError("forbidden", `staging_path must be a finished upload under ${UPLOADS_DIR}/ (${staging} is not)`);
  const target = writablePath(input.target_path);
  if (target.startsWith(`${UPLOADS_DIR}/`)) throw new FileToolError("forbidden", `target_path must be a record outside ${UPLOADS_DIR}/`);
  const ext = extOf(target);
  if (ext !== extOf(staging)) throw new FileToolError("invalid", `${staging} and ${target} are different types (.${extOf(staging) || "?"} and .${ext || "?"}): a promotion keeps the type`);
  if (!(UPLOAD_TYPES as readonly string[]).includes(ext)) throw new FileToolError("forbidden", `.${ext || "(none)"} files are not promoted. Allowed: ${UPLOAD_TYPES.join(", ")}`);
  if (ext === "md" || ext === "txt") editablePath(target);

  for (let tries = 0; ; tries++) {
    const head = await repo.headSha();
    const at = repo.withBranch(head);
    const [st, tg] = await Promise.all([at.stat(staging), at.stat(target)]);
    if (!st || st.kind !== "file") throw new FileToolError("not_found", `${staging} does not exist`);
    if (!tg || tg.kind !== "file") throw new FileToolError("not_found", `${target} does not exist: file_promote only replaces an existing file`);
    if (st.size > UPLOAD_MAX) throw new FileToolError("too_large", `${staging} is over ${UPLOAD_MAX} bytes`);
    const bytes = await repo.blob(st.sha);
    if (!magicMatches(ext, bytes)) throw new FileToolError("invalid", `${staging}: the content is not a .${ext} file`);
    if (TEXT_TYPES.has(ext)) {
      const text = utf8(bytes)!;
      if (ext === "csv") { const hit = secretScan(text); if (hit) throw new FileToolError("secret", `Refused: ${staging} looks like it contains a secret (pattern ${hit}).`); }
      else await checkText(at, target, text, `promote: ${target}`);
    }
    const message = `promote: ${target} from ${staging} (replaces blob ${tg.sha})`;
    try {
      const r = await repo.commitEntries(head, [{ path: target, sha: st.sha }, { path: staging, sha: null }], message);
      return { commit: r.commit, old_sha: tg.sha, new_sha: st.sha };
    } catch (e) {
      if (e instanceof GithubError && (e.status === 409 || e.status === 422) && tries < 2) continue;
      throw e;
    }
  }
}

// ───────────── harold_check: unfinished uploads ─────────────

/** Uploads whose parts have sat in office/uploads/ for more than a day (one line per upload, not per part). */
export async function staleParts(repo: HaroldRepo, now: Date): Promise<{ path: string; message: string }[]> {
  const root = await repo.stat(UPLOADS_DIR);
  if (root?.kind !== "dir") return [];
  const out: { path: string; message: string }[] = [];
  for (const d of root.entries.filter(e => e.type === "dir").sort((a, b) => a.path.localeCompare(b.path))) {
    const l = await repo.stat(d.path);
    if (l?.kind !== "dir") continue;
    const groups = new Map<string, number>();
    for (const e of l.entries) { const m = PART_RE.exec(e.name); if (m) groups.set(`${m[1]} ${m[2]}`, (groups.get(`${m[1]} ${m[2]}`) ?? 0) + 1); }
    for (const [g, n] of [...groups].sort()) {
      const t = stampTime(g.slice(0, 15));
      if (isNaN(t) || now.getTime() - t <= PART_AGE_HOURS * 3600_000) continue;
      out.push({ path: `${d.path}/${g}`, message: `${d.path}/${g}: an upload that never finished (${n} part${n === 1 ? "" : "s"} since ${g.slice(0, 15)} UTC): finish it, or remove its .part files` });
    }
  }
  return out;
}
