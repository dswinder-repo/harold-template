import { randomBytes } from "node:crypto";

export const OWNER = { login: "owner-login", id: 4242001 };
export const STRANGER = { login: "someone-else", id: 1234567 };

export function setTestEnv(extra: Record<string, string> = {}) {
  Object.assign(process.env, {
    TOKEN_KEY: randomBytes(32).toString("hex"),
    GITHUB_CLIENT_ID: "Iv1.testclient",
    GITHUB_CLIENT_SECRET: "test-client-secret-value",
    ALLOWED_GITHUB_LOGIN: OWNER.login,
    ALLOWED_GITHUB_ID: String(OWNER.id),
    ALLOWED_REDIRECT_HOSTS: "claude.ai,claude.com",
    HAROLD_REPO: "owner-login/harold",
    HAROLD_BRANCH: "main",
    PUBLIC_BASE_URL: "https://harold-connector.example.com",
    ...extra,
  });
}
