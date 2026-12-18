// The original deployment (OAuth App mode) on its owner's own records: the About Me opening line names the owner and
// office/settings names the time zone (HAROLD_OPERATOR is not set). The connector's texts are written about "the owner";
// this proves that deployment still addresses its owner by name, in their time zone, with no name in the code.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGithub } from "./fakes.js";
import { OWNER, setTestEnv } from "./env.js";
import { ABOUT_ME, SETTINGS, caller, connectHarold, seedHarold, type Harness } from "./harold-fixtures.js";
import { deploymentMode } from "../../src/appstore.js";
import { _resetSettingsCache, ownerName, waitingOnNames, withAboutMe } from "../../src/owner.js";
import { parseSettings } from "../../src/cards.js";

let gh: FakeGithub, h: Harness, call: ReturnType<typeof caller>;
beforeEach(async () => {
  setTestEnv({ HAROLD_CARDS_BRANCH: "main" });
  delete process.env.HAROLD_OWNER_NAME;
  _resetSettingsCache();
  gh = new FakeGithub();
  gh.users.set("tok-owner", OWNER);
  seedHarold(gh);
  h = await connectHarold(gh);
  call = caller(h.client);
});

describe("the original deployment on its owner's own records", () => {
  it("is OAuth App mode, and its records name the owner only in the About Me page", () => {
    expect(deploymentMode()).toBe("oauth-app");
    const s = withAboutMe(parseSettings(SETTINGS), ABOUT_ME);
    expect(s.HAROLD_OPERATOR).toBeUndefined();
    expect(ownerName(s)).toBe("Jordan");
    expect(waitingOnNames(s)).toContain("Jordan");
  });

  it("server instructions address the owner by name", () => {
    const text = h.client.getInstructions()!;
    expect(text.startsWith("This is Harold: Jordan's second brain")).toBe(true);
    expect(text).toContain("- Tell Jordan in one plain line what you saved");
    expect(text).not.toMatch(/the owner/);
  });

  it("the start pack names the owner and states now in their time zone", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-17T14:00:00Z") });
    const text = (await call("harold_start_here")).content![0].text;
    vi.useRealTimers();
    expect(text).toContain("**Harold**, Jordan's second brain");
    expect(text).toContain("**Now: Thursday, December 17, 2026, 9:00 AM EST (America/New_York).**");
    expect(text).not.toContain("is UTC");
  });

  it("tool descriptions name the owner once the records have been read", async () => {
    await call("harold_start_here");
    const tools = (await h.client.listTools()).tools;
    expect(tools.find(t => t.name === "harold_start_here")!.description).toMatch(/It loads who Jordan is, their projects/);
    expect(tools.find(t => t.name === "task_create")!.description).toMatch(/something Jordan must do/);
  });

  it("harold_status sends only the owner-neutral field names, in this mode too", async () => {
    const a = (await call("harold_status", { sections: ["alerts"] })).structuredContent!.alerts;
    expect(Object.keys(a.counts)).toContain("waiting_on_owner");
    expect(Object.keys(a.groups)).toContain("decisions_waiting_on_owner");
    expect(JSON.stringify(a)).not.toMatch(/waiting_on_(?!owner)/);
  });

  it("without a time zone in office/settings, dates are UTC and the start pack says so", async () => {
    gh.files.set("office/settings", "# no zone set\n");
    _resetSettingsCache();
    const text = (await call("harold_start_here")).content![0].text;
    expect(text).toContain("(UTC).**");
    expect(text).toContain("so this is UTC");
  });
});
