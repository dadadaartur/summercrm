import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeFixture} from '../scripts/sales-lab-fixture.mjs'
import {buildReport,metrics} from '../lib/sales-lab/report-v1.mjs'
import {dayInMSK,generateShift} from '../lib/sales-lab/generator.mjs'
import {enabledSalesLab} from '../lib/sales-lab/store.mjs'
const day=86400000
test('hand-computed independent oracle: early unserved not failure, excluded auto/missed, PBX dedup, 7-day window, null vs genuine 0',()=>{
 const date='2026-12-10', provider='bitrix24', mk=(id,kind,ts,details={},src='crm',lead='L')=>({event_id:id,account_id:'sales-lab-'+provider,provider,employee_id:'A',lead_id:lead,event_type:kind,source_kind:src,occurred_at:ts,received_at:ts,details})
 const e=(id,k,t,d,s,l)=>mk(id,k,date+'T'+t+'+03:00',d,s,l),lead={valid:true,cohort_day:date},c={outcome:'answered',direction:'outbound',original_call_id:'call-1',answered_at:date+'T09:05:00+03:00',talk_s:100,hold_s:12,wrapup_s:8},qs=(grade,critical)=>({criteria_scores:{needs:grade,accuracy:0,next_step:0,communication:0},critical_error:critical,reviewer_id:'qa',scale:100,contact_event_id:'c1'})
 const events=[e('l1','lead.created','09:00:00',lead),e('l2','lead.created','09:12:00',lead,'crm','M'),e('auto','email.sent','09:13:00',{human_generated:false,direction:'outbound',delivery_status:'sent'},'crm','M'),e('c1','call.completed','09:07:00',c,'telephony'),e('mirror','call.completed','09:07:01',c,'crm'),e('c2','call.completed','09:13:00',{outcome:'no_answer'},'telephony','M'),e('q1','qa.scored','10:00:00',qs(90,false),'quality'),e('q2','qa.scored','10:30:00',qs(80,true),'quality'),e('inv','survey.invited','10:15:00',{invitation_id:'s3'},'survey'),e('s1','survey.responded','10:30:00',{invitation_id:'s1',score:4,scale:5},'survey'),e('s2','survey.responded','10:40:00',{invitation_id:'s2',score:3,scale:5},'survey'),e('won','deal.won','15:00:00',{order_id:'won',status:'won'}),mk('late','deal.won','2026-12-17T09:12:00+03:00',{order_id:'late',status:'won'},'crm','M')]
 const rows=at=>buildReport({provider,date,asOf:at,events}).rows
 const early=rows(date+'T09:13:00+03:00');assert.equal(early[0].denominator,1);assert.equal(early[0].value,100)
 const closed=rows('2026-12-20T12:00:00+03:00'); assert.equal(closed.length,15)
 assert.deepEqual(closed.slice(0,5).map(x=>[x.metricKey,x.value,x.numerator,x.denominator,x.finalized]),[ ['sla_new_lead_pct',50,1,2,true],['aht_seconds',120,120,1,true],['lead_to_sale_pct',50,1,2,true],['qa_pct',45,90,2,true],['sci_pct',50,1,2,true]])
 assert.ok(closed.slice(5).every(x=>x.value===null&&!x.denominator&&!x.numerator))
 const wrong=[...events,{...events[0],event_id:'other',lead_id:'Z',provider:'amocrm',account_id:'sales-lab-amocrm'}];assert.deepEqual(buildReport({provider,date,asOf:'2026-12-21T12:00:00+03:00',events:wrong}).rows,closed)
 const tomorrow=(s,t)=>mk(s,'email.sent','2026-12-11T09:'+t+':00+03:00',{human_generated:true,direction:'outbound',delivery_status:'sent'})
 const overnight=(minutes)=>buildReport({provider,date,asOf:'2026-12-12T12:00:00+03:00',events:[e('x','lead.created','17:55:00',lead),tomorrow('y',minutes)]}).rows[0]
 assert.equal(overnight('05').value,100);assert.equal(overnight('06').value,0)
})
test('real HTTP → raw generator → embedded PostgreSQL → verified source reports / dashboard / replay / reopen', {timeout:90000}, async()=>{
 let c=Date.now()-day*10;const date=dayInMSK(c); c=Date.parse(date+'T12:00:00+03:00')
 const f=await makeFixture({clock:()=>c}),path='/api/sales-lab/v1/',hdr=t=>({authorization:'Bearer '+t})
 const get=(r,token=f.keys.api)=>fetch(f.url+r,{headers:hdr(token)})
 const produceNow=async()=>{const r=await fetch(f.url+'/api/sales-lab/produce',{method:'POST',headers:hdr(f.keys.writer)});assert.equal(r.status,200);return(await r.json()).generated}
 const report=async p=>{const r=await get(path+'reports?date='+date+'&provider='+p);assert.equal(r.status,200);return r.json()}
 try{
  assert.equal((await get(path+'catalog',f.keys.view)).status,401)
  assert.equal((await get('/sales-lab',f.keys.api)).status,401)
  assert.equal((await fetch(f.url+'/api/sales-lab/produce',{method:'POST',headers:hdr(f.keys.api)})).status,401)
  assert.equal((await get(path+'catalog?provider=unknown')).status,400)
  assert.equal((await get(path+'reports?date='+date)).status,409)
  const pre=await(await get(path+'catalog')).json();assert.deepEqual(pre.managers.map(x=>x.id),['A','B','C']);assert.equal(pre.ready,false);assert.equal(pre.firstReportDate,null)
  await assert.rejects(f.rpc('select * from hrdnk_sales_lab.completed_runs',[]),/permission denied/)
  await assert.rejects(f.rpc('select public.hrdnk_sales_lab_snapshot($1,$2,$3) v',[f.keys.dbWrite,'bitrix24',date]),/invalid key/)
  assert.ok(await produceNow()>0)
  const first=await report('bitrix24');assert.equal(first.rows.length,15);assert.equal(first.revision,c);assert.ok(first.rows.every(r=>!r.finalized))
  assert.equal(await produceNow(),0);assert.deepEqual(await report('bitrix24'),first)
  await f.reopen();assert.deepEqual(await report('bitrix24'),first)
  c=Date.parse(date+'T19:00:00+03:00')+day;assert.ok(await produceNow()>0)
  const partial=await report('bitrix24');assert.ok(partial.revision>first.revision)
  assert.equal(partial.rows.filter(r=>r.finalized).length,12);assert.ok(partial.rows.filter(r=>!r.finalized).every(r=>r.metricKey==='lead_to_sale_pct'))
  const basic={authorization:'Basic '+Buffer.from('demo:'+f.keys.view).toString('base64')}
  const web=await fetch(f.url+'/sales-lab?crm=bitrix24&day='+date,{headers:basic});assert.equal(web.status,200)
  const html=await web.text();for(const t of ['Журнал событий',...metrics.map(m=>m.label),'Алексей','Марина','Денис'])assert.ok(html.includes(t))
  c+=8*day;assert.ok(await produceNow()>0)
  const finished=await report('bitrix24');assert.ok(finished.finalized);assert.ok(finished.rows.every(r=>r.finalized))
  assert.deepEqual(finished.rows.filter(r=>r.metricKey!=='lead_to_sale_pct'),partial.rows.filter(r=>r.finalized))
  for(const p of ['bitrix24','amocrm']){
   const q=await report(p);assert.equal(q.provider,p);assert.ok(q.synthetic);assert.equal(q.nextCursor,null)
   for(const row of q.rows){assert.ok(row.denominator>0);assert.ok(row.value>=0);assert.ok(row.metricKey==='aht_seconds'||row.value<=100)}
  }
  c+=5*60000;await produceNow();assert.deepEqual((await report('bitrix24')).rows,finished.rows)
  const cat=await(await get(path+'catalog')).json();assert.equal(cat.ready,true);assert.ok(cat.firstReportDate)
  console.log('Verified HTTP + isolated PG: 3 manager × 5 KPI rows, two provider shapes, working dashboard, 0 duplicates, finalization 12+3, persisted reopen.')
 }finally{await f.close()}
})
test('distinct manager profiles and variable C over a fortnight; deterministic immutable IDs',()=>{
 const samples=[];for(let i=0;i<14;i++){const date=dayInMSK(Date.now()-i*day);const rows=generateShift('bitrix24',date)
 const count=p=>rows.filter(x=>x.employee_id===p&&x.source_kind==='telephony'&&x.details.outcome==='answered').length
 for(const key of ['A','B','C']){const calls=rows.filter(x=>x.employee_id===key&&x.source_kind==='telephony'&&x.details.outcome==='answered').map(x=>[Date.parse(x.details.answered_at),Date.parse(x.details.answered_at)+1000*(x.details.talk_s+x.details.hold_s+x.details.wrapup_s)]).sort((a,b)=>a[0]-b[0]);for(let k=1;k<calls.length;k++)assert.ok(calls[k][0]>=calls[k-1][1])}
 assert.ok(count('A')>=30&&count('B')<30);samples.push(count('C'));assert.deepEqual(rows,generateShift('bitrix24',date));assert.equal(new Set(rows.map(r=>r.event_id)).size,rows.length)}assert.ok(new Set(samples).size>=5)
 assert.equal(enabledSalesLab({}),false)
})
