# Contributing

Use Node 24 and the pinned pnpm version. Install with `pnpm install --frozen-lockfile`. Keep each change focused and use Conventional Commits. Run typecheck, relevant tests and build before requesting review.

Preserve established UI and account/invitation behavior during maintenance. Never test destructive operations against production. Use the in-memory database fixtures and synthetic files. Include migration order and rollback considerations for database changes. Do not edit applied migrations to disguise schema changes.

Do not commit .env files, provider tokens, screenshots containing credentials, generated dist or dependency directories. Report vulnerabilities privately as described in SECURITY.md.
