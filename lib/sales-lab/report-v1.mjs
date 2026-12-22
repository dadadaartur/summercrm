import {operators,providers,isDay,dayInMSK} from './generator.mjs'
import {equalKey} from './http.mjs'
const dayMs=86400000, minute=60000
export const timezone='Europe/Moscow', sourceId='hrdnk-sales-lab'
export const metrics=[
 ['sla_new_lead_pct','Новые лиды с ответом в срок','percent','higher'],
 ['aht_seconds','Среднее время обработки звонка (AHT)','seconds','lower'],
 ['lead_to_sale_pct','Новый лид → продажа за 7 дней','percent','higher'],
 ['qa_pct','Средняя оценка ОКК','percent','higher'],
 ['sci_pct','Доля довольных клиентов (SCI, 4–5 из 5)','percent','higher']
].map(([key,label,unit,direction])=>({key,label,unit,direction}))
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Authorization','X-Robots-Tag':'noindex'}
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers})
const ts=s=>Date.parse(s)
const msk=(day,time)=>ts(day+'T'+time+':00+03:00')
const num=(n,s=Infinity)=>Number.isFinite(n)&&n>=0&&n<=s
function dueAt(created){
 const day=dayInMSK(created),open=msk(day,'09:00'),close=msk(day,'18:00')
 let t=Math.max(created,open)
 if(t>=close)return open+dayMs+10*minute
 return t+10*minute<=close?t+10*minute:open+dayMs+(t+10*minute-close)
}
export function catalog(provider){return {schemaVersion:1,sourceId,synthetic:true,provider,timezone,managers:operators.map(({id,name,pattern})=>({id,name,profile:pattern})),metrics}}
export function buildReport({provider,date,asOf,events}){
 const seen=ts(asOf),day0=msk(date,'00:00')
 if(!num(seen)||!isDay(date)||!providers.includes(provider)||!Array.isArray(events))throw Error('invalid snapshot')
 const caps=[day0+dayMs+12*3600000,day0+8*dayMs+3*3600000]
 const facts=[...new Map(events.filter(e=>e.provider===provider&&e.account_id==='sales-lab-'+provider&&ts(e.received_at)<=seen).map(e=>[e.event_id,e])).values()]
 const rows=[]
 for(const m of operators){
  const pool=facts.filter(e=>e.employee_id===m.id)
  for(const metric of metrics){
   const cutoff=metric.key==='lead_to_sale_pct'?caps[1]:caps[0], upto=Math.min(seen,cutoff)
   const all=pool.filter(e=>ts(e.received_at)<=upto), daily=all.filter(e=>dayInMSK(ts(e.occurred_at))===date)
   const leads=new Map(daily.filter(e=>e.event_type==='lead.created'&&e.details.valid===true&&e.details.cohort_day===date).map(e=>[e.lead_id,e]))
   let n=0,d=0,ratio=true
   if(metric.key==='sla_new_lead_pct'){
    const first=new Map()
    for(const e of all){if(!leads.has(e.lead_id))continue
     const f=e.details;let when
     if(e.event_type==='email.sent'&&f.human_generated===true&&f.direction==='outbound'&&f.delivery_status==='sent')when=ts(e.occurred_at)
     else if(e.event_type==='call.completed'&&f.outcome==='answered'&&f.direction==='outbound')when=ts(f.answered_at)
     if(!num(when)||when<ts(leads.get(e.lead_id).occurred_at))continue
     first.set(e.lead_id,Math.min(first.get(e.lead_id)??Infinity,when))
    }
    for(const [id,e] of leads){const deadline=dueAt(ts(e.occurred_at)),r=first.get(id)
     if(r===undefined&&upto<deadline)continue
     d++;if(r!==undefined&&r<=deadline)n++
    }
   }else if(metric.key==='aht_seconds'){
    const calls=new Set();ratio=false
    for(const e of all){const f=e.details
     if(e.event_type!=='call.completed'||e.source_kind!=='telephony'||f.outcome!=='answered'||!f.original_call_id||!Number.isFinite(ts(f.answered_at))||dayInMSK(ts(f.answered_at))!==date||calls.has(f.original_call_id)||![f.talk_s,f.hold_s,f.wrapup_s].every(v=>num(v)))continue
     calls.add(f.original_call_id);n+=f.talk_s+f.hold_s+f.wrapup_s;d++
    }
   }else if(metric.key==='lead_to_sale_pct'){
    const won=new Set()
    for(const e of all){const f=e.details,lead=leads.get(e.lead_id)
     if(!lead||e.event_type!=='deal.won'||!f.order_id||f.status!=='won')continue
     const age=ts(e.occurred_at)-ts(lead.occurred_at)
     if(age>=0&&age<7*dayMs)won.add(e.lead_id)
    }n=won.size;d=leads.size
   }else if(metric.key==='qa_pct'){ratio=false
    for(const e of daily){const f=e.details
     if(e.event_type!=='qa.scored'||e.source_kind!=='quality'||!f.contact_event_id||!f.reviewer_id||f.scale!==100)continue
     const parts=['needs','accuracy','next_step','communication'].map(k=>f.criteria_scores?.[k]);if(!parts.every(v=>num(v,100)))continue
     const total=parts.reduce((a,b)=>a+b,0);if(total>100)continue;n+=f.critical_error?0:total;d++
    }
   }else{const used=new Set()
    for(const e of daily){const f=e.details
     if(e.event_type!=='survey.responded'||e.source_kind!=='survey'||!f.invitation_id||used.has(f.invitation_id)||!Number.isInteger(f.score)||f.score<1||f.score>5||f.scale!==5)continue
     used.add(f.invitation_id);d++;if(f.score>=4)n++
    }
   }
   const finalized=seen>=cutoff
   rows.push({managerId:m.id,metricKey:metric.key,value:d?Number(((ratio?100:1)*n/d).toFixed(2)):null,numerator:n,denominator:d,finalized,finalAt:new Date(cutoff).toISOString()})
  }
 }
 return {schemaVersion:1,sourceId,synthetic:true,provider,timezone,date,asOf:new Date(seen).toISOString(),revision:seen,finalized:rows.every(r=>r.finalized),rows,nextCursor:null}
}
export async function serveReport(request,surface,{enabled,apiKey,readSnapshot,status,clock=Date.now}){
 if(!enabled)return json({error:'source_disabled'},404)
 const auth=request.headers.get('authorization')??''
 if(!auth.startsWith('Bearer ')||!equalKey(auth.slice(7),apiKey))return json({error:'invalid_read_token'},401)
 const params=new URL(request.url).searchParams, provider=params.get('provider')??'bitrix24',date=params.get('date')
 if(!providers.includes(provider)||[...params.keys()].some(k=>!['provider',...(surface==='reports'?['date']:[])].includes(k))||params.getAll('provider').length>1||params.getAll('date').length>1)return json({error:'invalid_query'},400)
 if(surface==='catalog')try{const state=await status();return json({...catalog(provider),firstReportDate:state?.coverageStart??null,asOf:state?.asOf??null,ready:!!state?.asOf})}catch{return json({error:'source_storage_unavailable'},503)}
 if(surface!=='reports')return json({error:'unknown_surface'},404)
 const now=clock()
 if(!isDay(date)||date<dayInMSK(now-14*dayMs)||date>dayInMSK(now))return json({error:'invalid_report_date',message:'Отчёты доступны за сегодня и 14 предыдущих дней по МСК.'},400)
 try{
  const snapshot=await readSnapshot({provider,date})
  if(!snapshot?.asOf||!snapshot?.coverageStart||date<snapshot.coverageStart||date>dayInMSK(ts(snapshot.asOf)))return json({error:'no_complete_source_run',message:'Источник ещё не обработал эту дату.'},409)
  return json(buildReport({provider,date,...snapshot}))
 }catch{return json({error:'source_storage_unavailable'},503)}
}
