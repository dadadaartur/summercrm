import Link from 'next/link'
import { authConfig } from '../lib/supabase/config.mjs'

export default function Home() {
  const enabled = !!authConfig()
  return <main className="shell">
    <section className="landing">
      <div className="landing-copy">
        <h1>HR ДНК</h1>
        <p>Экосистема управления людьми, командами и профессиональным развитием.</p>
        {enabled && <div className="actions">
          <Link className="button" href="/auth/sign-up">Создать аккаунт</Link>
          <Link className="button secondary" href="/auth/sign-in">Войти</Link>
        </div>}
      </div>
      <div className="landing-art" aria-hidden="true"><i /><i /><i /><i /></div>
    </section>
  </main>
}
