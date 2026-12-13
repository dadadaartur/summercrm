import Link from 'next/link'
import ActionForm from './action-form'
import StableField from './stable-field'
import AuthShell from './auth-shell'
import LoginPassword from './login-password'
import { Icon } from './make-brand'
import { signIn } from '../app/auth/actions'

export default function SignInScreen({ config, hasPilotCode, notice }) {
  const canSignIn = hasPilotCode || Boolean(config?.demoUserId)
  const accessHref = hasPilotCode ? '/auth/sign-up' : '/pilot'
  const accessLabel = hasPilotCode ? 'Создать аккаунт' : 'Доступ по коду'

  return <AuthShell title="Войти в HR ДНК" eyebrow="ДОБРО ПОЖАЛОВАТЬ"
    description="Продолжите работу со своим профессиональным профилем."
    footer={config && <>Нет аккаунта? <Link href={accessHref}>{accessLabel}</Link></>}>
    {canSignIn ? <>
      {notice === 'reset' && <p className="feedback success" role="status">Пароль обновлён. Войдите снова.</p>}
      {notice === 'session' && <p className="feedback error" role="status">Вход в этом браузере завершён. Закрытие остальных сессий подтвердить не удалось.</p>}
      <ActionForm action={signIn} label="Войти" siteKey={config.siteKey} className="login-fields"
        submitIcon={<Icon name="arrow" size={17} />}>
        <label>
          <span>Рабочая почта</span>
          <StableField name="email" type="email" autoComplete="username" maxLength={254} required />
        </label>
        <div className="login-password-group">
          <div className="login-field-heading">
            <label htmlFor="login-password">Пароль</label>
            {hasPilotCode && <Link href="/auth/recover">Восстановить</Link>}
          </div>
          <LoginPassword />
        </div>
      </ActionForm>
      <div className="form-divider"><span>или</span></div>
      <Link className="sso-button" href={hasPilotCode ? '/auth/confirm' : '/pilot'}>
        <span className="sso-symbol"><Icon name={hasPilotCode ? 'check' : 'lock'} size={12} /></span>
        {hasPilotCode ? 'Подтвердить почту' : 'Ввести код доступа'}
      </Link>
      <p className="privacy-note"><Icon name="lock" size={14} /> Данные защищены и принадлежат только вам</p>
      <p className="login-pilot-note">Тестовый режим. Используйте адрес, выделенный для пилота.</p>
    </> : config ? <>
      <p className="muted">Для входа в пилот нужен код доступа.</p>
      <Link className="primary-button" href="/pilot"><span>Ввести код доступа</span><Icon name="arrow" size={17} /></Link>
    </> : <p className="muted">Пилот пока закрыт.</p>}
  </AuthShell>
}
