# Project Flow

Projects save `project_type` and an optional `live_url` in the authorized workspace document. Optional starter checklists are created in the same save as their project.
Flow navigation and the page are available only when a project is explicitly set to Web system. Website, App, Game and projects without a saved type hide Flow; opening `/flow` or switching away from Web system while viewing it returns to Home. Set the type in Settings → General for an older project.

Apply `supabase/migrations/202612110015_project_flow.sql`, then deploy `supabase functions deploy project-flow-sync`. Its `verify_jwt = false` configuration allows GitHub webhooks to reach the handler; regular calls still require a valid Supabase Auth user, and webhook calls require the project's SHA-256 HMAC signature. Do not expose a service-role key in Vite.

The owner connects a saved repository from Flow. If its OAuth token lacks hook permission, use **Authorize GitHub sync**. Public repositories request `public_repo admin:repo_hook`; opt into `repo admin:repo_hook` only when private repositories are needed. GitHub consent is an owner action. Tokens and webhook secrets are stored in Supabase Vault through service-only RPCs, never returned to the browser. Reauthorize if GitHub access expires or is revoked.

The function installs `push` and `deployment_status` hooks. Only default-branch pushes rebuild the cached graph. Delivery IDs deduplicate retries, and generation IDs prevent slower syncs from overwriting newer results. Sync now reads the default branch; unchanged commits skip file downloads. Tree reads are bounded to 140 relevant files (35 for anonymous public reads), 250 KB per file and 8 MB total. Truncated trees fail explicitly. Static analysis never executes repository code. Large repositories and dynamic runtime routes may need hand-written flows.

Pages support Next.js app/pages folders, static React Router JSX/object routes and simple ROUTES sets. Database graphs read migration CREATE TABLE, ADD/DROP COLUMN, references and DROP TABLE statements. Architecture reads package dependencies, Supabase/config usage and literal external fetch URLs. Unsupported or dynamically constructed schemas/routes cannot be inferred reliably.

User/screen/game flows come from `docs/flow.mmd`; game scenes use `docs/scenes.mmd`. Missing files expose templates and a project-scoped pasted fallback. Mermaid uses strict rendering and sanitized SVG; scripts, links, external image nodes and custom style directives are disabled.

Deployment history stores the ten most recent production deployments for display. Successful deployments attempt a public URL screenshot through mShots, saved in the private `project-flow-previews` bucket. A protected site or unavailable capture service may leave the preview empty. No site is embedded. Member-only SELECT policies protect graphs, deployment records and screenshot reads; removal immediately revokes these reads. Realtime, reconnect/focus refetches and a 15-second fallback keep snapshots current.

Validation: run `pnpm test` and `pnpm build`. The tests exercise routing/schema extraction, commit caching, update markers, HMAC verification, Vault boundaries, member access and stale-generation rejection. To verify an actual hook, authorize it as the repository owner, push to its default branch and confirm Flow's saved SHA changes without refreshing. Test deployment events against a repository whose hosting provider reports production deployments to GitHub.
