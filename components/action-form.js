'use client'

import { useActionState, useEffect, useRef } from 'react'
import Script from 'next/script'

export default function ActionForm({ action, children, label, siteKey, secondary = false, className = '', submitIcon }) {
  const [state, dispatch, pending] = useActionState(action, null)
  const widget = useRef(null)
  const container = useRef(null)
  useEffect(() => {
    if (state && widget.current != null) window.turnstile?.reset(widget.current)
  }, [state])
  useEffect(() => () => {
    if (widget.current != null) {
      window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [])
  return <form className={`form ${className}`} action={dispatch}>
    {children}
    {siteKey && <>
      <div ref={container} />
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => {
        if (container.current && widget.current == null) {
          widget.current = window.turnstile?.render(container.current, { sitekey: siteKey })
        }
      }} />
    </>}
    {state?.error && <p className="feedback error" role="alert">{state.error}</p>}
    {state?.message && <p className="feedback success" role="status">{state.message}</p>}
    <button className={submitIcon ? 'primary-button' : secondary ? 'button secondary' : 'button'} disabled={pending}>
      <span>{pending ? 'Выполняется…' : label}</span>{submitIcon}
    </button>
  </form>
}
