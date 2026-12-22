import {createHash,timingSafeEqual} from 'node:crypto'
import {account,dayInMSK,eventKinds,isDay,operators,providers,readyEvents} from './generator.mjs'
const keyPattern=/^[\w-]{32,100}$/
const hash=input=>createHash('sha256').update(input).digest()
export function equalKey(got,expected){
 return typeof got==='string'&&typeof expected==='string'&&keyPattern.test(got)&&keyPattern.test(expected)&&timingSafeEqual(hash(got),hash(expected))
}
const common={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...common,'Content-Type':'application/json; charset=utf-8'}})
const surfaces={bitrix24:['events','crm.lead.list','crm.deal.list','voximplant.statistic.get'],amocrm:['events','leads','notes','lead-events']}
const timeISO=v=>typeof v==='string'&&v.length<=32&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null
const earth=24*3600000
const intOrNull=(value,min,max)=>typeof value==='string'&&/^\d+$/.test(value)&&Number(value)>=min&&Number(value)<=max?Number(value):null
export function toNative(provider,surface,rows){
 const info=rows.map(e=>{
  const owner=provider==='bitrix24'?100+e.employee_id.charCodeAt(0)-64:2000+e.employee_id.charCodeAt(0)-64
  const lead=e.lead_id
  if(provider==='bitrix24'){
   if(surface==='crm.lead.list')return {ID:lead,ASSIGNED_BY_ID:String(owner),STATUS_ID:'NEW',DATE_CREATE:e.occurred_at}
   if(surface==='crm.deal.list')return {ID:e.event_id,LEAD_ID:lead,ASSIGNED_BY_ID:String(owner),STAGE_ID:'WON',CLOSEDATE:e.occurred_at.slice(0,10),OPPORTUNITY:e.details.amount_rub}
   return {CALL_ID:e.details.original_call_id,PORTAL_USER_ID:owner,CALL_TYPE:'1',CALL_DURATION:e.details.duration_s,CALL_START_DATE:e.details.answered_at||e.occurred_at,CALL_FAILED_CODE:e.details.outcome==='answered'?'200':'304'}
  }
  if(surface==='leads')return {id:lead,responsible_user_id:owner,status_id:101,pipeline_id:1,created_at:Date.parse(e.occurred_at)/1000}
  if(surface==='lead-events')return {id:e.event_id,entity_id:lead,entity_type:'lead',type:'lead_status_changed',created_by:owner,created_at:Date.parse(e.occurred_at)/1000,value_after:[{lead_status:{id:142,pipeline_id:1}}]}
  return {id:e.event_id,entity_id:lead,note_type:'call_out',responsible_user_id:owner,created_at:Date.parse(e.occurred_at)/1000,
   params:{uniq:e.details.original_call_id,duration:e.details.duration_s}}
 })
 return provider==='bitrix24'?{result:info}:{_embedded:{[surface==='lead-events'?'events':surface]:info}}
}
function kindFor(provider,surface){
 if(surface==='events')return null
 if(surface==='crm.lead.list'||surface==='leads')return 'lead.created'
 if(surface==='crm.deal.list'||surface==='lead-events')return 'deal.won'
 return 'call.completed'
}
export async function readSurface(request,geo,{enabled,apiKey,read,clock=Date.now}){
 if(!enabled)return json({error:'not available'},404)
 const {provider,surface}=geo
 if(!providers.includes(provider)||!surfaces[provider].includes(surface))return json({error:'unknown source or surface'},404)
 const auth=request.headers.get('authorization')??''
 if(!auth.startsWith('Bearer ')||!equalKey(auth.slice(7),apiKey))return json({error:'authorization'},401)
 const url=new URL(request.url), now=clock()
 const from=url.searchParams.get('from')??new Date(now-8*earth).toISOString()
 const after=url.searchParams.get('after')??'', limit=intOrNull(url.searchParams.get('limit')??'100',1,250)
 if(!timeISO(from)||Date.parse(from)<now-15*earth||Date.parse(from)>now||limit==null||after.length>200||!/^[a-zA-Z0-9._\/-]*$/.test(after))return json({error:'invalid cursor'},400)
 try{
  const loaded=await read({provider,from:timeISO(from),after,limit:limit+1,kind:kindFor(provider,surface)})
  const rows=loaded.slice(0,limit),last=rows.at(-1),next=loaded.length>limit?{from:last.received_at,after:last.event_id}:null
  if(surface==='events')return json({schema:2,account:account(provider),provider,synthetic:true,eventKinds,events:rows,next})
  return json({...toNative(provider,surface,rows),next,synthetic:true})
 }catch{return json({error:'source unavailable'},503)}
}
export async function produce(request,{enabled,secret,insert,watermark=async()=>null,mark=async()=>{},clock=Date.now}){
 if(!enabled)return json({error:'not available'},404)
 const auth=request.headers.get('authorization')??''
 if(!auth.startsWith('Bearer ')||!equalKey(auth.slice(7),secret))return json({error:'authorization'},401)
 try{
  const now=clock(),current=await watermark()
  const boundary=current?timeISO(current.received_at):null
  const queue=readyEvents(now,16).sort((a,b)=>a.received_at.localeCompare(b.received_at)||a.event_id.localeCompare(b.event_id))
  // Batch in receipt order. Look back 5 minutes for tied timestamps / delayed facts; stable event ids make overlap safe.
  const scanFrom=boundary?new Date(Date.parse(boundary)-300000).toISOString():null
  const events=scanFrom?queue.filter(e=>e.received_at>=scanFrom):queue
  let generated=0
  for(let i=0;i<events.length;i+=200)generated+=await insert(events.slice(i,i+200))
  await mark(new Date(now).toISOString())
  return json({generated,scope:'synthetic only'})
 }catch{return json({error:'generation failed'},503)}
}
const escape=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[k])
const labels={'lead.created':'Новый лид','email.sent':'Письмо','call.completed':'Звонок','deal.won':'Продажа','qa.scored':'Проверка ОКК','survey.invited':'Запрос оценки','survey.responded':'Оценка клиента'}
export async function dashboard(request,{enabled,secret,read,clock=Date.now}){
 if(!enabled)return json({error:'not available'},404)
 let raw=''
 try{const h=request.headers.get('authorization')??'';if(h.startsWith('Basic '))raw=atob(h.slice(6))}catch{}
 if(!raw.startsWith('demo:')||!equalKey(raw.slice(5),secret))
  return new Response('Войдите в учебный отдел продаж.',{status:401,headers:{...common,'WWW-Authenticate':'Basic realm="HRDNK Synthetic Sales", charset="UTF-8"','Content-Type':'text/plain; charset=utf-8'}})
 const now=clock(), url=new URL(request.url), provider=url.searchParams.get('crm')||'bitrix24', day=url.searchParams.get('day')||dayInMSK(now)
 if(!providers.includes(provider)||!isDay(day)||day<dayInMSK(now-14*earth)||day>dayInMSK(now))return json({error:'invalid view'},400)
 try{
  const from=new Date(day+'T00:00:00+03:00').toISOString()
  const rows=(await read({provider,from,after:'',limit:250,kind:null})).filter(e=>dayInMSK(Date.parse(e.occurred_at))===day)
  const people=operators.map(p=>{
   const work=rows.filter(e=>e.employee_id===p.id)
   const n=new Set(work.filter(e=>e.event_type==='call.completed'&&e.details.outcome==='answered').map(e=>e.details.original_call_id)).size
   return '<article><strong>'+p.name+'</strong><p>'+p.pattern+'</p><p><b>'+n+'</b> состоявшихся разговоров</p></article>'
  }).join('')
  const list=rows.slice(-32).reverse().map(e=>'<tr><td>'+new Date(e.occurred_at).toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'})+'</td><td>'+escape(operators.find(p=>p.id===e.employee_id)?.name)+'</td><td>'+escape(labels[e.event_type])+'</td><td>'+escape(e.source_kind)+'</td></tr>').join('')
  return new Response('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HR ДНК · Отдел продаж</title><style>body{margin:0;background:#f4f7fb;color:#21314b;font:16px system-ui}main{max-width:980px;margin:auto;padding:20px}a{margin-right:12px;color:#245fad}h1{font-size:clamp(23px,6vw,36px)}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}article{padding:16px;background:white;border-radius:12px;border:1px solid #dce5f0}table{width:100%;border-collapse:collapse;font-size:.95rem}th,td{text-align:left;padding:8px;border-bottom:1px solid #dce5f0}</style><main><h1>Отдел продаж</h1><p>HR ДНК · '+escape(day)+' · 09:00–18:00 МСК · сотрудники и события вымышлены</p><p><a href="?crm=bitrix24&amp;day='+day+'">Битрикс24</a><a href="?crm=amocrm&amp;day='+day+'">amoCRM</a></p><p>Сейчас: <strong>'+(provider==='bitrix24'?'Битрикс24':'amoCRM')+'</strong></p><div class="row">'+people+'</div><h2>Журнал событий</h2><table><thead><tr><th>Время</th><th>Менеджер</th><th>Действие</th><th>Источник</th></tr></thead><tbody>'+list+'</tbody></table></main></html>',
   {headers:{...common,'Content-Type':'text/html; charset=utf-8'}})
 }catch{return json({error:'source unavailable'},503)}
}
