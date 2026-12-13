import { Brand } from '../../components/make-brand'

export default function LoadingAccount() {
  return <main className="form-shell">
    <div className="status-brand"><Brand /></div>
    <p className="panel" role="status">Загружаем личный кабинет…</p>
  </main>
}
