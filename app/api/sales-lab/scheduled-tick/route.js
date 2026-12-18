import { handleSchedule } from '@vercel/schedules'
import { executeScheduledTick } from '../../../../lib/sales-schedule/private-tick.mjs'

// Only the Vercel schedule trigger may route to this function. Do not add a rewrite.
export const runtime = 'nodejs'
export const maxDuration = 105

export const POST = handleSchedule(async metadata => {
  // Preview may register and log native ticks, but cannot call either production
  // downstream even if the project's flag is accidentally also set in Preview.
  await executeScheduledTick(metadata, {
    env: process.env.VERCEL_ENV === 'production' ? process.env : {},
  })
})
