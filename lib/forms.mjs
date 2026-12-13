export function field(form, key) {
  const value = form.get(key)
  return typeof value === 'string' ? value : ''
}

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[a-z0-9._+%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ? email : null
}

export function pilotMailRecipients(env = process.env) {
  const recipients = (env.HRDNK_PILOT_MAIL_RECIPIENTS || '').split(',').map(normalizeEmail)
  return new Set(recipients.filter(email => email && !email.endsWith('.test')))
}

export function emailField(form) {
  const email = normalizeEmail(field(form, 'email'))
  return email && (email.endsWith('@example.test') || pilotMailRecipients().has(email)) ? email : null
}

export function strongPassword(value) {
  return value.length >= 12 && Buffer.byteLength(value, 'utf8') <= 72
}

export function profileFields(form) {
  const first_name = field(form, 'first_name').trim()
  const last_name = field(form, 'last_name').trim()
  const headline = field(form, 'headline').trim()
  const bio = field(form, 'bio').trim()
  if (!first_name || !last_name || first_name.length > 80 || last_name.length > 80 ||
      headline.length > 120 || bio.length > 600) return null
  return { first_name, last_name, headline, bio }
}

export function emailCode(form) {
  const code = field(form, 'code').trim()
  return /^\d{6,8}$/.test(code) ? code : null
}
