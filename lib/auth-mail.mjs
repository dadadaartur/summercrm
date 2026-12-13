import { normalizeEmail, pilotMailRecipients } from './forms.mjs'

const messages = {
  signup: {
    subject: 'Подтвердите почту в HR ДНК',
    copy: 'Введите этот код на странице подтверждения почты, чтобы завершить регистрацию.',
    path: '/auth/confirm',
    button: 'Подтвердить почту',
  },
  recovery: {
    subject: 'Восстановление пароля в HR ДНК',
    copy: 'Введите этот код на странице восстановления, чтобы установить новый пароль.',
    path: '/auth/reset',
    button: 'Восстановить пароль',
  },
  email_change: {
    subject: 'Подтвердите изменение почты в HR ДНК',
    copy: 'В кабинете укажите, на какой адрес пришло это письмо, и введите код. Для смены почты подтвердите оба адреса.',
    path: '/account/settings',
    button: 'Открыть настройки аккаунта',
  },
}

const codePattern = /^\d{6,8}$/
const sender = 'HR ДНК <no-reply@mail.hrdnk.ru>'

export function renderAuthMail(type, token, site = 'https://hrdnk.ru') {
  const { subject, copy, path, button } = messages[type]
  const url = site + path
  const footer = 'Код одноразовый. Никому его не сообщайте. Если вы не запрашивали это действие, проигнорируйте письмо.'
  const text = `HR ДНК\n${subject}\n\n${copy}\n\n${token}\n\n${button}: ${url}\n\n${footer}`
  const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;background:#f2f5fc;color:#182440;font-family:Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f2f5fc"><tr><td align="center" style="padding:28px 14px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#fff;border:1px solid #d5def2;border-radius:20px"><tr><td style="padding:28px">
      <p style="margin:0 0 16px;color:#2349b4;font-weight:700;font-size:19px">HR ДНК</p>
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.28">${subject}</h1>
      <p style="margin:0 0 16px;font-size:16px;line-height:1.55">${copy}</p>
      <p style="margin:0 0 20px;background:#edf2ff;border-radius:12px;padding:14px;color:#1b3d9b;font:bold 29px monospace;letter-spacing:4px;text-align:center">${token}</p>
      <p style="margin:0 0 20px"><a href="${url}" style="display:inline-block;background:#2349b4;color:#fff;padding:12px 16px;border-radius:9px;font-weight:700;text-decoration:none">${button}</a></p>
      <p style="margin:0;color:#465675;font-size:14px;line-height:1.5">${footer}</p>
    </td></tr></table>
  </td></tr></table>
</body></html>`
  return { subject, text, html }
}

export function authMailBatch(event, env = process.env) {
  const recipients = pilotMailRecipients(env)
  const user = event?.user
  const data = event?.email_data
  const type = data?.email_action_type
  if (user?.is_anonymous || typeof type !== 'string' || !Object.hasOwn(messages, type)) return null
  const deliveries = [[normalizeEmail(user?.email), data.token]]
  if (type === 'email_change') deliveries.push([normalizeEmail(user?.new_email), data.token_new])
  if (deliveries.some(([email, token]) => !recipients.has(email) || typeof token !== 'string' || !codePattern.test(token))) return null
  if (deliveries.length === 2 && deliveries[0][0] === deliveries[1][0]) return null
  return deliveries.map(([email, token]) => ({ from: sender, to: [email], ...renderAuthMail(type, token) }))
}
