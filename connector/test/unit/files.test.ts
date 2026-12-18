// The editor's file tools: record_edit (stale sha, refusals, checks), file_download (chunks, large files, refusals),
// file_upload (chunk assembly, the 25 MiB cap, types by extension and by bytes, recipients, one commit) and file_promote
// (one commit that swaps the blob and removes the upload), plus harold_check's warning on unfinished uploads.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, NOW } from "./work-fixtures.js";
import { clearSnapshots } from "../../src/snapshot.js";
import { _resetSettingsCache } from "../../src/owner.js";
import { _resetBlobCache, CHUNK_MAX, magicMatches, uploadName } from "../../src/files.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  clearSnapshots(); _resetSettingsCache(); _resetBlobCache();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh);
  h = await connectHarold(gh); call = caller(h.client);
});
afterEach(() => { vi.useRealTimers(); });

const MiB = 1024 * 1024;
const body = (r: any): any => { const t = r.content![0].text as string; try { return JSON.parse(t); } catch { return { code: "filing", message: t }; } };
const code = (r: any) => (r.isError ? body(r).code : "ok");
const b64 = (b: Buffer) => b.toString("base64");
/** Bytes that are not text: a signature, then a repeating pattern with NUL bytes, n bytes in all. */
const bin = (sig: string | number[], n: number, seed = 7) => {
  const head = typeof sig === "string" ? Buffer.from(sig, "latin1") : Buffer.from(sig);
  const b = Buffer.alloc(Math.max(n, head.length));
  for (let i = 0; i < b.length; i++) b[i] = (i * seed + (i >> 8)) & 0xff;
  head.copy(b, 0);
  return b;
};
const PDF = (n = 4000, seed = 7) => bin("%PDF-1.7\n", n, seed);
const PNG = (n = 4000) => bin([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], n);
const DOCX = () => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), bin([0], 30), Buffer.from("[Content_Types].xml"), bin([0], 60), Buffer.from("word/document.xml"), bin([0], 400)]);
const SECRET = `ghp_${"a1B2c3D4e5".repeat(4)}`;
const uploads = () => [...gh.files.keys(), ...gh.bins.keys()].filter(p => p.startsWith("office/uploads/")).sort();
const bytesAt = (p: string) => gh.bins.get(p) ?? (gh.files.has(p) ? Buffer.from(gh.files.get(p)!, "utf8") : undefined);
const up = (args: Record<string, unknown>) => call("file_upload", { recipient: "atlas", name: "Lease.pdf", index: 0, done: true, ...args });

