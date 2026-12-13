'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import sharp from 'sharp'
import { requireAccount } from '../../lib/account'
import { authClient, clearSessionCookies } from '../../lib/supabase/server'
import { documents } from '../../lib/documents.mjs'
import { emailCode, emailField, field, pilotMailRecipients, profileFields, strongPassword } from '../../lib/forms.mjs'
import { authConfig } from '../../lib/supabase/config.mjs'

export async function acceptDocuments(_, form) {
  const { client } = await requireAccount({ onboarding: true, readOnly: false })
  if (field(form, 'terms') !== documents.terms.version ||
      field(form, 'consent') !== documents.personal_data.version) {
    return { error: 'Подтвердите условия и согласие отдельно.' }
  }
  const { error } = await client.rpc('accept_account_documents', {
    terms_version: documents.terms.version,
    consent_version: documents.personal_data.version,
  })
  if (error) return { error: 'Не удалось сохранить документы. Обновите страницу и попробуйте ещё раз.' }
  redirect('/account')
}

export async function saveProfile(_, form) {
  const { client, user } = await requireAccount({ readOnly: false })
  const fields = profileFields(form)
  if (!fields) return { error: 'Проверьте имя, фамилию и длину полей.' }
  const { data, error } = await client.from('personal_profiles').update(fields)
    .eq('user_id', user.id).select('user_id').maybeSingle()
  if (error || !data) return { error: 'Не удалось сохранить профиль.' }
  revalidatePath('/account')
  return { message: 'Профиль сохранён.' }
}

export async function saveAvatar(_, form) {
  const { client, user } = await requireAccount({ readOnly: false })
  const file = form.get('avatar')
  if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024) {
    return { error: 'Выберите изображение до 2 МБ.' }
  }
  let avatar
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 })
    const { format, pages } = await source.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format) || (pages || 1) !== 1) {
      return { error: 'Подойдёт обычное изображение JPG, PNG или WebP.' }
    }
    avatar = await source.rotate().resize(512, 512, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
  } catch {
    return { error: 'Не удалось прочитать изображение. Попробуйте другой файл.' }
  }
  const { error } = await client.storage.from('personal-avatars').upload(`${user.id}/avatar.webp`, avatar,
    { contentType: 'image/webp', upsert: true })
  if (error) return { error: 'Не удалось сохранить фотографию.' }
  revalidatePath('/account')
  return { message: 'Фотография обновлена.', avatarRevision: Date.now() }
}

export async function signOut() {
  const client = await authClient({ allowDemo: true })
  let failed = false
  try {
    if (client) failed = !!(await client.auth.signOut({ scope: 'local' })).error
  } finally { await clearSessionCookies() }
  redirect(failed ? '/auth/sign-in?notice=session' : '/')
}

export async function requestEmailChange(_, form) {
  const { client, user } = await requireAccount({ readOnly: false })
  const email = emailField(form)
  const allowed = pilotMailRecipients()
  if (!email || email === user.email || (!authConfig()?.local && (!allowed.has(user.email) || !allowed.has(email)))) {
    return { error: 'Укажите другой разрешённый тестовый адрес.' }
  }
  const { error } = await client.auth.updateUser({ email })
  if (error) return { error: 'Не удалось отправить коды для смены почты. Проверьте адрес и повторите позже.' }
  revalidatePath('/account/settings')
  return { message: 'Запрошены два кода. Проверьте текущий и новый почтовые ящики.' }
}

export async function confirmEmailChange(_, form) {
  const { client, user } = await requireAccount({ readOnly: false })
  const target = field(form, 'mailbox')
  const token = emailCode(form)
  const email = target === 'current' ? user.email : target === 'new' ? user.new_email : null
  if (!user.new_email || !email || !token) return { error: 'Выберите ящик и введите код из письма.' }

  const { data, error } = await client.auth.verifyOtp({ email, token, type: 'email_change' })
  if (error) return { error: 'Код не подошёл или истёк. Проверьте, для какого адреса он выдан.' }
  if (data.user && data.user.id !== user.id) {
    await client.auth.signOut({ scope: 'local' })
    await clearSessionCookies()
    redirect('/auth/sign-in')
  }
  revalidatePath('/account/settings')
  if (data.user?.email === user.new_email) redirect('/account/settings?notice=email-updated')
  return { message: 'Код принят. Подтвердите второй адрес, чтобы завершить смену.' }
}

export async function changePassword(_, form) {
  const { client } = await requireAccount({ readOnly: false })
  const password = field(form, 'password')
  const current = field(form, 'current_password')
  if (!strongPassword(password) || !current || Buffer.byteLength(current, 'utf8') > 72) {
    return { error: 'Введите действующий пароль и новый пароль от 12 символов.' }
  }
  // Supabase Auth enforces require_current_password for normal password updates.
  const updated = await client.auth.updateUser({ password, current_password: current })
  if (updated.error) return { error: 'Не удалось изменить пароль. Проверьте действующий и новый пароли.' }
  let revokeError
  try { revokeError = (await client.auth.signOut({ scope: 'global' })).error }
  finally { await clearSessionCookies() }
  redirect(revokeError ? '/auth/sign-in?notice=session' : '/auth/sign-in?notice=reset')
}
