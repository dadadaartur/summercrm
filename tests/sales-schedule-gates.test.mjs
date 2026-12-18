import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {POST} from '../app/api/sales-lab/scheduled-tick/route.js'
import {executeScheduledTick} from '../lib/sales-schedule/private-tick.mjs'

const name='hrdnk-sales-pilot-v1'
const expression='*/15 5-15 * * *'
const scheduledAt=new Date('2026-12-19T05:00:00Z')
const clock=()=>Date.parse('2026-12-19T05:17:00Z')
const parsed={name,expression,source:'static',namespace:'default',executionId:'synthetic-schedule-test',scheduledAt}
const env={ENABLE_HRDNK_PRIVATE_COORDINATOR:'true',HRDNK_COORDINATOR_PRODUCER_KEY:'P'.repeat(48),HRDNK_COORDINATOR_RECEIVER_KEY:'R'.repeat(48)}
const request=header=>new Request('http://127.0.0.1/api/sales-lab/scheduled-tick',{method:'POST',headers:header})
const localSdkFixture={
 'ce-specversion':'1.0','ce-type':'com.vercel.schedule.v1beta','ce-source':'/schedule/default/'+name,
 'ce-id':parsed.executionId,'ce-vssscheduleid':'test-static-id','ce-vssschedulename':name,
 'ce-vssnamespace':'default','ce-vssscheduledat':scheduledAt.toISOString(),'ce-vssschedulesource':'static',
 'ce-vssexpression':expression,
}

test('exact Git deployment config adds only a private trigger and no legacy cron, alias or rewrite',async()=>{
 const cfg=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url)))
 assert.deepEqual(cfg.schedules,{[name]:{schedule:expression,timezone:'UTC',function:'api/sales-lab/scheduled-tick'}})
 assert.deepEqual(cfg.functions,{'app/api/sales-lab/scheduled-tick/route.js':{maxDuration:105,experimentalTriggers:[{type:'schedule/v1beta'}]}})
 for(const p of ['crons','routes','rewrites','redirects']) assert.equal(cfg[p],undefined)
})

test('real Next route: Preview cannot contact either downstream even if enabled and keys were mistakenly set',async t=>{
 const before=Object.fromEntries(['VERCEL_ENV',...Object.keys(env)].map(x=>[x,process.env[x]]))
 t.after(()=>{for(const [k,v] of Object.entries(before)) v===undefined ? delete process.env[k] : process.env[k]=v})
 Object.assign(process.env,env,{VERCEL_ENV:'preview'})
 t.mock.method(Date,'now',clock)
 t.mock.method(globalThis,'fetch',()=>assert.fail('Preview contacted downstream'))
 t.mock.method(console,'info',()=>{})
 assert.equal((await POST(request({}))).status,400)
 assert.equal((await POST(request(localSdkFixture))).status,200)
 process.env.VERCEL_ENV='production'
 delete process.env.ENABLE_HRDNK_PRIVATE_COORDINATOR
 assert.equal((await POST(request(localSdkFixture))).status,200)
})

test('late native tick remains eligible while wrong/expired windows never call either endpoint',async()=>{
 const fail=()=>assert.fail('network should not run')
 const options={env:{},clock,fetcher:fail,log:()=>{}}
 assert.equal((await executeScheduledTick(parsed,options)).status,'disabled')
 for (const [t,meta] of [
  ['2026-12-19T04:59:59Z',parsed],['2026-12-19T05:31Z',parsed],
  ['2026-12-20T05:00Z',parsed],['2026-12-19T05:17Z',{...parsed,source:'dynamic'}],
 ]) {
  await assert.rejects(executeScheduledTick(meta,{...options,clock:()=>Date.parse(t)}))
 }
})

test('source first, auth is separated, no sensitive log and replay reports zero',async()=>{
 const seen=[]
 const logs=[]
 let n=0
 const fetcher=async (url,options)=>{
  seen.push([url,options.method,options.headers.Authorization,options.redirect])
  if(url.startsWith('https://hrdnk.ru/'))return Response.json({scope:'synthetic only',generated:3})
  return Response.json({source:'hrdnk-sales-lab',provider:'amocrm',sourceEvents:30,counts:[{newAwards:n++===0 ? 1 : 0}],dummy:'not-in-log'})
 }
 const options={env,clock,fetcher,log:x=>logs.push(x)}
 assert.equal((await executeScheduledTick(parsed,options)).newAwards,1)
 assert.equal((await executeScheduledTick(parsed,options)).newAwards,0)
 assert.deepEqual(seen.slice(0,2),[
  ['https://hrdnk.ru/api/sales-lab/produce','POST','Bearer '+env.HRDNK_COORDINATOR_PRODUCER_KEY,'error'],
  ['https://arthurcrm.vercel.app/api/cron/hrdnk-sales-sync','POST','Bearer '+env.HRDNK_COORDINATOR_RECEIVER_KEY,'error'],
 ])
 assert.equal(logs.join(' ').includes('not-in-log'),false)
 assert.equal(logs.join(' ').includes(env.HRDNK_COORDINATOR_PRODUCER_KEY),false)
 assert.equal(JSON.parse(logs[0]).scheduled,'2026-12-19T05:00:00.000Z')
 assert.equal(JSON.parse(logs[0]).startedAt,'2026-12-19T05:17:00.000Z')
})