describe("record_edit", () => {
  const JANE = "people/Jane Doe.md";
  const open = async (p = JANE) => (await call("file_read", { path: p })).structuredContent as any;

  it("replaces an existing record at the sha it was opened at, and returns {sha, commit, warnings}", async () => {
    const f = await open();
    const text = f.text.replace(/\n*$/, "\n\nMet again in December.\n");
    const r = await call("record_edit", { path: JANE, text, sha: f.sha });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const out = r.structuredContent as any;
    expect(gh.files.get(JANE)).toBe(text);
    expect(out.sha).toBe(gh.sha(text));
    expect(typeof out.commit).toBe("string");
    expect(Array.isArray(out.warnings)).toBe(true);
    expect(gh.puts.at(-1)!.message).toBe(`desk: edit ${JANE}`);
  });

  it('refuses a stale sha with code "conflict" ("changed since you opened it") and writes nothing', async () => {
    const f = await open();
    gh.files.set(JANE, `${f.text}\nSomeone else's line.\n`);
    const before = gh.files.get(JANE), puts = gh.puts.length;
    const r = await call("record_edit", { path: JANE, text: `${f.text}\nMine.\n`, sha: f.sha });
    expect(code(r)).toBe("conflict");
    expect(body(r).message).toMatch(/changed since you opened it/);
    expect(gh.files.get(JANE)).toBe(before);
    expect(gh.puts.length).toBe(puts);
  });

  it("answers a change that lands between the read and the write with the same conflict", async () => {
    const f = await open();
    gh.conflictsToInject = 1;
    const r = await call("record_edit", { path: JANE, text: `${f.text}\nMine.\n`, sha: f.sha });
    expect(code(r)).toBe("conflict");
    expect(body(r).message).toMatch(/changed since you opened it/);
  });

  it('never creates a file: a missing record is "not_found"', async () => {
    const r = await call("record_edit", { path: "people/Nobody.md", text: "# Nobody\n", sha: "a".repeat(40) });
    expect(code(r)).toBe("not_found");
    expect(gh.files.has("people/Nobody.md")).toBe(false);
  });

  it('refuses the rules, every README, office/settings, other types and machinery with code "forbidden"', async () => {
    gh.files.set("projects/Acme/README.md", "# About\n");
    gh.files.set("office/settings.md", "x\n");
    gh.files.set("README.md", "# Harold\n");
    gh.files.set("people/Jane Doe.csv", "a,b\n");
    const paths = ["roles/chief-of-staff.md", "playbooks/morning-brief/SKILL.md", "formats/task.md", "AGENTS.md", "roles/README.md", "projects/Acme/README.md", "README.md", "office/settings", "office/settings.md", "people/Jane Doe.csv", "tools/jobs/housekeeping.json", "bin/run.md", "CLAUDE.md"];
    for (const path of paths) {
      const before = gh.files.get(path);
      const r = await call("record_edit", { path, text: "changed\n", sha: gh.sha(before ?? "") });
      expect(code(r), path).toBe("forbidden");
      expect(gh.files.get(path), path).toBe(before);
    }
  });

  it('refuses binary: an existing .txt that is not text, and text with a NUL byte, with code "forbidden"', async () => {
    gh.store("research/scan.txt", bin([0, 1, 2], 300));
    const r = await call("record_edit", { path: "research/scan.txt", text: "now text\n", sha: gh.sha(gh.bins.get("research/scan.txt")!) });
    expect(code(r)).toBe("forbidden");
    gh.files.set("research/notes.txt", "plain\n");
    const r2 = await call("record_edit", { path: "research/notes.txt", text: "a\u0000b\n", sha: gh.sha("plain\n") });
    expect(code(r2)).toBe("forbidden");
    expect(gh.files.get("research/notes.txt")).toBe("plain\n");
  });

  it("edits a .txt record", async () => {
    gh.files.set("research/notes.txt", "plain\n");
    const r = await call("record_edit", { path: "research/notes.txt", text: "plain, then more\n", sha: gh.sha("plain\n") });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect(gh.files.get("research/notes.txt")).toBe("plain, then more\n");
  });

  it("runs the secret check and the filing check", async () => {
    const f = await open();
    const s = await call("record_edit", { path: JANE, text: `${f.text}\nToken ${SECRET}\n`, sha: f.sha });
    expect(code(s)).toBe("secret");
    const t = await open("tasks/Call the bank.md");
    const bad = await call("record_edit", { path: "tasks/Call the bank.md", text: "No frontmatter, no sections.\n", sha: t.sha });
    expect(code(bad)).toBe("filing");
    expect(gh.files.get("tasks/Call the bank.md")).toBe(t.text);
  });
});

describe("file_download", () => {
  it("returns a small file in one chunk with its size, mime, sha and base64 data", async () => {
    const pdf = PDF(5000);
    gh.store("research/Loan terms.pdf", pdf);
    const r = await call("file_download", { path: "research/Loan terms.pdf" });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const out = r.structuredContent as any;
    expect(out).toMatchObject({ size: 5000, mime: "application/pdf", sha: gh.sha(pdf), offset: 0, length: 5000, done: true });
    expect(Buffer.from(out.data, "base64").equals(pdf)).toBe(true);
  });

  it("reads a file over 1 MB in 2 MiB chunks by default, through the blob API, and the chunks join back", async () => {
    const big = PDF(5 * MiB + 123);
    gh.store("research/Big.pdf", big);
    const got: Buffer[] = [];
    let offset = 0, done = false, n = 0;
    while (!done) {
      const out = (await call("file_download", { path: "research/Big.pdf", offset })).structuredContent as any;
      expect(out.length).toBe(Math.min(2 * MiB, big.length - offset));
      got.push(Buffer.from(out.data, "base64"));
      offset += out.length; done = out.done; n++;
    }
    expect(n).toBe(3);
    expect(Buffer.concat(got).equals(big)).toBe(true);
    expect(gh.calls.filter(c => c.includes("/git/blobs/")).length).toBe(1); // the blob is kept between chunks
  });

  it("takes a length up to 3 MiB and refuses more", async () => {
    gh.store("research/Big.pdf", PDF(4 * MiB));
    const ok = (await call("file_download", { path: "research/Big.pdf", length: CHUNK_MAX })).structuredContent as any;
    expect(ok.length).toBe(CHUNK_MAX);
    expect((await call("file_download", { path: "research/Big.pdf", length: CHUNK_MAX + 1 })).isError).toBe(true);
  });

  it("refuses Markdown, paths outside the folders, a missing file and an offset past the end", async () => {
    gh.store("research/a.pdf", PDF(100));
    expect(code(await call("file_download", { path: "people/Jane Doe.md" }))).toBe("invalid");
    gh.store("tools/x.pdf", PDF(100)); gh.store("x.pdf", PDF(100)); gh.store(".github/x.pdf", PDF(100));
    for (const path of ["tools/x.pdf", "x.pdf", ".github/x.pdf", "../etc/passwd"]) expect(["forbidden", "invalid"], path).toContain(code(await call("file_download", { path })));
    expect(code(await call("file_download", { path: "tools/x.pdf" }))).toBe("forbidden");
    expect(code(await call("file_download", { path: "research/none.pdf" }))).toBe("not_found");
    expect(code(await call("file_download", { path: "research/a.pdf", offset: 101 }))).toBe("invalid");
  });
});

