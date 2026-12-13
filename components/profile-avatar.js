'use client'

import { useActionState, useState } from 'react'
import Image from 'next/image'
import { saveAvatar } from '../app/account/actions'

export default function ProfileAvatar({ initials }) {
  const [state, dispatch, pending] = useActionState(saveAvatar, null)
  const [failed, setFailed] = useState(null)
  const revision = state?.avatarRevision || 0
  const url = '/account/avatar?v=' + revision
  return <section className="panel" aria-labelledby="photo-title">
    <h2 id="photo-title">Фотография</h2>
    <div className="photo">
      <span className="initials" aria-hidden="true">{initials}</span>
      {failed !== revision && <Image src={url} alt="Фотография профиля" unoptimized width={80} height={80}
        onError={() => setFailed(revision)} />}
    </div>
    <form action={dispatch} className="form">
      <label>Выбрать файл
        <input type="file" name="avatar" accept="image/jpeg,image/png,image/webp" required />
        <small>JPG, PNG или WebP до 2 МБ.</small>
      </label>
      {state?.error && <p className="feedback error" role="alert">{state.error}</p>}
      {state?.message && <p className="feedback success" role="status">{state.message}</p>}
      <button className="button secondary" disabled={pending}>{pending ? 'Загрузка…' : 'Обновить фото'}</button>
    </form>
  </section>
}
