// Compiled Next app + official supabase-js transport + disposable SQL.
// The local HTTP adapter substitutes only PostgREST transport, never report/KPI values.
import assert from 'node:assert/strict'
import http from 'node:http'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {makeFixture} from './sales-lab-fixture.mjs'
import {dayInMSK} from '../lib/sales-lab/generator.mjs'
const f=await makeFixture(), pub='sb_publishable_fictional_local_tests_only', name='hrdnk_sales_lab_'
const calls=new Set(),allowed={
 status:['p_key'],snapshot:['p_key','p_provider','p_day'],watermark:['p_key'],append:['p_key','p_events'],mark:['p_key','p_asof'],
 read:['p_key','p_provider','p_from','p_after','p_limit','p_type']
}
const rpc=http.createServer(async(req,res)=>{try{
 const n=req.url.split('/').at(-1).slice(name.length),ks=Object.hasOwn(allowed,n)?allowed[n]:null
 if(!ks||req.method!=='POST'||req.url!=='/rest/v1/rpc/'+name+n||req.headers.apikey!==pub){res.writeHead(403);res.end();return}
 let text='';for await(const chunk of req){text+=chunk;if(text.length>1000000)throw Error('oversize')}
 const obj=JSON.parse(text),params=ks.map(k=>k==='p_events'?JSON.stringify(obj[k]):obj[k])
 const result=await f.rpc('SELECT public.'+name+n+'('+ks.map((k,i)=>'$'+(i+1)).join(',')+') v',params)
 calls.add(n);res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(result))
 }catch{res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({message:'local RPC failed'}))}})
await new Promise(r=>rpc.listen(0,'127.0.0.1',r))
const free=http.createServer();await new Promise(r=>free.listen(0,'127.0.0.1',r));const port=free.address().port;await new Promise(r=>free.close(r))
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{stdio:'ignore',env:{
 PATH:process.env.PATH,HOME:f.dir,TMPDIR:f.dir,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',
 HRDNK_SUPABASE_URL:'http://127.0.0.1:'+rpc.address().port,HRDNK_SUPABASE_PUBLISHABLE_KEY:pub,ENABLE_SALES_LAB:'true',
 SALES_LAB_VIEW_KEY:f.keys.view,SALES_LAB_API_KEY:f.keys.api,SALES_LAB_CRON_KEY:f.keys.writer,SALES_LAB_DB_READ:f.keys.dbRead,SALES_LAB_DB_WRITE:f.keys.dbWrite}})
const base='http://127.0.0.1:'+port,api='/api/sales-lab/v1/',h=key=>({authorization:'Bearer '+key})
try{
 let ready=false
 for(let i=0;i<80;i++){try{const r=await fetch(base+api+'catalog');if(r.status===401){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,150))}
 assert.equal(ready,true,'Next built route must be mounted and require credentials')
 const get=(route,key=f.keys.api)=>fetch(base+route,{headers:h(key)})
 const catalog=await get(api+'catalog');assert.equal(catalog.status,200);assert.equal((await catalog.json()).ready,false)
 const post=await fetch(base+'/api/sales-lab/produce',{method:'POST',headers:h(f.keys.writer)});assert.equal(post.status,200);assert.ok((await post.json()).generated>0)
 const date=dayInMSK(Date.now()-10*86400000)
 const before=await get(api+'reports?provider=amocrm&date='+date);assert.equal(before.status,200);const report=await before.json();assert.equal(report.rows.length,15);assert.ok(report.finalized)
 const copy=await(await get(api+'reports?provider=amocrm&date='+date)).json();assert.deepEqual(report,copy)
 const view=await fetch(base+'/sales-lab?crm=amocrm&day='+date,{headers:{authorization:'Basic '+Buffer.from('demo:'+f.keys.view).toString('base64')}})
 assert.equal(view.status,200);const html=await view.text();assert.ok(['Марина','Денис','Алексей','Доля довольных клиентов','Журнал событий'].every(x=>html.includes(x)))
 assert.equal((await get(api+'reports?date='+date,f.keys.writer)).status,401)
 console.log('Compiled Next routes: 401 unauthenticated, 200 real authenticated catalog/pull, 15 final rows, 0 changes on replay, 200 private department dashboard; PostgREST-compatible HTTP adapter exercised:',[...calls].join(','))
}finally{const closed=once(app,'exit').catch(()=>{});app.kill('SIGTERM');await Promise.race([closed,new Promise(r=>setTimeout(r,3000))]);rpc.closeAllConnections();rpc.close();await f.close()}
