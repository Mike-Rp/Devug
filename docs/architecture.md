# Architecture

Devug is a React single-page application built with Vite. Vercel serves the static build and rewrites application routes to index.html. The browser uses the public Supabase client configuration; privileged credentials belong only in server environments.

## Data boundary

The workspace document holds projects, tasks, prompts, check-ins and notifications. Authenticated RPCs return a permission-filtered snapshot and accept record-level changes. Previous values and revisions protect concurrent edits; hiding a control in React never grants permission.

Attachments, project Flow snapshots and deployment history have separate metadata tables. Supabase Storage serves private files under project-scoped policies. Edge Functions handle privileged integrations and validate file contents.

## Live updates

A private channel per project carries presence and safe invalidation events. On invalidation the app reloads authorized data rather than trusting another browser's document. Attachment metadata has its own change listener. Focus, reconnect and periodic synchronization recover from missed socket events.

## Authentication

Supabase owns sessions and GitHub OAuth. Project invitations survive the sign-in round trip and are redeemed on the server. Joining adopts the server snapshot without writing membership back as a client edit. The sole workspace owner is identified by the configured GitHub identity.

## Maintenance boundary

Preserve existing interaction contracts when changing infrastructure. Use the database fixtures for permission tests, never production accounts or records. See database.md for persistence and security.md for the trust model.
