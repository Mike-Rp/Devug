// Prints connection status only. Never prints keys or environment values.
const url = process.env.VITE_SUPABASE_URL?.trim()
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) {
  console.error('Set a valid Supabase project URL and publishable key in .env.')
  process.exit(1)
}
try {
  const headers = { apikey: key }
  const auth = await fetch(`${url}/auth/v1/settings`, { headers, signal: AbortSignal.timeout(15000) })
  if (!auth.ok) throw new Error(`Supabase rejected the connection (HTTP ${auth.status}). Check the project URL and publishable key.`)
  console.log('Supabase connection: OK')
  const authSettings = await auth.json()
  console.log(`GitHub sign-in: ${authSettings.external?.github ? 'ENABLED' : 'NOT ENABLED in Supabase'}`)
  const response = await fetch(`${url}/rest/v1/rpc/load_devug_workspace`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) })
  const body = await response.json()
  if (body.code === 'PGRST202') {
    console.log('Database migration: NOT APPLIED. Run supabase/migrations/202612100001_workspace_storage.sql in Supabase SQL Editor.')
    process.exitCode = 2
  } else if (response.status === 401 || response.status === 403) {
    console.log('Workspace endpoint: exists and requires sign-in (expected).')
  } else {
    throw new Error(`Unexpected workspace endpoint response (HTTP ${response.status}).`)
  }
  const team = await fetch(`${url}/rest/v1/rpc/devug_access`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) })
  const teamBody = await team.json()
  if (teamBody.code === 'PGRST202') {
    console.log('Owner/invite migration: NOT APPLIED. Run supabase/migrations/202612100002_owner_and_invites.sql.')
    process.exitCode = 2
  } else if (team.status === 401 || team.status === 403) console.log('Owner/invite endpoint: exists and requires sign-in (expected).')
  else throw new Error(`Unexpected team endpoint response (HTTP ${team.status}).`)
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Connection check failed.')
  process.exitCode = 1
}
