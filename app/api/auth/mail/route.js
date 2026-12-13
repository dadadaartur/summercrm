import { Webhook } from 'standardwebhooks'
import { authMailBatch } from '../../../../lib/auth-mail.mjs'

export const runtime = 'nodejs'

function failure(status, message) {
  return Response.json({ error: { http_code: status, message } }, { status })
}

export async function POST(request) {
  const secret = process.env.HRDNK_AUTH_MAIL_HOOK_SECRET
  const key = process.env.HRDNK_RESEND_API_KEY
  if (!secret || !key || process.env.HRDNK_AUTH_MODE !== 'fictional-test') return failure(503, 'Pilot mail is unavailable')

  const headers = Object.fromEntries(request.headers)
  const id = headers['webhook-id']
  if (!id || !/^[a-zA-Z0-9_-]{1,120}$/.test(id)) return failure(401, 'Invalid webhook signature')
  let event
  try {
    const raw = await request.text()
    if (Buffer.byteLength(raw, 'utf8') > 32768) return failure(413, 'Unexpected webhook size')
    event = new Webhook(secret.replace(/^v1,whsec_/, '')).verify(raw, headers)
  } catch {
    return failure(401, 'Invalid webhook signature')
  }

  const batch = authMailBatch(event)
  if (!batch) return failure(403, 'Email is outside the configured pilot delivery policy')

  try {
    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'hrdnk-auth/' + id,
      },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(3500),
    })
    if (!response.ok) return failure(response.status === 429 ? 429 : 502, 'The pilot mail provider did not accept the request')
    const result = await response.json()
    if (result.data?.length !== batch.length) return failure(502, 'The pilot mail provider did not accept the full batch')
  } catch {
    return failure(502, 'The pilot mail provider is unavailable')
  }
  return Response.json({})
}
