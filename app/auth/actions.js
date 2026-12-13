'use server'

import { redirect } from 'next/navigation'
import { authClient, clearSessionCookies } from '../../lib/supabase/server'
import { emailCode, emailField, field, profileFields, strongPassword } from '../../lib/forms.mjs'

const unavailable = { error: 'Регистрация и вход пока недоступны.' }
const checkEmail = { message: 'Если для адреса доступно подтверждение, код придёт на почту.' }
const captcha = form => field(form, 'cf-turnstile-response') || undefined

export async function register(_, form) {
  const client = await authClient()
  if (!client) return unavailable
  const email = emailField(form)
  const password = field(form, 'password')
  const profile = profileFields(form)
  if (!profile || !email || !strongPassword(password)) {
    return { error: 'Проверьте имя, фамилию и адрес. Длина пароля от 12 символов, не более 72 байт.' }
  }
  await client.auth.signUp({
    email,
    password,
    options: { data: { first_name: profile.first_name, last_name: profile.last_name }, captchaToken: captcha(form) },
  })
  // Keep the response identical for an existing and a new address.
  redirect('/auth/confirm')
}

export async function confirmEmail(_, form) {
  const client = await authClient()
  if (!client) return unavailable
  const email = emailField(form)
  const token = emailCode(form)
  if (!email || !token) return { error: 'Укажите адрес и код из письма.' }
  const { data, error } = await client.auth.verifyOtp({ email, token, type: 'email' })
  if (error || !data.session || !data.user?.email_confirmed_at) {
    return { error: 'Код не подошёл или истёк. Запросите новый.' }
  }
  redirect('/account')
}

export async function resendEmail(_, form) {
  const client = await authClient()
  if (!client) return unavailable
  const email = emailField(form)
  if (!email) return { error: 'Проверьте адрес электронной почты.' }
  await client.auth.resend({ email, type: 'signup', options: { captchaToken: captcha(form) } })
  return checkEmail
}

export async function signIn(_, form) {
  const client = await authClient()
  if (!client) return unavailable
  const email = emailField(form)
  const password = field(form, 'password')
  if (!email || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return { error: 'Проверьте адрес и пароль.' }
  }
  const { data, error } = await client.auth.signInWithPassword({
    email, password, options: { captchaToken: captcha(form) },
  })
  if (error || !data.session || !data.user?.email_confirmed_at) {
    await clearSessionCookies()
    return { error: 'Не удалось войти. Проверьте адрес, пароль и подтверждение почты.' }
  }
  redirect('/account')
}

export async function requestRecovery(_, form) {
  const client = await authClient()
  if (!client) return unavailable
  const email = emailField(form)
  if (!email) return { error: 'Проверьте адрес электронной почты.' }
  await client.auth.resetPasswordForEmail(email, { captchaToken: captcha(form) })
  redirect('/auth/reset')
}

export async function resetPassword(_, form) {
  const client = await authClient()
  if (!client) return unavailable
  const email = emailField(form)
  const token = emailCode(form)
  const password = field(form, 'password')
  if (!email || !token || !strongPassword(password)) {
    return { error: 'Проверьте адрес, код и новый пароль.' }
  }
  const { data, error } = await client.auth.verifyOtp({ email, token, type: 'recovery' })
  if (error || !data.session || !data.user?.email_confirmed_at) {
    return { error: 'Код не подошёл или истёк. Запросите новое письмо.' }
  }
  let updated
  let revokeError
  try {
    updated = await client.auth.updateUser({ password })
  } finally {
    try {
      const { error } = await client.auth.signOut({ scope: 'global' })
      revokeError = error
    } finally { await clearSessionCookies() }
  }
  if (updated.error) return { error: 'Пароль не изменён. Запросите новый код и повторите попытку.' }
  redirect(revokeError ? '/auth/sign-in?notice=session' : '/auth/sign-in?notice=reset')
}
