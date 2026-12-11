# Deployment checklist

1. Use Node 24 and the packageManager version recorded in package.json. Run corepack pnpm install --frozen-lockfile.
2. Configure the public variables documented in env.md. Keep privileged function secrets outside the Vite build environment.
3. Run npm run lint, npm run format:check, npm run typecheck, npm test and npm run build. Production output is dist; source maps are explicitly disabled.
4. Review pending Supabase migrations in filename order. Exercise them in the isolated database tests before applying them to the intended project. Deploy required Edge Functions with their server secrets.
5. Push reviewed main commits and inspect the linked Vercel deployment. Confirm its production domain, environment scope and SPA rewrite. Public build-variable changes require a new build.

## Read-only smoke checks

Load the landing page, sign-in route and a direct task path. Confirm the document response has the configured headers. Observe a normal authenticated session and realtime reconnect without creating test records in production. Validate public static files independently of the SPA fallback.

## Authentication configuration

GitHub OAuth redirects first to the Supabase provider callback. Supabase's site URL and allowed redirects must include the intended application origin. Do not replace the provider callback with an application task URL. Client secrets stay in Supabase's provider configuration.

## Recovery

A Vercel rollback restores a previous static artifact, not database migrations, Storage objects or secrets. Assess schema compatibility before promoting an older build. Retain migration history and deletion audit records; never use a frontend rollback as a data recovery strategy.
