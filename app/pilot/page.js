import Link from 'next/link'
import ActionForm from '../../components/action-form'
import AuthShell from '../../components/auth-shell'
import { Icon } from '../../components/make-brand'
import { authConfig } from '../../lib/supabase/config.mjs'
import { enterPilot } from './actions'

export const dynamic = 'force-dynamic'

export default function Pilot() {
  const config = authConfig()
  const accessForm = config && <ActionForm action={enterPilot} label="Открыть доступ" className="login-fields"
    submitIcon={<Icon name="arrow" size={17} />}>
    <label><span>Код доступа</span><input name="pilot_key" type="password" autoComplete="off" maxLength={128} required /></label>
  </ActionForm>
  return <AuthShell title="Тестовый доступ" eyebrow="ПИЛОТ HR ДНК"
    description="Используйте вымышленные имена, фотографии и адреса, выделенные для пилота.">
    {config?.demoUserId ? <>
      <Link className="sso-button" href="/auth/sign-in">Войти в тестовый аккаунт</Link>
      <details><summary>Доступ к регистрации</summary>{accessForm}</details>
    </> : accessForm}
    {!config && <p>Пилот пока закрыт.</p>}
    <nav className="auth-links"><Link href="/">На главную</Link></nav>
  </AuthShell>
}
