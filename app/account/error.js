'use client'

import Link from 'next/link'
import { Brand } from '../../components/make-brand'

export default function AccountError({ reset }) {
  return <main className="form-shell">
    <Link href="/" className="status-brand"><Brand /></Link>
    <section className="panel" role="alert">
      <h1>Кабинет временно недоступен</h1>
      <p>Не удалось загрузить данные. Попробуйте ещё раз.</p>
      <div className="actions">
        <button className="button" onClick={reset}>Повторить</button>
        <Link className="button secondary" href="/">На главную</Link>
      </div>
    </section>
  </main>
}
