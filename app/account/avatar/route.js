import { account } from '../../../lib/account'

export const dynamic = 'force-dynamic'

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  const state = await account()
  if (!state?.ready) return new Response(null, { status: 401, headers })
  const { client, user } = state
  const { data, error } = await client.storage.from('personal-avatars').download(`${user.id}/avatar.webp`)
  if (error || !data) return new Response(null, { status: 404, headers })
  return new Response(data.stream(), { headers: { ...headers, 'Content-Type': 'image/webp' } })
}
