'use client'

import { useState } from 'react'
import { Icon } from './make-brand'

export default function LoginPassword() {
  const [visible, setVisible] = useState(false)

  return <div className="password-field">
    <input id="login-password" name="password" type={visible ? 'text' : 'password'}
      autoComplete="current-password" maxLength={72} required />
    <button type="button" onClick={() => setVisible(!visible)}
      aria-controls="login-password" aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}>
      <Icon name="eye" size={17} />
    </button>
  </div>
}
