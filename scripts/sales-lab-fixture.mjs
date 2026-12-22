// LOCAL ONLY. Disposable machine keys; independent HTTP and embedded PostgreSQL.
// No deployed DB, user accounts, existing env credentials or jobs are consulted.
import http from 'node:http'
import {mkdtemp,readFile,writeFile,chmod} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash,randomBytes} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {serveReport} from '../lib/sales-lab/report-v1.mjs'
import {showDepartment} from '../lib/sales-lab/dashboard-v1.mjs'
import {produce,readSurface} from '../lib/sales-lab/http.mjs'
export async function makeFixture({clock=Date.now}={}){
 const dir=await mkdtemp(path.join(os.tmpdir(),'hrdnk-source-fixture-'));await chmod(dir,0o700)
 let pg=new PGlite(path.join(dir,'pg')),listener
 const key=()=>randomBytes(32).toString('base64url'), hash=s=>createHash('sha256').update(s).digest('hex')
 const keys={api:key(),view:key(),writer:key(),dbRead:key(),dbWrite:key()}
 await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated;')
 for(const name of ['20261218141900_sales_lab_review.sql','20261222085500_sales_lab_readmodel.sql'])await pg.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'))
 await pg.query('INSERT INTO hrdnk_sales_lab.control VALUES(true,true,$1,$2)',[hash(keys.dbRead),hash(keys.dbWrite)])
 const rpc=(s,p)=>pg.transaction(async tx=>{await tx.exec('set local role anon');return(await tx.query(s,p)).rows[0].v})
 const store={
 readSnapshot:({provider,date})=>rpc('select public.hrdnk_sales_lab_snapshot($1,$2,$3) v',[keys.dbRead,provider,date]),
 status:()=>rpc('select public.hrdnk_sales_lab_status($1) v',[keys.dbRead]),
 read:({provider,from,after,limit,kind})=>rpc('select public.hrdnk_sales_lab_read($1,$2,$3,$4,$5,$6) v',[keys.dbRead,provider,from,after,limit,kind]),
 insert:events=>rpc('select public.hrdnk_sales_lab_append($1,$2) v',[keys.dbWrite,JSON.stringify(events)]),
 watermark:()=>rpc('select public.hrdnk_sales_lab_watermark($1) v',[keys.dbWrite]),
 mark:asOf=>rpc('select public.hrdnk_sales_lab_mark($1,$2) v',[keys.dbWrite,asOf])
 }
 listener=http.createServer(async(req,res)=>{try{
 const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers})
 const pathname=new URL(request.url).pathname, args={...store,enabled:true,clock}
 let reply
 if(req.method==='GET'&&pathname==='/sales-lab')reply=await showDepartment(request,{...args,secret:keys.view})
 else if(req.method==='GET'&&pathname.startsWith('/api/sales-lab/v1/'))reply=await serveReport(request,pathname.split('/').at(-1),{...args,apiKey:keys.api})
 else if(req.method==='POST'&&pathname==='/api/sales-lab/produce')reply=await produce(request,{...args,secret:keys.writer})
 else if(req.method==='GET'&&pathname.startsWith('/api/sales-lab/')){const [provider,surface]=pathname.split('/').slice(-2);reply=await readSurface(request,{provider,surface},{...args,apiKey:keys.api})}
 else reply=new Response(null,{status:404})
 res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()))
 }catch{res.writeHead(500);res.end('fixture failed')}})
 await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+listener.address().port
 return {url,keys,rpc,dir,store,async reopen(){await pg.close();pg=new PGlite(path.join(dir,'pg'))},async close(){listener.closeAllConnections();listener.close();await pg.close()}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const f=await makeFixture()
 const p=await fetch(f.url+'/api/sales-lab/produce',{method:'POST',headers:{authorization:'Bearer '+f.keys.writer}})
 if(!p.ok){await f.close();throw Error('Fixture did not produce facts: '+p.status)}
 const out=path.join(f.dir,'consumer.json')
 await writeFile(out,JSON.stringify({baseUrl:f.url,token:f.keys.api},{},2),{mode:0o600})
 console.log(JSON.stringify({loopback:f.url,consumerManifest:out,details:await p.json()}))
 const stop=async()=>{await f.close();process.exit(0)}
 process.once('SIGINT',stop);process.once('SIGTERM',stop)
}