describe("file_upload", () => {
  it("stores a one-chunk upload as the file itself, in one commit that adds it and removes the part", async () => {
    const pdf = PDF(3000);
    const r = await up({ data: b64(pdf) });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    const out = r.structuredContent as any;
    const path = "office/uploads/atlas/2026-12-17 1400 Lease.pdf";
    expect(out).toMatchObject({ path, size: 3000, sha: gh.sha(pdf) });
    expect(uploads()).toEqual([path]);
    expect(bytesAt(path)!.equals(pdf)).toBe(true);
    expect(gh.commits.at(-1)!.paths.sort()).toEqual([path, `${path}.part000`].sort());
  });

  it("assembles chunks sent across minutes into one file, in order, and removes every part in the same commit", async () => {
    const pdf = PDF(7 * MiB + 11, 13);
    const chunks = [pdf.subarray(0, 3 * MiB), pdf.subarray(3 * MiB, 6 * MiB), pdf.subarray(6 * MiB)];
    for (let i = 0; i < chunks.length; i++) {
      vi.setSystemTime(new Date(NOW.getTime() + i * 90_000));
      const r = await up({ index: i, data: b64(Buffer.from(chunks[i])), done: i === chunks.length - 1 });
      expect(r.isError, r.content?.[0]?.text).toBeFalsy();
      if (i < 2) expect(r.structuredContent).toMatchObject({ part: `office/uploads/atlas/2026-12-17 1400 Lease.pdf.part00${i}`, index: i, done: false });
    }
    const path = "office/uploads/atlas/2026-12-17 1400 Lease.pdf";
    expect(uploads()).toEqual([path]);
    expect(bytesAt(path)!.equals(pdf)).toBe(true);
    const last = gh.commits.at(-1)!;
    expect(last.paths.sort()).toEqual([path, `${path}.part000`, `${path}.part001`, `${path}.part002`].sort());
    expect(last.message).toMatch(/3 parts/);
  });

  it("refuses an upload that would pass 25 MiB, at the chunk that crosses it", async () => {
    const chunk = b64(PDF(CHUNK_MAX));
    for (let i = 0; i < 8; i++) expect(code(await up({ index: i, data: chunk, done: false })), `part ${i}`).toBe("ok");
    const r = await up({ index: 8, data: chunk, done: true });
    expect(code(r)).toBe("too_large");
    expect(uploads()).toHaveLength(8);
  });

  it("refuses a chunk over 3 MiB", async () => {
    expect(code(await up({ data: b64(PDF(CHUNK_MAX + 3)) }))).toBe("too_large");
    expect(uploads()).toEqual([]);
  });

  it("refuses bytes that do not match the extension (magic bytes), on the first chunk and on the whole file", async () => {
    const r = await up({ name: "Photo.png", data: b64(PDF(500)) });
    expect(code(r)).toBe("invalid");
    expect(body(r).message).toMatch(/not a \.png/);
    expect(uploads()).toEqual([]);
    // A .csv whose first chunk is text and whose second is not UTF-8: caught when the parts are joined; nothing is assembled.
    expect(code(await up({ name: "Rows.csv", data: b64(Buffer.from("a,b\n1,2\n")), done: false }))).toBe("ok");
    const r2 = await up({ name: "Rows.csv", index: 1, data: b64(Buffer.from([0xff, 0xfe, 0x41])), done: true });
    expect(code(r2)).toBe("invalid");
    expect(uploads().filter(p => !/\.part\d{3}$/.test(p))).toEqual([]);
  });

  it("accepts each allowed type whose bytes match", async () => {
    const ok: [string, Buffer][] = [["a.png", PNG()], ["b.docx", DOCX()], ["c.jpeg", bin([0xff, 0xd8, 0xff, 0xe0], 300)], ["d.gif", bin("GIF89a", 300)], ["e.webp", bin("RIFF\x10\x00\x00\x00WEBP", 300)],
      ["f.heic", bin("\x00\x00\x00\x18ftypheic", 300)], ["g.doc", bin([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 300)], ["h.txt", Buffer.from("plain notes\n")], ["i.md", Buffer.from("# Notes\n")]];
    for (const [name, b] of ok) {
      vi.setSystemTime(new Date(NOW.getTime() + ok.findIndex(x => x[0] === name) * 60_000));
      expect(code(await up({ name, data: b64(b) })), name).toBe("ok");
    }
    expect(magicMatches("xlsx", DOCX())).toBe(false);
    expect(magicMatches("pptx", Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("ppt/slides/slide1.xml")]))).toBe(true);
    expect(magicMatches("xls", PDF(100))).toBe(false);
  });

  it("refuses types off the allowlist and names that are paths", async () => {
    expect(code(await up({ name: "tool.exe", data: b64(bin("MZ", 200)) }))).toBe("forbidden");
    expect(code(await up({ name: "noext", data: b64(PDF(200)) }))).toBe("forbidden");
    expect(code(await up({ name: "../x.pdf", data: b64(PDF(200)) }))).toBe("forbidden");
    expect(code(await up({ name: "a/b.pdf", data: b64(PDF(200)) }))).toBe("forbidden");
    expect(uploadName("  .hidden: lease?.pdf ")).toBe("hidden lease.pdf");
    expect(uploads()).toEqual([]);
  });

  it("follows memo_send's recipient rules", async () => {
    expect(code(await up({ recipient: "../atlas", data: b64(PDF(200)) }))).toBe("forbidden");
    expect(code(await up({ recipient: "office/uploads", data: b64(PDF(200)) }))).toBe("forbidden");
    const r = await up({ recipient: "Atlas", data: b64(PDF(200)) });
    expect(code(r)).toBe("invalid");
    expect(body(r).message).toMatch(/did you mean "atlas"/);
    expect(code(await up({ recipient: "nobody", data: b64(PDF(200)) }))).toBe("invalid");
    expect(code(await up({ recipient: "chief-of-staff", data: b64(PDF(200)) }))).toBe("ok");
    expect(uploads()).toEqual(["office/uploads/chief-of-staff/2026-12-17 1400 Lease.pdf"]);
  });

  it("is create-only: parts out of order, a part sent twice and a second start in the same minute are refused", async () => {
    expect(code(await up({ index: 1, data: b64(PDF(200)), done: false }))).toBe("invalid");
    expect(code(await up({ index: 0, data: b64(PDF(200)), done: false }))).toBe("ok");
    expect(code(await up({ index: 0, data: b64(PDF(200)), done: false }))).toBe("conflict");
    expect(code(await up({ index: 1, data: b64(PDF(200, 3)), done: false }))).toBe("ok");
    expect(code(await up({ index: 1, data: b64(PDF(200, 5)), done: false }))).toBe("conflict");
    expect(code(await up({ index: 3, data: b64(PDF(200)), done: true }))).toBe("invalid");
    expect(uploads()).toHaveLength(2);
  });

  it("refuses bad base64, and a secret in a text upload before anything is written", async () => {
    expect(code(await up({ data: "not base64!" }))).toBe("invalid");
    expect(code(await up({ name: "keys.txt", data: b64(Buffer.from(`token ${SECRET}\n`)) }))).toBe("secret");
    expect(uploads()).toEqual([]);
  });

  it("builds on the new head when another commit lands while the parts are joined", async () => {
    expect(code(await up({ index: 0, data: b64(PDF(300)), done: false }))).toBe("ok");
    gh.beforeRefUpdate = () => { gh.bump(); };
    const r = await up({ index: 1, data: b64(PDF(300, 3)), done: true });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect(uploads()).toEqual(["office/uploads/atlas/2026-12-17 1400 Lease.pdf"]);
  });
});

