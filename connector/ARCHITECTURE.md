# Architecture: The Two Sign-In Modes

The connector is one Hono app (`server.ts`, `src/app.ts`) that serves MCP at `/mcp`, a small OAuth 2.1 server in front of it, and, in GitHub App mode, a first-run setup page at `/`. There is no database. Client registrations, codes, access and refresh tokens and personal access tokens are AES-256-GCM sealed blobs (`src/crypto.ts`), sealed with one key, the TOKEN_KEY. Every read and write goes to one GitHub repository, the owner's Harold, through the GitHub API (`src/github.ts`).

`src/appstore.ts` picks the mode: OAuth App mode when `GITHUB_CLIENT_ID` is set, GitHub App mode otherwise; `HAROLD_MODE` overrides.

## GitHub App Mode (Every New Deployment)

This is the only path for new users: the Deploy button on harold.works.

- **Setup.** Vercel copies the starter into a private repository and deploys `connector/` from it with a private Blob store. The setup page (`src/setup.ts`) has the owner create a GitHub App from a manifest (`src/ghapp.ts`) and install it on that one repository. The app's credentials and a freshly generated TOKEN_KEY are stored in the Blob store, first write wins. Nothing secret is typed, committed or logged.
- **Who may sign in.** Only the GitHub account that owns the repository (`VERCEL_GIT_REPO_OWNER`, checked again when the app is claimed).
- **What the connector can reach.** The Harold repository alone, with `contents: write` and `metadata: read`, through short-lived installation tokens (about an hour, minted on demand and shared by calls made at the same moment). The user's GitHub token from sign-in is used once to learn who signed in, then revoked.

## OAuth App Mode (Legacy)

Kept for the original deployment, which runs on it; not documented for new users.

- **Setup.** An OAuth App and environment variables: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `TOKEN_KEY`, `ALLOWED_GITHUB_LOGIN`, `ALLOWED_GITHUB_ID`, `HAROLD_REPO` (required), `PUBLIC_BASE_URL`, and optionally `HAROLD_BRANCH`, `HAROLD_CARDS_BRANCH` and `HAROLD_COMMIT_EMAIL`.
- **Who may sign in.** The one account named by `ALLOWED_GITHUB_LOGIN` and `ALLOWED_GITHUB_ID`.
- **What the connector can reach.** It acts with the signed-in user's GitHub token, and an OAuth App can only ask for the `repo` scope, which reaches every repository that account can. The connector itself only touches `HAROLD_REPO`, but a leaked token is broader than in GitHub App mode.

## Tokens and Their Lifetimes (Both Modes)

| Token | Lifetime |
|-------|----------|
| Access token | 24 hours |
| Refresh token | 90 days, rotated on use |
| Personal access token (`npm run token`) | Up to 365 days |

## Revoking Access

- **Everything at once, either mode: rotate the TOKEN_KEY.** Generate a new key (`openssl rand -hex 32`), set it as `TOKEN_KEY` in the Vercel project's environment, and redeploy. Every client is signed out and every personal access token stops working. In OAuth App mode `TOKEN_KEY` is already an environment variable. In GitHub App mode, setting it overrides the key setup stored; keep it set from then on.
- **One personal access token:** add its id to `REVOKED_TOKEN_IDS` (comma-separated) and redeploy.
- **GitHub's side:**
  - In GitHub App mode, uninstall or suspend the app (GitHub → Settings → Applications → Installed GitHub Apps). Nothing can then reach the repository until it is installed again.
  - In OAuth App mode, revoke the app's grant (GitHub → Settings → Applications → Authorized OAuth Apps).

## Whose Harold It Is

The connector's own texts are written about "the owner" and are the same in both modes. The owner's name comes from `HAROLD_OPERATOR` in `office/settings`, else the `HAROLD_OWNER_NAME` environment variable, else the About Me page's opening line ("_Who <name> is and how to work with them"). The time zone is `HAROLD_TZ` in `office/settings`, else UTC. See `src/owner.ts`.
