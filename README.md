# Devug

[![CI](https://github.com/Mike-Rp/Devug/actions/workflows/ci.yml/badge.svg)](https://github.com/Mike-Rp/Devug/actions/workflows/ci.yml)
[![License: All rights reserved](https://img.shields.io/badge/license-All%20rights%20reserved-lightgrey)](LICENSE)

A workspace UI for small developer teams, built with React 19, TypeScript, Vite, Tailwind CSS, and Motion. Exported from Figma Make and configured to build independently.

## Current status

With Supabase configured, Devug is one invite-only team workspace. **Mike-Rp is the sole owner/admin**, verified against GitHub account ID `229563193` in Supabase's identity records. All other users join as Members with owner-issued workspace invitations. Signing in alone does not grant workspace access.

GitHub OAuth and email/password sign-in use Supabase Auth. Workspace invitations and project codes are separate, backed by PostgreSQL, with server-enforced expiry, redemption limits, revocation and attempt limits. Projects, tasks/bugs, comments, prompts/versions and daily updates save automatically. GitHub repository sync/webhooks, Discord and Telegram integrations remain future work. Without Supabase environment variables, the original sample-data demo remains available.

## Local development

Use Node.js 24 and pnpm 10.34.3 (declared in package.json).

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:8443. Navigation uses clean routes such as `/board` and `/task/RGM-1`. Existing hash links remain supported. Vercel rewrites application routes to `index.html` for direct visits and refreshes.

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

The production bundle is generated in `dist/`.

## Vercel deployment

1. Import `Mike-Rp/Devug` into Vercel.
2. Select the `main` branch and keep the root directory at the repository root.
3. Use the Vite framework preset and Node.js 24.x.
4. Deploy. The committed `vercel.json` sets install to `pnpm install --frozen-lockfile`, build to `pnpm build`, and output to `dist`.

Add these variables to Vercel before building, then redeploy whenever they change:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Use the same names in a local `.env` file. `.env` is ignored by Git; `.env.example` contains placeholders only. Vite embeds `VITE_` values in the browser bundle, so use only the project URL and publishable key. Never add a database password, service-role key, or Supabase secret key to these variables.

Clean application routes use the SPA rewrite in `vercel.json`; legacy hash links remain supported.

Vercel documentation: https://vercel.com/docs/frameworks/frontend/vite

## Supabase setup

Task uploads use the `task-attachments-upload` Edge Function. Deploy the versioned files under `supabase/functions` using `supabase functions deploy task-attachments-upload` after applying migration `202612110014_markdown_attachments.sql`. The function checks the bearer token with Auth, validates file extensions and image signatures or UTF-8 Markdown contents, and uploads the validated bytes using its built-in server credentials. Direct browser uploads to this bucket are denied. Images are limited to 5 MB, Markdown to 1 MB, and concurrent reservations enforce five attachments per task. The existing project-member read/delete policies and realtime metadata events remain in place.

1. On a new Supabase project, run all SQL files in `supabase/migrations` once, in filename order. Apply every migration, including the project-only invitation migration. The second migration replaces personal-workspace access with owner-controlled team access and disables the old whole-document save RPC; the third lets project invitations admit new Members to their invited project; the fourth adds preferred usernames and developer specialties; the fifth adds owner-only invite-code reveal using Supabase Vault. Vault must be available before the fifth migration (it is available in the configured project). Existing personal documents are preserved; only the verified owner's document becomes the team's backing document.
2. In Supabase Authentication → URL Configuration, set Site URL to `https://devug.vercel.app`. Allow `https://devug.vercel.app/`, `https://devug.vercel.app/?auth=callback`, `http://localhost:8443/`, and `http://localhost:8443/?auth=callback` as redirect URLs. Allow `https://devug.vercel.app/?auth=callback**` too, so the validated `next` query can carry a task destination through OAuth. Add preview origins separately when testing preview deployments. Set `VITE_SITE_URL=https://devug.vercel.app` in the Production environment only; leave it unset for previews/local development so sharing uses the current origin.
3. Email/password authentication must be enabled. Keep email confirmation enabled; configure your email delivery before inviting real users.
4. Run `pnpm db:check` locally to check connection and migration availability without printing environment values.
5. Create a GitHub OAuth App at https://github.com/settings/developers. Set homepage to `https://devug.vercel.app` and callback to `https://mhaarlhztajvvzylfxtq.supabase.co/auth/v1/callback`. Enter the Client ID and Client Secret directly in Supabase Authentication → Sign In / Providers → GitHub, enable the provider and save. The OAuth secret belongs in Supabase, never in this repository or a `VITE_` variable.
6. Sign in with the **Mike-Rp GitHub account first** to claim ownership. Create a project, then open your user-card menu → Settings → Invite codes to generate a project invitation. Only the owner can generate or revoke codes and remove members.
7. Every invite code grants access to one project (1, 5 or 10 uses; 24 hours, 48 hours or 7 days). A new person authenticates with GitHub or email, then joins that project as a Member. Existing Members use the same Join with code modal from the workspace dropdown or the bottom of the sidebar. Successful joins adopt saved project access immediately, make the project active, and show a toast without reloading.

Invitation links are captured before OAuth replaces the URL fragment. Pending tickets survive same-origin tab changes for up to 48 hours and are cleared after redemption; the server remains authoritative for actual expiry, use limits and revocation. A valid link goes straight to account creation or admission without asking for the code again. Manual entry accepts project codes only. Legacy workspace-only invitation endpoints are retired. Authenticated people awaiting an invitation see a Sign out button, without duplicate sign-in/reset-code controls.

After their first admission through GitHub or email, new Members choose a preferred username and developer role before entering the app. Usernames are 3–24 letters/numbers/underscores/hyphens, start with a letter or number and are unique without regard to case. The preferred name replaces the default GitHub/email name throughout the UI. Developer specialties appear in member lists and assignment choices and are searchable in the member picker; they do not grant permissions or restrict assignments. Profiles can be changed in Settings → Profile. Existing members keep their names and access until they choose to edit their profiles.

Supabase owns authentication and password storage. Table access is revoked for application users and row-level security is enabled. Security-definer RPCs verify the actual signed-in user, active membership and project access for every read/write. The owner sees every project; Members see only their projects. Private prompts remain visible only to their authors, including when the owner loads the workspace. The prototype “View as” switcher is unavailable in connected mode. Uninvited Supabase identities have no app data access.

## Storage and failure handling

Team content is stored in the owner's versioned JSONB document, capped at 2 MiB. Memberships, hashed invitation codes, redemptions, rate limits and prompt votes use separate tables; recoverable invitation copies use encrypted Supabase Vault secrets. Reads return only authorized records. Saves submit changed records with their previous values; the server authorizes and compares each record under a transaction lock. Edits to unrelated records merge, while conflicting edits to the same record are rejected. Project Realtime invalidations and focus/reconnect refetches keep teammate changes and memberships current.

Invitation metadata contains only masked codes. The owner can use the eye icon to reveal an active project code and copy its code or link. Codes hide on a second click, after 30 seconds, or when the window loses focus. The reveal RPC independently verifies sole-owner access; Members and anonymous callers cannot use it or read Vault directly. Existing active hash-only codes are verified and migrated to Vault on their first owner reveal, preserving the original code. Expired, used-up and revoked codes cannot be revealed. Four incorrect attempts lock a caller for 15 minutes; a workspace-wide validation ceiling limits attempts across rotating sessions. Code validation does not reserve an invitation: redemption atomically rechecks it after authentication.

If saving fails, the app pauses automatic writes and displays an error. Retry after reconnecting. For a revision conflict, export unsaved data before reloading the saved version. The export is a manual backup; automatic import/merge is not implemented. Signing out waits for pending saves. A page-close warning appears while changes are unsaved.

Daily check-ins store a calendar date and the current UI displays today and yesterday. Older entries remain in the saved document. Task scheduling now uses the actual local calendar instead of the prototype's fixed date.

`pnpm test` runs both migrations in local PostgreSQL through PGlite and tests the save queue. Coverage includes owner identity spoofing, uninvited/anonymous denial, single-use/revoked/expired invitations, project restrictions, private prompts, stale edits, author impersonation, member removal, lockouts and recovery after failed writes. No hosted user accounts are created by these tests. OAuth still requires a real browser check after the GitHub provider is configured.

## Project types and Flow

Create project starts with Website, Web system, App or Game, with optional starter tasks. Flow shows cached page/database/architecture graphs, Mermaid flows and production deployment history. See [Project Flow setup and limits](docs/project-flow.md) for migration, function deployment and GitHub webhook authorization. Consider moving content records into relational tables as data volume grows; keep project and private-prompt checks on the server.

## Reusable bulk import

Board → Import uses one shared `ImportRecordsModal` and the parsers/mapping/normalization modules in `src/lib/importer`. Tasks use `src/lib/task-schema.ts`, shared with New task, and the Tasks adapter in `src/lib/importer/tasks.ts`. Supported inputs are plain/bulleted lists, Markdown tables, CSV, TSV, JSON arrays and the first Excel worksheet; files are limited to 2 MB and Tasks imports to 100 unique rows. Mappings are remembered per entity in this browser. Preview is always required; unknown enums/relations and invalid dates stay visible for correction, and repeated bad enum values can be fixed together. Numeric dates use month/day/year. Task assignees match shared member names, usernames or IDs; member email addresses are not exposed by the existing profile model. Tasks have no tags field, so map group headings to Remarks or another existing field instead of creating labels. Attachments still use the existing task attachment uploader.

Apply `supabase/migrations/202612110016_bulk_import.sql` before deploying the UI. It validates and sanitizes canonical task values on the server, checks current project membership, allocates task IDs under the workspace lock, and reuses `apply_devug_changes` in one transaction. Failed rows return their source keys and reasons while valid rows commit together. The request's import ID makes retries idempotent. Imported tasks carry `importId`; a private ledger restricts Undo to its creator's exact task IDs for 30 seconds. Ordinary New task uses the same task construction/numbering helper. Imported text is never rendered as HTML. XLSX parsing runs in a time-limited worker after ZIP expansion-size checks; formulas are never evaluated. No AI integration exists, so no Smart parse toggle is shown.

To add an entity, export its existing form/schema metadata as `ImportField[]` and provide an `ImportConfig`: `entity`, `label`, `fields`, `duplicateKey`, `maxRows`, `existing`, `canCreate`, plain-list field roles, `createBatch(rows, importId)` and `undo(importId)`. A relation supplies allowed options with names/emails as aliases; a tags field can opt into `labelField`. Mount the same modal beside that page's New button. Add the entity's authorized server adapter/validation and scoped Undo policy; the shared UI/parsers need no entity-specific changes. The database intentionally rejects unconfigured entity types. Do not expose arbitrary table/column writes through configuration.

Other discovered create flows are Projects, Prompts, Daily updates, task Comments and project Invite codes; Bugs are Tasks. Changelog's Create version labels current-week entries rather than creating a separate record. These can receive configs later without duplicating the importer UI. Authentication/account setup and file uploads remain their dedicated flows.

The guided importer starts with List, AI helper and CSV template choices. The example can be cleared in one click and parsed straight into the existing review table. Detection uses the same parser as the real import. The AI helper requires a description, copies a complete prompt for an external AI (it does not send data to an AI itself), and provides a selectable fallback if clipboard access is blocked. Its header, allowed values and row limit derive from the configuration. Tasks currently support Urgent priority and have no stored phase field: phase is explicitly described as a source grouping column to map or ignore during review. Preview validation, batch creation, permissions and Undo are unchanged.

## Board column display

`BOARD_CARD_LIMIT` in `src/lib/board-columns.ts` controls the default collapsed limit (3). Expansion and display ordering are stored per user/project in localStorage; they do not change the task schema or fetching. New tasks, imports and status changes lead their destination column, preserving import order. Drag-and-drop saves the chosen display position, expands on hover after 400 ms, and keeps the dropped card visible. Filters temporarily expand columns without overwriting normal preferences. Large expanded columns scroll internally after 15 cards; 100+ use variable-height virtualization. Task links/search/notifications reveal the relevant column and card. Card appearance, permissions and the shared create flow remain unchanged.

## Permanent project deletion

Apply `202612110017_project_deletion.sql` and `202612110018_project_delete_storage.sql` before deploying the Danger zone UI. The sole Owner opens Project settings → General → Danger zone, types the exact name, and signs in again using GitHub or their password. A signed authentication-method timestamp and a new session ID are required; refreshing an old token does not satisfy verification. Verification lasts five minutes; confirmation/auth attempts are rate-limited across tabs.

Deletion locks project writes and new uploads, removes its files through the authorized Supabase Storage API, and then commits all related database cleanup, a retained audit row and recipient-specific in-app notices in one transaction. No email provider is required. GitHub repositories and account avatars remain intact. An interrupted Storage cleanup leaves the project locked: reopen the Danger zone and verify your identity to resume. There is no restore after file cleanup starts. The audit table is readable only by the Owner and former members. Other tabs show a deleted-project screen after their access refreshes.

Daily updates now record their project. Older updates are backfilled only when the author belonged to exactly one project; ambiguous legacy updates are retained and explicitly disclosed in the confirmation. Changelog counts are derived from completed tasks. The optional JSON export contains task/prompt/update data and attachment references, not the binary attachments or credentials. Deletion tests use an isolated in-memory database; never run a real project deletion as a deployment smoke test.

## Application boundaries

Devug is a private, invitation-based workspace. The React browser app displays authorized data; Supabase Auth, database functions, row-level security and Storage policies enforce access. GitHub and Vercel integrations never grant workspace ownership.

## Reproducible setup

Use Node 24 and the packageManager-pinned pnpm version. Run `corepack enable` and `pnpm install --frozen-lockfile` in this directory, not its parent workspace. Copy `.env.example` locally; keep credentials out of Git. The preview-only mode works when both Supabase values are absent.

## Public configuration contract

`VITE_` variables are public browser configuration. Configure the project URL and publishable key together. Never rename service-role or OAuth secrets with that prefix. Build-time validation checks pairs and credential-like names without logging their values.

## Command reference

`pnpm dev` starts Vite, `pnpm typecheck` checks TypeScript, `pnpm test` runs Node tests, and `pnpm build` checks types and generates dist. `pnpm db:check` requires a local .env and reports connection status without printing keys. Run commands from the repository root.

## Release verification

Pushes to main deploy through the existing Vercel Git integration. Confirm the deployment commit and successful build before declaring a release live. Smoke-test read-only navigation and account restoration. Never delete a production project or consume a real invite as a smoke test.

## Repository ownership map

`src/screens` contains page components; `src/components` holds shared UI; `src/lib` contains pure helpers and service adapters. `supabase/migrations` records ordered SQL changes, `supabase/functions` contains authenticated server handlers, and `tests` contains isolated checks. Generated dist and local fixtures are not source.

## Toolchain policy

React 19, Vite 8 and Tailwind 4 are the established application stack. TypeScript checks browser code; Node tests exercise utilities and isolated database fixtures. Keep dependency changes compatible with the lockfile and the pinned Node/pnpm toolchain. Do not migrate frameworks during maintenance.

## Contribution scope

Separate security/repository maintenance from visual or product changes. Keep commits small, describe their reason, and report relevant checks. Do not weaken RLS, expose private credentials, or use production data in tests. See CONTRIBUTING.md for the review workflow.
