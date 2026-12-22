import {showDepartment} from '../../lib/sales-lab/dashboard-v1.mjs'
import {enabledSalesLab,salesStore} from '../../lib/sales-lab/store.mjs'
export const dynamic='force-dynamic'
export function GET(req){
 return showDepartment(req,{enabled:enabledSalesLab(),secret:process.env.SALES_LAB_VIEW_KEY,readSnapshot:q=>salesStore().snapshot(q)})
}
