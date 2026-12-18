import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash,randomBytes} from 'node:crypto'
import {mkdtemp,readFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import {PGlite} from '@electric-sql/pglite'
import {dashboard,produce,readSurface} from '../lib/sales-lab/http.mjs'
import {dayInMSK,generateShift,providers} from '../lib/sales-lab/generator.mjs'

const token=()=>randomBytes(32).toString('base64url'), hash=s=>createHash('sha256').update(s).digest('hex')
const second=60000,dayMs=24*3600000
test('Protected HTTP HRDNK source, durable synthetic-only journal, deterministic two shifts',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'hrdnk-sales-private-'))
 let pg=new PGlite(root), listener
 const [dbRead,dbWrite,apiKey,view,cron]=[token(),token(),token(),token(),token()]
 const last=dayInMSK(Date.now()-dayMs)
 const first=dayInMSK(Date.now()-2*dayMs)
 const t1=Date.parse(first+'T15:00:00Z'),t2=Date.parse(last+'T15:00:00Z')
 let now=t1
 const wait=async()=>{
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated;')
  await pg.exec(await readFile(new URL('../supabase/migrations/20261218141900_sales_lab_review.sql',import.meta.url),'utf8'))
  await pg.query('insert into hrdnk_sales_lab.control values(true,true,$1,$2)',[hash(dbRead),hash(dbWrite)])
 }
 try{
  await wait()
  const call=(cmd,args)=>pg.transaction(async tx=>{await tx.exec('set local role anon');return (await tx.query(cmd,args)).rows[0].v})
  await assert.rejects(call('select public.hrdnk_sales_lab_watermark($1) v',[dbRead]),/disabled or invalid key/)
  await assert.rejects(call('select (select count(*) from hrdnk_sales_lab.events) v',[]),/permission denied/)
  const read=({provider,from,after,limit,kind})=>call('select public.hrdnk_sales_lab_read($1,$2,$3,$4,$5,$6) v',[dbRead,provider,from,after,limit,kind])
  const ctrl={enabled:true,secret:cron,clock:()=>now,insert:list=>call('select public.hrdnk_sales_lab_append($1,$2) v',[dbWrite,JSON.stringify(list)]),watermark:()=>call('select public.hrdnk_sales_lab_watermark($1) v',[dbWrite])}
  listener=http.createServer(async(req,res)=>{
   const [,api,lab,provider,surface]=req.url.split('?')[0].split('/')
   const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers})
   const response=api==='sales-lab'?await dashboard(request,{enabled:true,secret:view,read,clock:()=>now}):
    api==='api'&&lab==='sales-lab'&&provider==='produce'?await produce(request,ctrl):
     await readSurface(request,{provider,surface},{enabled:true,apiKey,read,clock:()=>now})
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
  })
  await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve))
  const url='http://127.0.0.1:'+listener.address().port
  const get=(route,key=apiKey)=>fetch(url+route,{headers:{authorization:'Bearer '+key}})
  assert.equal((await get('/api/sales-lab/bitrix24/events',view)).status,401)
  assert.equal((await fetch(url+'/sales-lab')).status,401)
  const produceAt=async t=>{
   now=t
   const response=await fetch(url+'/api/sales-lab/produce',{method:'POST',headers:{authorization:'Bearer '+cron}})
   assert.equal(response.status,200)
   return (await response.json()).generated
  }
  assert.ok(await produceAt(t1)>0)
  assert.equal(await produceAt(t1),0)
  const old=pg
  await old.close();pg=new PGlite(root)
  assert.ok(await produceAt(t2)>0)
  assert.equal(await produceAt(t2),0)
  for(const p of providers){
   const start=first+'T06:00:00.000Z',records=[],keys=new Set()
   let cursor={from:start,after:''}
   while(cursor){
    const res=await get('/api/sales-lab/'+p+'/events?'+new URLSearchParams({...cursor,limit:'7'}))
    assert.equal(res.status,200)
    const page=await res.json();assert.equal(page.provider,p);assert.equal(page.synthetic,true)
    for(const ev of page.events){
     assert.ok(!keys.has(ev.event_id));keys.add(ev.event_id);records.push(ev)
     assert.equal(ev.provider,p);assert.equal(ev.account_id,'sales-lab-'+p)
    }
    cursor=page.next
   }
   assert.deepEqual(new Set(records.map(e=>e.event_type)),new Set(['lead.created','email.sent','call.completed','deal.won','qa.scored','survey.invited','survey.responded']))
   assert.equal(records.filter(e=>e.event_type==='lead.created').length,60)
   assert.ok(records.some(e=>e.event_type==='call.completed'&&[e.details.talk_s,e.details.hold_s,e.details.wrapup_s].every(Number.isFinite)))
   assert.ok(records.some(e=>e.event_type==='qa.scored'&&e.details.critical_error===true))
   assert.ok(records.some(e=>e.event_type==='survey.responded'&&e.details.invitation_id))
   const native=await get('/api/sales-lab/'+p+'/'+(p==='bitrix24'?'voximplant.statistic.get':'notes')+'?from='+start)
   assert.equal(native.status,200);const payload=await native.json()
   const row=p==='bitrix24'?payload.result[0]:payload._embedded.notes[0]
   assert.ok(p==='bitrix24'?row.CALL_ID:row.params.uniq)
   const page=await fetch(url+'/sales-lab?crm='+p,{headers:{authorization:'Basic '+Buffer.from('demo:'+view).toString('base64')}})
   assert.equal(page.status,200);assert.match(await page.text(),/Журнал событий/)
  }
  assert.notDeepEqual(generateShift('amocrm',first).filter(e=>e.employee_id==='C'&&e.event_type==='survey.responded').map(e=>e.details.score),
    generateShift('amocrm',last).filter(e=>e.employee_id==='C'&&e.event_type==='survey.responded').map(e=>e.details.score))
  console.log('HRDNK synthetic source: two shifts through independent HTTP, durable reopen, no duplicates, both native shapes, authenticated dashboard.')
 }finally{if(listener){listener.closeAllConnections();listener.close()}await pg.close()}
})
