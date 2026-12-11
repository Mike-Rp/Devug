/** Validate configuration names without logging configuration values. */
export function validatePublicEnvironment(env) {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (Boolean(url) !== Boolean(key)) throw new Error('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) throw new Error('VITE_SUPABASE_URL must be a Supabase project HTTPS URL.');
  for (const name of Object.keys(env)) if (name.startsWith('VITE_') && /SECRET|PASSWORD|SERVICE_ROLE|PRIVATE_KEY|ACCESS_TOKEN/i.test(name)) throw new Error('A server-only credential name uses the public VITE_ prefix.');
}
