// Release guard: the connector never ships pointing at the setup page's preview deployment. One temporary commit on the
// starter's setup-flow branch (made for the end-to-end test of setup) adds exactly the two lines below; they are allowed
// while that commit stands, and nothing else may name the preview. After the test, `git revert` that commit.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const PREVIEW = "harold-setup-preview";
const TEMP_LINES = [
  'export const DEFAULT_RETURN = "https://harold-setup-preview.vercel.app/setup/";',
  'const ok = (u.protocol === "https:" && (host === "harold.works" || host === "www.harold.works" || host === "harold-setup-preview.vercel.app" || extra.includes(host)))',
];

function files(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n.startsWith(".")) continue;
    const p = join(dir, n);
    statSync(p).isDirectory() ? files(p, out) : out.push(p);
  }
  return out;
}

describe("release guard", () => {
  it("returns to harold.works after setup, unless the temporary end-to-end test line is in place", async () => {
    const { DEFAULT_RETURN } = await import("../../src/setup.js");
    expect(["https://harold.works/setup/", "https://harold-setup-preview.vercel.app/setup/"]).toContain(DEFAULT_RETURN);
  });

  it("names the setup preview only in the temporary end-to-end test lines", () => {
    const root = join(import.meta.dirname, "../..");
    const stray: string[] = [];
    for (const f of files(join(root, "src")).concat(files(join(root, "scripts")))) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        if (line.includes(PREVIEW) && !TEMP_LINES.includes(line.trim())) stray.push(`${f}:${i + 1}`);
      });
    }
    expect(stray).toEqual([]);
  });
});
