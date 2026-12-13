import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import ActionForm from '../../../components/action-form'
import StableField from '../../../components/stable-field'
import { authConfig } from '../../../lib/supabase/config.mjs'
import { pilotAllowed } from '../../../lib/pilot.mjs'
import { confirmEmail, register, requestRecovery, resendEmail, resetPassword, signIn } from '../actions'

export const dynamic = 'force-dynamic'

const screens = {
  'sign-in': { title: 'Вход в HR ДНК', action: signIn, label: 'Войти', captcha: true },
  'sign-up': { title: 'Личный аккаунт', action: register, label: 'Получить код', captcha: true,
    description: 'Укажите имя и почту. Для регистрации не нужно указывать работодателя.' },
  confirm: { title: 'Подтверждение почты', action: confirmEmail, label: 'Подтвердить',
    description: 'Введите код из письма. Если письмо не пришло, запросите новый код.' },
  recover: { title: 'Восстановление пароля', action: requestRecovery, label: 'Получить код', captcha: true,
    description: 'Введите почту аккаунта, чтобы запросить код.' },
  reset: { title: 'Новый пароль', action: resetPassword, label: 'Сохранить пароль',
    description: 'Введите почту, код из письма и новый пароль.' },
}

function EmailInput({ login = false }) {
  return <label>{login ? 'Логин (электронная почта)' : 'Электронная почта'}
    <StableField name="email" type="email" autoComplete={login ? 'username' : 'email'} maxLength={254} required />
  </label>
}

function PasswordInput({ current = false, label = 'Пароль' }) {
  return <label>{label}
    <input name="password" type="password" autoComplete={current ? 'current-password' : 'new-password'}
      minLength={current ? undefined : 12} maxLength={72} required />
    {!current && <small>От 12 символов, не более 72 байт.</small>}
  </label>
}

export default async function AuthPage({ params, searchParams }) {
  const { screen } = await params
  if (!Object.hasOwn(screens, screen)) notFound()
  const page = screens[screen]
  const config = authConfig()
  const hasPilotCode = pilotAllowed(config, await cookies())
  if (!hasPilotCode && !(screen === 'sign-in' && config?.demoUserId)) return <main className="shell form-shell"><section className="panel">
    <h1>Тестовый доступ</h1><p>Для входа в пилот нужен код доступа.</p>
    <Link href={config ? '/pilot' : '/'}>{config ? 'Ввести код доступа' : 'На главную'}</Link>
  </section></main>
  const { notice } = await searchParams
  return <main className="shell form-shell">
    <section className="panel">
      <h1>{page.title}</h1>
      {page.description && <p className="muted">{page.description}</p>}
      <p className="compact muted">Тестовый режим. Используйте адрес, выделенный для пилота.</p>
      {screen === 'sign-in' && notice === 'reset' && <p className="feedback success" role="status">Пароль обновлён. Войдите снова.</p>}
      {screen === 'sign-in' && notice === 'session' && <p className="feedback error" role="status">Вход в этом браузере завершён. Закрытие остальных сессий подтвердить не удалось.</p>}
      <ActionForm action={page.action} label={page.label} siteKey={page.captcha ? config.siteKey : undefined}>
        {screen === 'sign-up' && <div className="field-pair">
          <label>Имя<StableField name="first_name" autoComplete="given-name" maxLength={80} required /></label>
          <label>Фамилия<StableField name="last_name" autoComplete="family-name" maxLength={80} required /></label>
        </div>}
        <EmailInput login={screen === 'sign-in'} />
        {(screen === 'confirm' || screen === 'reset') && <label>Код из письма
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} required />
        </label>}
        {screen === 'sign-in' && <PasswordInput current />}
        {screen === 'sign-up' && <PasswordInput />}
        {screen === 'reset' && <PasswordInput label="Новый пароль" />}
      </ActionForm>
      {screen === 'confirm' && <details>
        <summary>Запросить код повторно</summary>
        <ActionForm action={resendEmail} label="Отправить код" siteKey={config.siteKey} secondary>
          <EmailInput />
        </ActionForm>
      </details>}
      {hasPilotCode && <nav className="auth-links" aria-label="Действия с аккаунтом">
        {screen !== 'sign-in' && <Link href="/auth/sign-in">Войти</Link>}
        {screen !== 'sign-up' && <Link href="/auth/sign-up">Создать аккаунт</Link>}
        {(screen === 'sign-in' || screen === 'reset') && <Link href="/auth/recover">Восстановить пароль</Link>}
        {screen === 'sign-in' && <Link href="/auth/confirm">Подтвердить почту</Link>}
      </nav>}
    </section>
  </main>
}
