# Environment contract

| Variable | Scope | Purpose |
| --- | --- | --- |
| VITE_SUPABASE_URL | Public build input | HTTPS Supabase project endpoint |
| VITE_SUPABASE_PUBLISHABLE_KEY | Public build input | Public client key subject to server authorization |
| VITE_SITE_URL | Optional public build input | Canonical share-link origin; app uses the current origin when unset |

Copy .env.example to an ignored local environment file. Configure production values in Vercel's appropriate environment and rebuild. Preview builds should use deliberate project/redirect settings. Never commit the local file.

Both Supabase client variables may be absent for the existing unconfigured preview. Supplying only one fails validation. Configured URLs must be valid HTTPS project endpoints. Server-role JWTs and secret-key prefixes are rejected even when assigned to a publishable-key variable.

## Server-only configuration

Supabase supplies authentication/service credentials to its server runtime. Integration tokens, webhook verification secrets and upload validation credentials belong in server secret storage. Consult each Edge Function's environment reads before deployment rather than copying every server variable into Vercel's public build.

GitHub OAuth client ID and client secret are configured in Supabase Authentication's provider settings. The secret never belongs in a VITE variable. No email-delivery provider is assumed by this repository.

## Checks

npm run security:check verifies approved client environment references and external-link opener protection without printing secret values. Startup validation checks public configuration. These checks complement secret scanning and do not replace reviewing the generated client bundle and server permissions.
