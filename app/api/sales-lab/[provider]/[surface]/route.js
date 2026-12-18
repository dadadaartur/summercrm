import {readSurface} from '../../../../../lib/sales-lab/http.mjs'
import {enabledSalesLab,salesStore} from '../../../../../lib/sales-lab/store.mjs'
export const dynamic='force-dynamic'
export async function GET(req,ctx){
 return readSurface(req,await ctx.params,{enabled:enabledSalesLab(),apiKey:process.env.SALES_LAB_API_KEY,read:query=>salesStore().read(query)})
}
