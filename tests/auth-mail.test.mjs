import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Webhook } from 'standardwebhooks'
import { authMailBatch, renderAuthMail } from '../lib/auth-mail.mjs'
import { POST } from '../app/api/auth/mail/route.js'

const current = 'current@pilot.example.invalid'
const next = 'next@pilot.example.invalid'
const env = { HRDNK_PILOT_MAIL_RECIPIENTS: `${current},${next}` }
const emailChange = {
  user: { email: current, new_email: next, is_anonymous: false },
  email_data: { email_action_type: 'email_change', token: '012345', token_new: '654321' },
}

test('all authentication templates use the same HR DNK copy locally and in the mail hook', async () => {
  for (const [type, name] of [['signup', 'confirmation'], ['recovery', 'recovery'], ['email_change', 'email-change']]) {
    const template = await readFile(new URL(`../supabase/templates/${name}.html`, import.meta.url), 'utf8')
    assert.equal(template.replace(/\r\n/g, '\n').trim(), renderAuthMail(type, '{{ .Token }}', '{{ .SiteURL }}').html)
  }
})

test('mail hook requires a signed request, exact pilot recipients and both email-change codes', async t => {
  const secret = randomBytes(32).toString('base64')
  const signer = new Webhook(secret)
  const id = 'msg_test_123'
  const date = new Date()
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails/batch')
    assert.equal(init.headers['Idempotency-Key'], `hrdnk-auth/${id}`)
    return Response.json({ data: [{ id: 'one' }, { id: 'two' }] })
  })

  const settings = { ...env, HRDNK_AUTH_MODE: 'fictional-test', HRDNK_AUTH_MAIL_HOOK_SECRET: 'v1,whsec_' + secret,
    HRDNK_RESEND_API_KEY: 're_synthetic_fixture' }
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
  const request = (event, signed = true) => {
    const body = JSON.stringify(event)
    return new Request('https://hrdnk.ru/api/auth/mail', {
      method: 'POST', body,
      headers: { 'webhook-id': id, 'webhook-timestamp': String(Math.floor(date.getTime() / 1000)),
        'webhook-signature': signed ? signer.sign(id, date, body) : 'v1,invalid' },
    })
  }
  assert.equal((await POST(request(emailChange, false))).status, 401)
  assert.equal((await POST(request({ ...emailChange, user: { ...emailChange.user, new_email: 'other@pilot.example.invalid' } }))).status, 403)
  assert.equal((await POST(request({ ...emailChange, email_data: { ...emailChange.email_data, token: '' } }))).status, 403)
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal((await POST(request(emailChange))).status, 200)
  const batch = JSON.parse(fetch.mock.calls[0].arguments[1].body)
  assert.deepEqual(batch.map(message => message.to[0]), [current, next])
  assert.match(batch[0].text, /012345/)
  assert.doesNotMatch(batch[0].text, /654321/)
  assert.match(batch[1].text, /654321/)
  for (const type of ['signup', 'recovery']) {
    const message = authMailBatch({ user: { email: current }, email_data: { email_action_type: type, token: '012345' } }, env)
    assert.equal(message.length, 1)
    assert.match(message[0].from, /no-reply@mail\.hrdnk\.ru/)
  }
})
