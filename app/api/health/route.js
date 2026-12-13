import { createClient } from '@supabase/supabase-js'
import { databaseConfig } from '../../../lib/supabase/config.mjs'

export const dynamic = 'force-dynamic'

export async function GET() {
  const config = databaseConfig()
  let ready = false
  if (config) {
    try {
      const client = createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
      const { data, error } = await client.rpc('hrdnk_database_ready').abortSignal(AbortSignal.timeout(4500))
      ready = !error && data === true
    } catch { /* The public health response carries no connection details. */ }
  }
  return Response.json({ status: ready ? 'ok' : 'unavailable', mode: 'fictional-test' },
    { status: ready ? 200 : 503, headers: { 'Cache-Control': 'no-store' } })
}
