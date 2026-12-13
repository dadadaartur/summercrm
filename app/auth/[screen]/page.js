import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import ActionForm from '../../../components/action-form'
import AuthShell from '../../../components/auth-shell'
import { Icon } from '../../../components/make-brand'
import SignInScreen from '../../../components/sign-in-screen'
import StableField from '../../../components/stable-field'
import { authConfig } from '../../../lib/supabase/config.mjs'
import { pilotAllowed } from '../../../lib/pilot.mjs'
import { confirmEmail, register, requestRecovery, resendEmail, resetPassword } from '../actions'

export const dynamic = 'force-dynamic'

const screens = {
  'sign-up': { title: 'Личный аккаунт', action: register, label: 'Получить код', captcha: true,
    description: 'Укажите имя и почту. Для регистрации не нужно указывать работодателя.' },
  confirm: { title: 'Подтверждение почты', action: confirmEmail, label: 'Подтвердить',
    description: 'Введите код из письма. Если письмо не пришло, запросите новый код.' },
  recover: { title: 'Восстановление пароля', action: requestRecovery, label: 'Получить код', captcha: true,
    description: 'Введите почту аккаунта, чтобы запросить код.' },
  reset: { title: 'Новый пароль', action: resetPassword, label: 'Сохранить пароль',
    description: 'Введите почту, код из письма и новый пароль.' },
}

function EmailInput() {
  return <label><span>Электронная почта</span>
    <StableField name="email" type="email" autoComplete="email" maxLength={254} required />
  </label>
}

function PasswordInput({ label = 'Пароль' }) {
  return <label><span>{label}</span>
    <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
    <small>От 12 символов, не более 72 байт.</small>
  </label>
}

export default async function AuthPage({ params, searchParams }) {
  const { screen } = await params
  if (screen !== 'sign-in' && !Object.hasOwn(screens, screen)) notFound()
  const config = authConfig()
  const hasPilotCode = pilotAllowed(config, await cookies())
  if (screen === 'sign-in') return <SignInScreen config={config} hasPilotCode={hasPilotCode} notice={(await searchParams).notice} />
  if (!hasPilotCode) return <AuthShell title="Тестовый доступ" description="Для входа в пилот нужен код доступа.">
    <Link className="sso-button" href={config ? '/pilot' : '/'}>{config ? 'Ввести код доступа' : 'На главную'}</Link>
  </AuthShell>

  const page = screens[screen]
  return <AuthShell title={page.title} eyebrow="ЛИЧНЫЙ АККАУНТ" description={page.description}>
      <p className="login-pilot-note">Тестовый режим. Используйте адрес, выделенный для пилота.</p>
      <ActionForm action={page.action} label={page.label} siteKey={page.captcha ? config.siteKey : undefined}
        className="login-fields" submitIcon={<Icon name="arrow" size={17} />}>
        {screen === 'sign-up' && <div className="field-pair">
          <label><span>Имя</span><StableField name="first_name" autoComplete="given-name" maxLength={80} required /></label>
          <label><span>Фамилия</span><StableField name="last_name" autoComplete="family-name" maxLength={80} required /></label>
        </div>}
        <EmailInput />
        {(screen === 'confirm' || screen === 'reset') && <label><span>Код из письма</span>
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} required />
        </label>}
        {screen === 'sign-up' && <PasswordInput />}
        {screen === 'reset' && <PasswordInput label="Новый пароль" />}
      </ActionForm>
      {screen === 'confirm' && <details>
        <summary>Запросить код повторно</summary>
        <ActionForm action={resendEmail} label="Отправить код" siteKey={config.siteKey} className="login-fields" secondary>
          <EmailInput />
        </ActionForm>
      </details>}
      <nav className="auth-links" aria-label="Действия с аккаунтом">
        <Link href="/auth/sign-in">Войти</Link>
        {screen !== 'sign-up' && <Link href="/auth/sign-up">Создать аккаунт</Link>}
        {screen === 'reset' && <Link href="/auth/recover">Восстановить пароль</Link>}
      </nav>
  </AuthShell>
}
