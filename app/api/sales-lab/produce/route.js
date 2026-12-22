import {produce} from '../../../../lib/sales-lab/http.mjs'
import {enabledSalesLab,salesStore} from '../../../../lib/sales-lab/store.mjs'
export const maxDuration=45
export async function POST(req){
 return produce(req,{enabled:enabledSalesLab(),secret:process.env.SALES_LAB_CRON_KEY,insert:events=>salesStore().insert(events),watermark:()=>salesStore().watermark(),mark:asOf=>salesStore().mark(asOf)})
}
