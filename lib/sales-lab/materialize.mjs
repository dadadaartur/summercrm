import {readyEvents} from './generator.mjs'

// Produce facts only through the supplied clock; no network endpoint or credentials here.
export async function materializeSalesFacts({insert,watermark,mark},now){
  const current=await watermark()
  const boundary=current?new Date(current.received_at).toISOString():null
  const queue=readyEvents(now,16).sort((a,b)=>a.received_at.localeCompare(b.received_at)||a.event_id.localeCompare(b.event_id))
  // Batch in receipt order. Look back 5 minutes for tied timestamps / delayed facts; stable event ids make overlap safe.
  const scanFrom=boundary?new Date(Date.parse(boundary)-300000).toISOString():null
  const events=scanFrom?queue.filter(e=>e.received_at>=scanFrom):queue
  let generated=0
  for(let i=0;i<events.length;i+=200)generated+=await insert(events.slice(i,i+200))
  await mark(new Date(now).toISOString())
  return generated
}
