import {createHash,timingSafeEqual} from 'node:crypto'

const PRODUCER='https://hrdnk.ru/api/sales-lab/produce'
const RECEIVER='https://arthurcrm.vercel.app/api/cron/hrdnk-sales-sync'
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{32,100}$/.test(x)
const sha=x=>createHash('sha256').update(x).digest()
const int=x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0
const json=(body,code)=>new Response(JSON.stringify(body),{status:code,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}})
async function post(fetcher,url,secret,ms) {
 const response=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:'{}',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(ms)})
 if(!response.ok){response.body?.cancel().catch(()=>{});throw Error('Downstream declined')}
 const reader=response.body?.getReader()
 if(!reader)throw Error('Downstream returned no body')
 try{
  const decoder=new TextDecoder();let size=0,s=''
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)throw Error('Downstream returned an oversized body');s+=decoder.decode(value,{stream:true})}
  return JSON.parse(s+decoder.decode())
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export async function runHrdnkPipeline({enabled,producerKey,receiverKey,fetcher=fetch,clock=Date.now,scheduledAt}){
 if(enabled!=='true')return {status:'disabled'}
 if(!key(producerKey)||!key(receiverKey)||producerKey===receiverKey)return {status:'misconfigured'}
 const startedAt=new Date(clock()).toISOString()
 const scheduled=typeof scheduledAt==='string'&&Number.isFinite(Date.parse(scheduledAt))?new Date(scheduledAt).toISOString():undefined
 let generated
 try{
  const producer=await post(fetcher,PRODUCER,producerKey,48000)
  if(producer.scope!=='synthetic only'||!int(producer.generated))throw Error('Invalid production summary')
  generated=producer.generated
 }catch{return {status:'source-failed',startedAt,scheduled}}
 try{
  const receiver=await post(fetcher,RECEIVER,receiverKey,48000)
  if(receiver.source!=='hrdnk-sales-lab'||!['amocrm','bitrix24'].includes(receiver.provider)||!int(receiver.sourceEvents)||!Array.isArray(receiver.counts)||receiver.counts.length>9||receiver.counts.some(x=>!int(x.newAwards)))throw Error('Invalid receiver summary')
  return {status:'done',startedAt,scheduled,generated,events:receiver.sourceEvents,newAwards:receiver.counts.reduce((n,x)=>n+x.newAwards,0)}
 }catch{return {status:'import-failed',startedAt,scheduled,generated}}
}
// For a provider that cannot invoke a private function: a separately gated ingress.
// With Vercel's private schedule/v1beta, call runHrdnkPipeline directly inside handleSchedule.
export async function serveHrdnkPipeline(request,options){
 if(options.enabled!=='true')return json({status:'disabled'},404)
 if(request.method!=='POST')return json({status:'method'},405)
 const secret=options.ingressKey
 if(!key(secret)||[options.producerKey,options.receiverKey].includes(secret))return json({status:'misconfigured'},503)
 const received=/^Bearer ([A-Za-z0-9_-]{32,100})$/.exec(request.headers.get('authorization')??'')
 if(!received||!timingSafeEqual(sha(received[1]),sha(secret)))return json({status:'authorization'},401)
 const result=await runHrdnkPipeline(options)
 return json(result,result.status==='done'?200:503)
}
