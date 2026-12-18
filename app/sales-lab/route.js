import {dashboard} from '../../lib/sales-lab/http.mjs'
import {enabledSalesLab,salesStore} from '../../lib/sales-lab/store.mjs'
export const dynamic='force-dynamic'
export function GET(req){
 return dashboard(req,{enabled:enabledSalesLab(),secret:process.env.SALES_LAB_VIEW_KEY,read:query=>salesStore().read(query)})
}
