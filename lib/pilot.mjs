import { createHmac, timingSafeEqual } from 'node:crypto'

export const pilotCookie = 'hrdnk-pilot'
export const pilotLifetimeSeconds = 12 * 60 * 60

function same(a, b) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

const signature = (key, expiry) => createHmac('sha256', key).update('hrdnk-pilot:' + expiry).digest('base64url')

export function pilotToken(config, supplied, timestamp = Date.now()) {
  if (!config?.pilotKey || !same(config.pilotKey, supplied)) return null
  const expiry = String(Math.floor(timestamp / 1000) + pilotLifetimeSeconds)
  return expiry + '.' + signature(config.pilotKey, expiry)
}

export function pilotAllowed(config, cookies, timestamp = Date.now()) {
  if (!config) return false
  if (config.local && !config.pilotKey) return true
  const token = cookies.get(pilotCookie)?.value || ''
  const [expiry, mac, extra] = token.split('.')
  if (extra !== undefined || !/^\d{10}$/.test(expiry) || !mac || !config.pilotKey) return false
  return Number(expiry) > Math.floor(timestamp / 1000) && same(signature(config.pilotKey, expiry), mac)
}

export function signInAllowed(config, cookies) {
  return Boolean(config?.demoUserId || pilotAllowed(config, cookies))
}

export function accountAllowed(config, cookies, user) {
  return Boolean(config && user?.id && user.email_confirmed_at && !user.is_anonymous &&
    (user.id === config.demoUserId || pilotAllowed(config, cookies)))
}
