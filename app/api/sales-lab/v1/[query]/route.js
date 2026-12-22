import {serveReport} from '../../../../../lib/sales-lab/report-v1.mjs'
import {enabledSalesLab,salesStore} from '../../../../../lib/sales-lab/store.mjs'
export const dynamic='force-dynamic'
export async function GET(req,ctx){
 const {query}=await ctx.params
 return serveReport(req,query,{enabled:enabledSalesLab(),apiKey:process.env.SALES_LAB_API_KEY,status:()=>salesStore().status(),readSnapshot:args=>salesStore().snapshot(args)})
}
