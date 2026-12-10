# Devug

A workspace UI for small developer teams, built with React 19, TypeScript, Vite, Tailwind CSS, and Motion. Exported from Figma Make and configured to build independently.

## Current status

This release is a deployable frontend demo. Tasks, members, notifications, invite codes, commits, sign-in, and integrations use sample data and browser state. Changes generally reset on refresh. The sign-in screens do not authenticate users, and the GitHub/Discord/Telegram controls do not connect to external services. Do not use this release for private team data or enter real passwords.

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
pnpm build
pnpm preview
```

The production bundle is generated in `dist/`.

## Vercel deployment

1. Import `Mike-Rp/Devug` into Vercel.
2. Select the `main` branch and keep the root directory at the repository root.
3. Use the Vite framework preset and Node.js 24.x.
4. Deploy. The committed `vercel.json` sets install to `pnpm install --frozen-lockfile`, build to `pnpm build`, and output to `dist`.

No environment variables are required for this frontend demo. Hash routes work on a static host without server rewrites.

Vercel documentation: https://vercel.com/docs/frameworks/frontend/vite

## Next stage

Add server-verified authentication, a shared database with server-side permissions, and real GitHub OAuth/webhooks before using Devug as a team service. Deploying this repository does not enable those features.
