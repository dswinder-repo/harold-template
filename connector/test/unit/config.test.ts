import { afterEach, describe, expect, it } from "vitest";
import { setTestEnv } from "./env.js";
import { FALLBACK_COMMIT_EMAIL, commitAuthor, config, repoConfig } from "../../src/config.js";
import { deploymentMode } from "../../src/appstore.js";

describe("the original (OAuth App) deployment names its repository", () => {
  afterEach(() => setTestEnv());
  it("uses HAROLD_REPO when it is set", () => {
    setTestEnv({ HAROLD_REPO: "someone/their-harold" });
    expect(deploymentMode()).toBe("oauth-app");
    expect(config().haroldRepo).toBe("someone/their-harold");
    expect(repoConfig().repo).toBe("someone/their-harold");
  });
  it("has no built-in repository: without HAROLD_REPO it fails with a clear error", () => {
    setTestEnv();
    delete process.env.HAROLD_REPO;
    expect(() => config()).toThrow("Missing environment variable HAROLD_REPO");
    expect(() => repoConfig()).toThrow("Missing environment variable HAROLD_REPO");
  });
});

describe("the commit author in the original deployment", () => {
  afterEach(() => { delete process.env.HAROLD_COMMIT_EMAIL; setTestEnv(); });
  it("uses HAROLD_COMMIT_EMAIL when it is set", () => {
    setTestEnv({ HAROLD_COMMIT_EMAIL: "owner@example.com" });
    expect(commitAuthor()).toEqual({ name: "Harold (connector)", email: "owner@example.com" });
  });
  it("falls back to a neutral no-reply address, never a person's", () => {
    setTestEnv();
    delete process.env.HAROLD_COMMIT_EMAIL;
    expect(FALLBACK_COMMIT_EMAIL).toBe("harold-connector@users.noreply.github.com");
    expect(commitAuthor().email).toBe(FALLBACK_COMMIT_EMAIL);
  });
});
