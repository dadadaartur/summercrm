export function field(form, key) {
  const value = form.get(key)
  return typeof value === 'string' ? value : ''
}

export function emailField(form) {
  const email = field(form, 'email').trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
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
