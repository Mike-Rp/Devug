# Testing

Use Node 24 and the locked pnpm version. Install with `pnpm install --frozen-lockfile` and run `npm test`. The test script deliberately bounds memory and WebAssembly compilation and disables per-file isolation for embedded database fixtures.

## Choosing a check

- `npm run typecheck`: application and Vite configuration contracts.
- `npm run lint`: security rules and public environment/external-link audits.
- `npm run format:check`: maintained formatter configuration without rewriting legacy files.
- `npm run build`: type checking plus production bundling.
- `node scripts/check-page-metadata.mjs`: language, social metadata uniqueness and safe configured canonical origins.

For a focused file, use `node --max-old-space-size=384 --wasm-num-compilation-tasks=1 --liftoff-only --no-wasm-tier-up --test --test-isolation=none tests/task-prefix-numbering.test.mjs`. Keep the same flags when running embedded database tests.

## Fixture boundaries

Database tests replay repository migrations in PGlite with explicit test identities. They must never connect to the production database. Restore roles between trusted fixture setup and authenticated assertions; verify denied access as well as allowed access. Close fixtures in finally blocks.

The TypeScript loader runs actual source with narrowly scoped integration replacements. It is not a browser replacement: use a browser for keyboard focus, file selection, OAuth redirects and visual checks when those behaviors change. Never paste credentials into fixture files.

New regressions should explain the user-visible or security contract they protect. Cover boundary values and failure recovery rather than mirroring implementation details. Run the complete suite before pushing a maintenance batch.
