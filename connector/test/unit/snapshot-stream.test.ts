// The streamed snapshot: gunzip and untar while the tarball downloads, dropping the bodies of files that are not kept.
// It must give exactly the files the buffered reader gives, whatever the chunk sizes, and a download that breaks or
// ends early must fail the snapshot (never cache half a repository).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gzipSync, gunzipSync } from "node:zlib";
import { FakeGithub, tarballOf } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { caller, connectHarold, type Harness } from "./harold-fixtures.js";
import { seedWork, seedOffice, NOW } from "./work-fixtures.js";
import { clearSnapshots, filesFromStream, filesFromTarball } from "../../src/snapshot.js";
import { _resetSettingsCache } from "../../src/owner.js";

/** An office with everything the reader must tell apart: the 200-task fixture, long paths (pax), binaries of every size,
 *  a Markdown file with a NUL byte, an empty file and a file over the size limit. */
function office(): Map<string, string | Buffer> {
  const gh = new FakeGithub(); seedWork(gh); seedOffice(gh);
  const m = new Map<string, string | Buffer>(gh.files);
  const filler = (n: number, seed: number) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * seed + (i >> 7)) & 0xff; return b; };
  m.set(`projects/North/North 1/${"a very long folder name ".repeat(5).trim()}/Deeply filed note.md`, "# Deep\n\nLong path, read through a pax record.\n");
  m.set("projects/North/North 1/assets/Deck.pdf", Buffer.concat([Buffer.from("%PDF-1.7\n"), filler(700_000, 7)]));
  m.set("projects/North/North 1/assets/logo.png", filler(5_000, 13));
  m.set("projects/North/North 1/assets/tiny.bin", filler(3, 3));
  m.set("research/Binary note.md", Buffer.concat([Buffer.from("# Not text\n"), Buffer.from([0, 1, 2]), Buffer.from("\n")]));
  m.set("research/Empty.md", "");
  m.set("research/Huge.md", `# Huge\n\n${"word ".repeat(320_000)}\n`);
  return m;
}

/** A body that arrives in chunks of the given sizes, cycling. */
async function* chunked(buf: Buffer, sizes: number[]): AsyncGenerator<Uint8Array> {
  for (let off = 0, i = 0; off < buf.length; i++) { const n = sizes[i % sizes.length]; yield buf.subarray(off, off + n); off += n; }
}

describe("filesFromStream", () => {
  const gz = tarballOf(office());
  const buffered = filesFromTarball(gz);

  it("keeps exactly what the buffered reader keeps, at any chunk size", async () => {
    expect(buffered.files.size).toBeGreaterThan(230);
    expect(buffered.files.has("research/Huge.md")).toBe(false);
    expect(buffered.files.has("research/Binary note.md")).toBe(false);
    expect(buffered.files.get("research/Empty.md")).toBe("");
    expect([...buffered.files.keys()].some(p => p.includes("a very long folder name"))).toBe(true);
    for (const sizes of [[gz.length], [1], [7, 511, 513], [512], [64 * 1024], [3, 1024 * 1024]]) {
      const s = await filesFromStream(chunked(gz, sizes));
      expect(s.bytes, String(sizes)).toBe(buffered.bytes);
      expect([...s.files], String(sizes)).toEqual([...buffered.files]);
    }
  });

  it("reads a web stream (a fetch body) the same way", async () => {
    const s = await filesFromStream(new Response(new Uint8Array(gz)).body!);
    expect([...s.files]).toEqual([...buffered.files]);
  });

  it("fails when the download breaks partway, when the gzip ends early, and when the archive is cut inside a file", async () => {
    const broken = async function* () { yield gz.subarray(0, 40_000); throw new TypeError("terminated"); };
    await expect(filesFromStream(broken())).rejects.toThrow(/terminated/);
    await expect(filesFromStream(chunked(gz.subarray(0, Math.floor(gz.length / 2)), [4096]))).rejects.toThrow(/unexpected end of file/i);
    const tar = gunzipSync(gz);
    await expect(filesFromStream(chunked(gzipSync(tar.subarray(0, 512 * 3 + 100)), [100]))).rejects.toThrow(/ended in the middle of a file/);
  });
});

describe("getSnapshot over a stream", () => {
  let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
  beforeEach(async () => {
    setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
    clearSnapshots(); _resetSettingsCache();
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    gh = new FakeGithub(); gh.users.set("tok-owner", OWNER); seedWork(gh); seedOffice(gh);
    gh.store("projects/North/North 1/assets/Deck.pdf", Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(300_000, 7)]));
    h = await connectHarold(gh); call = caller(h.client);
  });
  afterEach(() => { vi.useRealTimers(); });

  it("gives the same desk and task list as the buffered snapshot would", async () => {
    const d = (await call("desk_snapshot", {})).structuredContent as any;
    const files = filesFromTarball(tarballOf(new Map<string, string | Buffer>([...gh.files, ...gh.bins]))).files;
    const { deskSnapshot } = await import("../../src/desk-snapshot.js");
    expect({ ...d, as_of: undefined }).toEqual({ ...deskSnapshot(files, d.today), as_of: undefined });
  });

  it("does not cache a snapshot whose download broke: the call fails, and the next one downloads again and succeeds", async () => {
    gh.tarballFailAfter = 20_000;
    const r = await call("desk_snapshot", {});
    expect(r.isError).toBe(true);
    expect(r.content?.[0]?.text).toMatch(/terminated/);
    const again = await call("desk_snapshot", {});
    expect(again.isError, again.content?.[0]?.text).toBeFalsy();
    expect(gh.tarballs).toBe(2);
  });
});
