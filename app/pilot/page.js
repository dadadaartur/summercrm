import Link from 'next/link'
import ActionForm from '../../components/action-form'
import { authConfig } from '../../lib/supabase/config.mjs'
import { enterPilot } from './actions'

export const dynamic = 'force-dynamic'

export default function Pilot() {
  const config = authConfig()
  const accessForm = config && <ActionForm action={enterPilot} label="Открыть доступ">
    <label>Код доступа<input name="pilot_key" type="password" autoComplete="off" maxLength={128} required /></label>
  </ActionForm>
  return <main className="shell form-shell"><section className="panel">
    <h1>Тестовый доступ</h1>
    <p className="muted">Используйте вымышленные имена, фотографии и адреса, выделенные для пилота.</p>
    {config?.demoUserId ? <>
      <Link className="button" href="/auth/sign-in">Войти в тестовый аккаунт</Link>
      <details><summary>Доступ к регистрации</summary>{accessForm}</details>
    </> : accessForm}
    {!config && <p>Пилот пока закрыт.</p>}
    <nav className="auth-links"><Link href="/">На главную</Link></nav>
  </section></main>
}
