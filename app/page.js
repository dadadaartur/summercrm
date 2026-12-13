import Link from 'next/link'
import { cookies } from 'next/headers'
import { authConfig } from '../lib/supabase/config.mjs'
import { pilotAllowed } from '../lib/pilot.mjs'

export default async function Home() {
  const config = authConfig()
  const enabled = pilotAllowed(config, await cookies())
  return <main className="shell">
    <section className="landing">
      <div className="landing-copy">
        <h1>HR ДНК</h1>
        <p>Экосистема управления людьми, командами и профессиональным развитием.</p>
        {enabled && <div className="actions">
          <Link className="button" href="/auth/sign-up">Создать аккаунт</Link>
          <Link className="button secondary" href="/auth/sign-in">Войти</Link>
        </div>}
        {!enabled && config && <div className="actions"><Link className="button secondary" href="/pilot">Тестовый доступ</Link></div>}
      </div>
      <div className="landing-art" aria-hidden="true"><i /><i /><i /><i /></div>
    </section>
  </main>
}
