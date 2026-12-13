export function databaseConfig(env = process.env) {
  const key = env.HRDNK_SUPABASE_PUBLISHABLE_KEY
  if (!key?.startsWith('sb_publishable_')) return null
  let url
  try { url = new URL(env.HRDNK_SUPABASE_URL) } catch { return null }
  const local = ['127.0.0.1', 'localhost'].includes(url.hostname)
  if (local && env.VERCEL_ENV) return null
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (local ? url.protocol !== 'http:' : url.protocol !== 'https:' ||
        !env.HRDNK_SUPABASE_PROJECT_REF ||
        url.hostname !== env.HRDNK_SUPABASE_PROJECT_REF + '.supabase.co' ||
        url.hostname === 'squlluvygxhlusosxxhr.supabase.co')) return null
  return { url: url.origin, key, local }
}

export function authConfig(env = process.env) {
  if (env.HRDNK_AUTH_ENABLED !== 'true' || env.HRDNK_AUTH_MODE !== 'fictional-test') return null
  const config = databaseConfig(env)
  if (!config) return null
  const pilotKey = env.HRDNK_PILOT_ACCESS_KEY || ''
  if (!config.local && pilotKey.length < 32) return null
  const demoUserId = env.HRDNK_DEMO_USER_ID?.trim().toLowerCase()
  const validDemoId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(demoUserId || '')
  return { ...config, pilotKey, demoUserId: validDemoId ? demoUserId : null, siteKey: env.HRDNK_TURNSTILE_SITE_KEY || '' }
}
