# Devug

A workspace UI for small developer teams, built with React 19, TypeScript, Vite, Tailwind CSS, and Motion. Exported from Figma Make and configured to build independently.

## Current status

With Supabase configured, this release provides real email/password authentication and a private saved workspace per account. Projects, tasks/bugs, comments, prompts/versions, and daily check-ins are loaded from PostgreSQL and saved automatically. New accounts start empty.

Team membership, invite-code redemption, and GitHub/Discord/Telegram integrations are not implemented yet. Their demo controls are hidden or disabled in connected mode. The landing page still includes product previews of planned features. Without Supabase environment variables, the original sample-data demo remains available.

## Local development

Use Node.js 24 and pnpm 10.34.3 (declared in package.json).

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:8443. Navigation uses hash routes such as `/#/board`.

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

Hash routes work on a static host without server rewrites.

Vercel documentation: https://vercel.com/docs/frameworks/frontend/vite

## Supabase setup

1. On a new Supabase project, run `supabase/migrations/202612100001_workspace_storage.sql` once in the SQL Editor. The migration creates `devug_workspaces`, enables row-level security, and adds authenticated load/save functions. It has already been applied to the project used for this setup.
2. In Supabase Authentication → URL Configuration, set Site URL to your deployed Vercel URL. Add your deployed origin and `http://localhost:8443/` to the allowed redirect URLs if using email confirmation or password recovery. Add preview origins separately when testing preview deployments.
3. Email/password authentication must be enabled. Keep email confirmation enabled; configure your email delivery before inviting real users.
4. Run `pnpm db:check` locally to check connection and migration availability without printing environment values.
5. Open the app, create an account, confirm its email, and sign in. Create a project and a task. Wait for “Saved to database”, then refresh to verify persistence.

Supabase owns authentication and password storage. App data is isolated by `auth.uid()`: anonymous requests cannot call the storage functions, and authenticated users can only read/write their own workspace. The prototype “View as” switcher is unavailable in connected mode.

## Storage and failure handling

This first database stage stores each private workspace as a versioned JSONB document, capped at 2 MiB, preserving the exported app's existing data types. Saves are serialized and compare the database revision before updating. Stale writes are rejected rather than overwriting a newer tab's changes. This is not collaborative real-time editing: reload to see changes saved from another tab or device.

If saving fails, the app pauses automatic writes and displays an error. Retry after reconnecting. For a revision conflict, export unsaved data before reloading the saved version. The export is a manual backup; automatic import/merge is not implemented. Signing out waits for pending saves. A page-close warning appears while changes are unsaved.

Daily check-ins store a calendar date and the current UI displays today and yesterday. Older entries remain in the saved document. Task scheduling now uses the actual local calendar instead of the prototype's fixed date.

`pnpm test` runs a local PostgreSQL migration/security test with PGlite and save-queue tests. It covers anonymous denial, account isolation, malformed records, stale revision rejection, queued edits during a save, and recovery after failed writes. No hosted user accounts are created by these tests.

## Next stage

Move shared team entities into relational tables with workspace/project membership policies and transactional invitation redemption before enabling team access. Add GitHub OAuth/webhooks and other integrations separately. The current private-workspace document must never be shared wholesale with teammates, because it can contain private prompts.
