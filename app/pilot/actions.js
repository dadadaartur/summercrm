'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { field } from '../../lib/forms.mjs'
import { authConfig } from '../../lib/supabase/config.mjs'
import { pilotCookie, pilotLifetimeSeconds, pilotToken } from '../../lib/pilot.mjs'

export async function enterPilot(_, form) {
  const config = authConfig()
  const token = pilotToken(config, field(form, 'pilot_key'))
  if (!token) return { error: 'Код доступа неверен или пилот пока закрыт.' }
  const jar = await cookies()
  jar.set(pilotCookie, token, { httpOnly: true, secure: !config.local, sameSite: 'lax',
    path: '/', maxAge: pilotLifetimeSeconds })
  redirect('/auth/sign-in')
}
