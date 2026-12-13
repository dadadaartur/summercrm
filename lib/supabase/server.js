import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { authConfig } from './config.mjs'
import { accountAllowed, pilotAllowed, signInAllowed } from '../pilot.mjs'

export function serverClient(config, adapter) {
  return createServerClient(config.url, config.key, {
    cookies: adapter,
    cookieOptions: { name: 'hrdnk-session', httpOnly: true, sameSite: 'lax', secure: config.url.startsWith('https:'), path: '/' },
  })
}

export async function clearSessionCookies() {
  const jar = await cookies()
  for (const { name } of jar.getAll()) {
    if (/^hrdnk-session(?:-code-verifier)?(?:\.\d+)?$/.test(name)) {
      jar.set(name, '', { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 0 })
    }
  }
}

export async function authClient({ readOnly = false, allowDemo = false } = {}) {
  const config = authConfig()
  const jar = await cookies()
  if (!(allowDemo ? signInAllowed(config, jar) : pilotAllowed(config, jar))) return null
  return serverClient(config, {
    getAll: () => jar.getAll(),
    setAll: entries => {
      if (readOnly) return
      for (const { name, value, options } of entries) jar.set(name, value, options)
    },
  })
}

export async function canUseAccount(user) {
  return accountAllowed(authConfig(), await cookies(), user)
}
