# Contribution workflow

Start from current main and keep unrelated work separate. Use `codex/` as the branch prefix for agent-created changes, for example `codex/attachment-validation`. Prefer draft pull requests until review and required checks are complete. Direct pushes to main require the repository owner's instruction.

## Commit style

Use Conventional Commit subjects: `type(scope): concrete change`. Examples include `fix(a11y): name the upload control`, `test(invites): cover expired tickets` and `docs(testing): explain fixture cleanup`. Appropriate types include feat, fix, refactor, perf, test, docs, chore, build, ci and security.

Keep each commit independently reviewable, with a small coherent file set. Do not split whitespace or generated noise into artificial commits. Use the configured Git author identity; never override it to impersonate another contributor.

## Review and verification

Inspect recent history before repeating maintenance. Review the staged diff, run the checks appropriate to the change, and include results in the pull request. Repository-wide validation commands and fixture constraints are in testing.md. Preserve existing copy, styling and successful interactions when the task is quality-only.

Changes to migration policies, auth callbacks, private Storage or integration secrets need server-side validation evidence. Keep local environment files ignored. Do not attach real account data or private tokens to issues or reviews.

If a check fails, fix the responsible change or revert it before publishing. Do not force-push shared main history. A deployment rollback does not reverse database migrations; see deploy.md.