describe("file_promote", () => {
  const STAGED = "office/uploads/atlas/2026-12-17 1400 Lease.pdf";
  const TARGET = "projects/Acme/Atlas/Lease.pdf";
  beforeEach(() => { gh.store(TARGET, PDF(800, 3)); });

  it("replaces the target with the staged blob and removes the upload, in one commit that names the old blob", async () => {
    const pdf = PDF(1200, 11), old = gh.sha(gh.bins.get(TARGET)!);
    expect(code(await up({ data: b64(pdf) }))).toBe("ok");
    const commits = gh.commits.length;
    const r = await call("file_promote", { staging_path: STAGED, target_path: TARGET });
    expect(r.isError, r.content?.[0]?.text).toBeFalsy();
    expect(r.structuredContent).toMatchObject({ old_sha: old, new_sha: gh.sha(pdf) });
    expect(bytesAt(TARGET)!.equals(pdf)).toBe(true);
    expect(uploads()).toEqual([]);
    expect(gh.commits.length).toBe(commits + 1);
    expect(gh.commits.at(-1)!.paths.sort()).toEqual([STAGED, TARGET].sort());
    expect(gh.commits.at(-1)!.message).toContain(old);
  });

  it("refuses a staging path outside office/uploads/ or a part, a missing target, another type, and targets it may not touch", async () => {
    expect(code(await up({ data: b64(PDF(500)) }))).toBe("ok");
    gh.store("research/other.pdf", PDF(300));
    gh.store("office/uploads/atlas/2026-12-17 1300 Old.pdf.part000", PDF(300));
    gh.store("office/uploads/atlas/2026-12-17 1400 Lease.png", PNG());
    const cases: [Record<string, string>, string][] = [
      [{ staging_path: "research/other.pdf", target_path: TARGET }, "forbidden"],
      [{ staging_path: "office/uploads/atlas/2026-12-17 1300 Old.pdf.part000", target_path: TARGET }, "forbidden"],
      [{ staging_path: STAGED, target_path: "projects/Acme/Atlas/Missing.pdf" }, "not_found"],
      [{ staging_path: "office/uploads/atlas/2026-12-17 1400 None.pdf", target_path: TARGET }, "not_found"],
      [{ staging_path: "office/uploads/atlas/2026-12-17 1400 Lease.png", target_path: TARGET }, "invalid"],
      [{ staging_path: STAGED, target_path: "tools/x.pdf" }, "forbidden"],
      [{ staging_path: STAGED, target_path: "office/uploads/atlas/2026-12-17 1300 Old.pdf.part000" }, "forbidden"],
    ];
    for (const [args, want] of cases) expect(code(await call("file_promote", args)), JSON.stringify(args)).toBe(want);
    expect(bytesAt(TARGET)!.equals(PDF(800, 3))).toBe(true);
  });

  it("gives a .md promotion record_edit's limits and the filing check", async () => {
    vi.setSystemTime(new Date(NOW.getTime() + 60_000));
    expect(code(await up({ name: "Role.md", data: b64(Buffer.from("# Rewritten role\n")) }))).toBe("ok");
    const md = "office/uploads/atlas/2026-12-17 1401 Role.md";
    expect(code(await call("file_promote", { staging_path: md, target_path: "roles/chief-of-staff.md" }))).toBe("forbidden");
    expect(code(await call("file_promote", { staging_path: md, target_path: "tasks/Call the bank.md" }))).toBe("filing");
    expect(gh.files.has(md)).toBe(true);
  });
});

describe("harold_check: unfinished uploads", () => {
  it("warns once per upload whose parts are more than a day old, and not about a newer one", async () => {
    gh.store("office/uploads/atlas/2026-12-15 0900 Lease.pdf.part000", PDF(100));
    gh.store("office/uploads/atlas/2026-12-15 0900 Lease.pdf.part001", PDF(100, 3));
    gh.store("office/uploads/chief-of-staff/2026-12-17 0900 Fresh.pdf.part000", PDF(100));
    const r = (await call("harold_check", {})).structuredContent as any;
    const w = r.warnings.filter((x: any) => x.check === "upload_parts");
    expect(w).toHaveLength(1);
    expect(w[0].path).toBe("office/uploads/atlas/2026-12-15 0900 Lease.pdf");
    expect(w[0].message).toMatch(/2 parts since 2026-12-15 0900 UTC/);
  });
});
