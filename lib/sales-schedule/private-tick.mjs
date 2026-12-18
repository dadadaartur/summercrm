import {runHrdnkPipeline} from './coordinator.mjs'

const scheduleName='hrdnk-sales-pilot-v1'
const cron='*/15 5-15 * * *'
const maxStartAgeMs=(15+15+1)*60*1000 // jitter + cadence + cold-start grace
const idPattern=/^[A-Za-z0-9._:-]{1,128}$/

export async function executeScheduledTick(meta,{env=process.env,clock=Date.now,fetcher=fetch,log=console.info}={}){
 const planned=meta?.scheduledAt
 if(meta?.name!==scheduleName||meta.source!=='static'||meta.namespace!=='default'||meta.expression!==cron||
    !idPattern.test(meta.executionId??'')||!(planned instanceof Date)||!Number.isFinite(planned.getTime())||
    planned.getUTCHours()<5||planned.getUTCHours()>15||planned.getUTCMinutes()%15!==0||
    planned.getUTCSeconds()!==0||planned.getUTCMilliseconds()!==0)throw Error('Unexpected HRDNK schedule metadata')
 const age=clock()-planned.getTime()
 if(age<0||age>=maxStartAgeMs)throw Error('HRDNK schedule outside its allowed dispatch window')
 const report=await runHrdnkPipeline({
  enabled:env.ENABLE_HRDNK_PRIVATE_COORDINATOR,producerKey:env.HRDNK_COORDINATOR_PRODUCER_KEY,
  receiverKey:env.HRDNK_COORDINATOR_RECEIVER_KEY,scheduledAt:planned.toISOString(),clock,fetcher
 })
 log(JSON.stringify({kind:'hrdnk_sales_schedule',executionId:meta.executionId,...report}))
 if(!['done','disabled'].includes(report.status))throw Error('HRDNK schedule failed: '+report.status)
 return report
}
