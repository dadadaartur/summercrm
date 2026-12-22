import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runNativePilot,pilotName,expression} from '../lib/sales-lab/native-pilot.mjs'
import {POST} from '../api/hrdnk-sales-pilot.mjs'
const fixed=Date.parse('2026-12-22T09:00:00Z'), quarter=900000, day=86400000,iso=ms=>new Date(ms).toISOString()
function setup(){
 const env={HRDNK_SALES_PILOT_FROM:iso(fixed-quarter),HRDNK_SALES_PILOT_UNTIL:iso(fixed-quarter+day),HRDNK_SUPABASE_PROJECT_REF:'qmugcyhfjwmlrvyxvkrj',HRDNK_SUPABASE_URL:'https://qmugcyhfjwmlrvyxvkrj.supabase.co',VERCEL_ENV:'production',ENABLE_SALES_LAB:'true'}
 for(const [i,k] of ['VIEW_KEY','API_KEY','CRON_KEY','DB_READ','DB_WRITE'].entries())env['SALES_LAB_'+k]=('dummy-test-input-'+i+'-').repeat(3)
 const meta={name:pilotName,expression,namespace:'default',source:'static',executionId:'fixture-run',scheduleId:'fixture-schedule',scheduledAt:new Date(fixed)};let now=fixed+30000,status=null;const journal=new Map();let calls=0,marks=0
 const db={status:async()=>status,watermark:async()=>journal.size?{received_at:[...journal.values()].map(e=>e.received_at).sort().at(-1)}:null,
  insert:async entries=>{let n=0;for(const e of entries){assert(Date.parse(e.received_at)<=meta.scheduledAt);assert(['bitrix24','amocrm'].includes(e.provider));if(!journal.has(e.event_id)){journal.set(e.event_id,e);n++}}return n},mark:async asOf=>{status={asOf};marks++}}
 return {env,meta,journal,db,ctx:{env,clock:()=>now,storeFactory:()=>{calls++;return db}},setNow:t=>{now=t},get calls(){return calls},get marks(){return marks}}
}
test('Native production pilot rejects missing, stale, future & over-budget windows without touching the store',async()=>{
 for(const [start,end,now] of [[undefined,iso(fixed+day),fixed],[iso(fixed),undefined,fixed],[iso(fixed),iso(fixed+day+1),fixed],[iso(fixed+1),iso(fixed+day),fixed],[iso(fixed-day),iso(fixed),fixed],[iso(fixed),iso(fixed),fixed]]){const f=setup();Object.assign(f.env,{HRDNK_SALES_PILOT_FROM:start,HRDNK_SALES_PILOT_UNTIL:end});f.setNow(now);assert.equal((await runNativePilot(f.meta,f.ctx)).state,'outside_window');assert.equal(f.calls,0)}
 for(const off of [1,-1,quarter,-quarter*3]){const f=setup();f.meta.scheduledAt=new Date(fixed+off);assert.equal((await runNativePilot(f.meta,f.ctx)).state,'outside_slot');assert.equal(f.calls,0)}
})
test('Only the private static route on configured synthetic production is permitted',async()=>{
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url)));assert.deepEqual(config.functions['api/hrdnk-sales-pilot.mjs'].experimentalTriggers,[{type:'schedule/v1beta'}]);assert.deepEqual(Object.keys(config.schedules),[pilotName]);assert(!('path' in config.schedules[pilotName]));assert.equal(config.schedules[pilotName].schedule,expression);assert.equal(config.schedules[pilotName].jitter,15)
 assert.equal((await POST(new Request('https://example.invalid',{method:'POST'}))).status,400)
 for(const [key,val] of [['VERCEL_ENV','preview'],['ENABLE_SALES_LAB','false'],['HRDNK_SUPABASE_PROJECT_REF','wrong'],['HRDNK_SUPABASE_URL','https://unrelated.invalid']]){const f=setup();f.env[key]=val;await assert.rejects(runNativePilot(f.meta,f.ctx),/configuration/);assert.equal(f.calls,0)}
 for(const k of ['source','namespace','name','expression','scheduleId','executionId']){const f=setup();f.meta[k]='';await assert.rejects(runNativePilot(f.meta,f.ctx),/metadata/);assert.equal(f.calls,0)}
})
test('Late delivery materializes only due facts, replay no-ops; subsequent slot advances',async()=>{
 const f=setup();const v=await runNativePilot(f.meta,f.ctx);assert.ok(v.generated>1000);assert.equal(v.generated,f.journal.size);assert.equal(v.asOf,iso(fixed));const count=v.generated;assert.equal((await runNativePilot(f.meta,f.ctx)).state,'already_completed');assert.equal(f.journal.size,count);assert.equal(f.marks,1);f.meta.scheduledAt=new Date(fixed+quarter);f.setNow(fixed+quarter+600000);assert.equal((await runNativePilot(f.meta,f.ctx)).state,'processed');assert.equal(f.marks,2)
})
test('No mark if deadline expires mid-batch, or if source persistence fails',async()=>{
 const f=setup(),insert=f.db.insert;f.db.insert=async rows=>{const n=await insert(rows);f.setNow(Date.parse(f.env.HRDNK_SALES_PILOT_UNTIL));return n};await assert.rejects(runNativePilot(f.meta,f.ctx),/expired/);assert.equal(f.marks,0)
 const broken=setup();broken.db.insert=async()=>{throw Error('do not echo input')};await assert.rejects(runNativePilot(broken.meta,broken.ctx),/^Error: Synthetic pilot write failed or expired; inspect source watermark$/);assert.equal(broken.marks,0)
})
