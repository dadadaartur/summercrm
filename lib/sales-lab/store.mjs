import {databaseConfig} from '../supabase/config.mjs'
import {createClient} from '@supabase/supabase-js'
export function enabledSalesLab(env=process.env){
 const values=['SALES_LAB_VIEW_KEY','SALES_LAB_API_KEY','SALES_LAB_CRON_KEY','SALES_LAB_DB_READ','SALES_LAB_DB_WRITE'].map(k=>env[k])
 return env.ENABLE_SALES_LAB==='true'&&values.every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{32,100}$/.test(x))&&new Set(values).size===values.length
}
export function salesStore(env=process.env){
 const bound=databaseConfig(env)
 if(!bound)throw Error('Missing HRDNK database scope')
 const c=createClient(bound.url,bound.key,{auth:{persistSession:false,autoRefreshToken:false}})
 const rpc=async(name,args)=>{
  const {data,error}=await c.rpc(name,args)
  if(error)throw Error('Sales lab storage unavailable')
  return data
 }
 return {
  status:()=>rpc('hrdnk_sales_lab_status',{p_key:env.SALES_LAB_DB_READ}),
  mark:asOf=>rpc('hrdnk_sales_lab_mark',{p_key:env.SALES_LAB_DB_WRITE,p_asof:asOf}),
  snapshot:({provider,date})=>rpc('hrdnk_sales_lab_snapshot',{p_key:env.SALES_LAB_DB_READ,p_provider:provider,p_day:date}),
  read:({provider,from,after,limit,kind})=>rpc('hrdnk_sales_lab_read',{p_key:env.SALES_LAB_DB_READ,p_provider:provider,p_from:from,p_after:after,p_limit:limit,p_type:kind}),
  insert:events=>rpc('hrdnk_sales_lab_append',{p_key:env.SALES_LAB_DB_WRITE,p_events:events}),
  watermark:()=>rpc('hrdnk_sales_lab_watermark',{p_key:env.SALES_LAB_DB_WRITE}),
 }
}
