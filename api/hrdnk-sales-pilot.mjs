import {handleSchedule} from '@vercel/schedules'
import {runNativePilot} from '../lib/sales-lab/native-pilot.mjs'

// Private Vercel function target; do not make a Next.js route or use a public path target.
export const POST=handleSchedule(async metadata=>{
 const result=await runNativePilot(metadata)
 console.info('hrdnk synthetic sales pilot',result.state,result.asOf??'',result.generated??0)
})
