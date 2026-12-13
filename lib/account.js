import 'server-only'
import { redirect } from 'next/navigation'
import { authClient } from './supabase/server'
import { currentDocumentsAccepted } from './documents.mjs'

export async function verifiedUser(client) {
  if (!client) return null
  const { data, error } = await client.auth.getUser()
  return !error && data.user?.email_confirmed_at && !data.user.is_anonymous ? data.user : null
}

export async function account({ readOnly = true } = {}) {
  const client = await authClient({ readOnly })
  const user = await verifiedUser(client)
  if (!user) return null
  const { data, error } = await client.from('account_acceptances')
    .select('document, version, accepted_at').eq('user_id', user.id).order('accepted_at', { ascending: false })
  if (error) throw new Error('Account documents unavailable')
  return { user, client, acceptances: data, ready: currentDocumentsAccepted(data) }
}

export async function requireAccount({ onboarding = false, readOnly = true } = {}) {
  const state = await account({ readOnly })
  if (!state) redirect('/auth/sign-in')
  if (!onboarding && !state.ready) redirect('/account/agreements')
  return state
}
