import { NextResponse } from 'next/server'
import { authConfig } from './lib/supabase/config.mjs'
import { serverClient } from './lib/supabase/server'

export async function proxy(request) {
  const config = authConfig()
  let response = NextResponse.next({ request })
  if (config) {
    const client = serverClient(config, {
      getAll: () => request.cookies.getAll(),
      setAll: entries => {
        for (const { name, value } of entries) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of entries) response.cookies.set(name, value, options)
      },
    })
    await client.auth.getClaims()
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const config = { matcher: ['/account/:path*'] }
