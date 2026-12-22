import {materializeSalesFacts} from './materialize.mjs'
import {enabledSalesLab,salesStore} from './store.mjs'

export const pilotName='hrdnk-sales-pilot-15m'
export const expression='*/15 * * * *'
const fixedProject='qmugcyhfjwmlrvyxvkrj',day=86400000,quarter=900000
const utc=v=>typeof v==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)?Date.parse(v):NaN

// Data credentials alone are never enough to arm a schedule. The date window is absolute (not a rolling TTL).
// scheduledAt is the nominal Vercel slot BEFORE jitter. A retry or late delivery cannot move that slot forward.
export async function runNativePilot(metadata,{env=process.env,clock=Date.now,storeFactory=salesStore}={}){
 const now=clock(),from=utc(env.HRDNK_SALES_PILOT_FROM),until=utc(env.HRDNK_SALES_PILOT_UNTIL)
 if(!Number.isFinite(from)||!Number.isFinite(until)||until<=from||until-from>day||now<from||now>=until)return {state:'outside_window'}
 if(env.VERCEL_ENV!=='production'||env.HRDNK_SUPABASE_PROJECT_REF!==fixedProject||![`https://${fixedProject}.supabase.co`,`https://${fixedProject}.supabase.co/`].includes(env.HRDNK_SUPABASE_URL)||!enabledSalesLab(env))throw Error('Pilot configuration did not match synthetic production')
 if(metadata?.source!=='static'||metadata?.namespace!=='default'||metadata?.name!==pilotName||metadata?.expression!==expression||!metadata.executionId||!metadata.scheduleId)throw Error('Unexpected scheduler metadata')
 const tick=metadata.scheduledAt instanceof Date?metadata.scheduledAt.getTime():NaN
 if(!Number.isFinite(tick)||tick%quarter!==0||tick<from||tick>=until||tick>now||now-tick>quarter*2)return {state:'outside_slot'}
 const db=storeFactory(env),last=await db.status()
 if(last?.asOf&&Date.parse(last.asOf)>=tick)return {state:'already_completed'}
 const beforeWrite=()=>{if(clock()>=until)throw Error('Pilot time window closed')}
 try{
  const generated=await materializeSalesFacts({watermark:db.watermark,insert:async rows=>{beforeWrite();return db.insert(rows)},mark:async asOf=>{beforeWrite();return db.mark(asOf)}},tick)
  return {state:'processed',asOf:new Date(tick).toISOString(),generated}
 }catch{throw Error('Synthetic pilot write failed or expired; inspect source watermark')}
}
