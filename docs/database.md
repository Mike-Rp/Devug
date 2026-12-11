# Database map

Apply supabase/migrations SQL files in filename order. The schema uses both relational metadata and a JSONB workspace document; do not assume tasks or project membership live in standalone tasks or project_members tables.

| Table | Purpose / relationship |
| --- | --- |
| devug_workspaces | Owner-keyed workspace document and revision; projects, tasks, comments, activity, prompts, check-ins and notification collections |
| devug_team_settings | Workspace configuration singleton |
| devug_team_members | Auth user identity and profile; project access additionally depends on document membership |
| devug_team_invites | Project invitation hash, hint, expiration, limits and protected code reference |
| devug_invite_redemptions | Invitation/user redemption history |
| devug_invite_attempts | Separate rate-limit tracking, independent of successful uses |
| devug_prompt_votes | Per-user prompt voting |
| devug_project_events | Project-scoped invalidation records; safe realtime payloads |
| task_attachments | Task/project metadata and Storage object path, uploader, size, kind and filename |
| project_flows | Stored graph snapshots keyed by project |
| project_flow_deployments | Deployment history scoped to project |
| devug_deleted_projects | Retained project deletion audit records |

Private tables track upload reservations, encrypted integration references, webhook deliveries, import undo records, deletion challenges and deletion jobs. They are server implementation details, not browser APIs.

## Files and logical relations

The task-attachments bucket uses project/task/file paths. Avatars use user/avatar.webp. Flow previews and legacy bug screenshots have separate buckets. Document task and project identifiers are checked by server functions and Storage policies; a JSON identifier is not itself an SQL foreign key.

## Changes

Keep migrations additive and replayable in an isolated test database. Add RLS and privileges alongside each new API. Publish only authorized event/metadata tables, not the unrestricted workspace document. Verify both allowed access and denial after membership removal.
