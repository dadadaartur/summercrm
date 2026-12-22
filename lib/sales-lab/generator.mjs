const dayMS=86400000
const mins=60000
const iso=n=>new Date(n).toISOString()
export const providers=['bitrix24','amocrm']
export const operators=[
 {id:'A',name:'Алексей',pattern:'Стабильный'},
 {id:'B',name:'Марина',pattern:'Развивается после обучения'},
 {id:'C',name:'Денис',pattern:'Переменная нагрузка'},
]
export const eventKinds=['lead.created','email.sent','call.completed','deal.won','qa.scored','survey.invited','survey.responded']
export const account=p=>'sales-lab-'+p
export const dayInMSK=ms=>iso(Number(ms)+3*3600000).slice(0,10)
export const isDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&iso(Date.parse(s)).slice(0,10)===s
const dayIndex=day=>Math.floor((Date.parse(day)-Date.UTC(2026,11,17))/dayMS)
const alternate=i=>((i%2)+2)%2
const pbx=[
 {A:[[180,210,270,300,330,330],[0,0,20,0,15,0],[20,30,35,30,35,25]],B:[[240,300,360,540,660],[0,15,30,60,45],[30,30,30,45,65]],C:[[120,150,180,210,240,300],[0,0,15,0,15,0],[15,30,30,30,30,45]]},
 {A:[[150,180,210,240,240,240],[0,0,0,15,0,15],[25,30,25,30,25,15]],B:[[240,270,300,330,360],[0,10,20,0,20],[30,35,25,35,25]],C:[[360,420,480,540,600],[0,30,60,45,65],[40,50,45,55,60]]},
]
const wins=[
 {A:[9,17,26,72],B:[18,73],C:[4,10,26,73]},
 {A:[9,17,27,73],B:[9,18,42],C:[18,50]},
]
const profiles=[
 {A:{fast:9,calls:6,h:270,quality:[93,92,95],survey:[5,5,4,4,5,3]},B:{fast:7,calls:5,h:420,quality:[75,71,79],survey:[5,4,3,3,2]},C:{fast:10,calls:6,h:200,quality:[94,91,95],survey:[5,4,5,4]}},
 {A:{fast:10,calls:6,h:210,quality:[99,95,96],survey:[5,4,5,4,3]},B:{fast:9,calls:5,h:300,quality:[83,88,89],survey:[5,5,4,2,2]},C:{fast:6,calls:5,h:480,quality:[85,85,0],survey:[5,2]}},
]
export function generateShift(provider,day){
 if(!providers.includes(provider)||!isDay(day))throw Error('Invalid simulation source')
 const parity=alternate(dayIndex(day)), model=profiles[parity], shift=Date.parse(day+'T06:00:00Z') // 09:00 MSK
 const events=[]
 const push=(id,person,lead,kind,at,detail,lag=0,source='crm')=>{
  events.push({event_id:[provider,day,person,id].join('/'),account_id:account(provider),provider,
   event_type:kind,occurred_at:iso(at),received_at:iso(at+lag*mins),
   employee_id:person,lead_id:lead,source_kind:source,details:detail})
  return events.at(-1).event_id
 }
 for(const {id:p} of operators){
  // Replays must be deterministic, but the third manager must not simply alternate two shifts.
  let dailyNoise=2166136261; for(const c of day+':'+p)dailyNoise=Math.imul(dailyNoise^c.charCodeAt(0),16777619)>>>0
  const base=model[p], scenario=p==='C'?{...base,fast:4+dailyNoise%7,quality:base.quality.map((v,j)=>v===0?0:Math.min(100,Math.max(28,v+(dailyNoise>>>(j*7))%19-9))),survey:base.survey.map((v,j)=>Math.max(1,Math.min(5,v+(dailyNoise>>>(j*3))%5-2)))}:base
  const seededDay=parity*13+(provider==='amocrm'?1:0)
  for(let i=1;i<=10;i++){
   const lead=[provider,day,p,'lead-'+i].join('/')
   const evening=p==='A'&&i===3&&parity===0
   const at=shift + (evening?535:(i-1)*40)*mins
   push('lead-'+i,p,lead,'lead.created',at,{status:'new',valid:true,cohort_day:day,channel:i%3===0?'web':'phone'})
   // Transparent edge cases: automatic replies and missed dials don't count as first human contact.
   if(i===1)push('auto-'+i,p,lead,'email.sent',at+mins,{human_generated:false,direction:'outbound',delivery_status:'sent'})
   const late=p==='A'&&parity===0?i===2:i>scenario.fast
   const responds=!(p==='B'&&i===10&&late)
   const delay=late?11:i===1?10:4+((i+seededDay)%5)
   const reply=evening?shift+dayMS+5*mins:at+delay*mins
   const isCall=(i<=scenario.calls||(p==='A'&&parity===0&&i===scenario.calls+1))&&i!==1&&!evening&&!(p==='A'&&parity===0&&i===2)
   if(late)push('miss-'+i,p,lead,'call.completed',at+4*mins,{direction:'outbound',outcome:'no_answer',duration_s:0,original_call_id:lead+'/miss',answered_at:null},0,'telephony')
   if(responds && !isCall)push('reply-'+i,p,lead,'email.sent',reply,{human_generated:true,direction:'outbound',delivery_status:'sent'})
   // Full synthetic PBX has explicit talk/hold/wrap-up; the CRM duration alone is not full AHT.
   const callSlot=(p==='A'&&parity===0&&i===scenario.calls+1)?2:i-1
   const shouldCall=(p==='A'&&parity===0&&evening)?false:(i<=scenario.calls||(p==='A'&&parity===0&&i===scenario.calls+1))
   let contact=null
   if(shouldCall){
    const answered=isCall?reply:evening?shift+dayMS+23*mins:reply+6*mins
    const [rawTalk,hold,wrap]=pbx[parity][p].map(x=>x[callSlot]),talk=p==='C'?Math.max(30,rawTalk+(dailyNoise>>>i)%73-36):rawTalk
    const info={direction:'outbound',outcome:'answered',duration_s:talk,original_call_id:lead+'/connected',
     answered_at:iso(answered),talk_s:talk,hold_s:hold,wrapup_s:wrap}
    contact=push('talk-'+i,p,lead,'call.completed',answered+talk*1000,info,i%3===0?3:0,'telephony')
    if(p==='B'&&i===1)push('mirror-'+i,p,lead,'call.completed',answered+talk*1000,info,5,'crm')
   }
   const reviewSlot=p==='A'&&parity===0&&i===scenario.calls+1?2:i-1
   if(reviewSlot<scenario.quality.length && contact){
    const grade=scenario.quality[reviewSlot],review=at+2*3600000
    const criteria={needs:Math.round(grade*.25),accuracy:Math.round(grade*.30),next_step:Math.round(grade*.25)}
    criteria.communication=grade-criteria.needs-criteria.accuracy-criteria.next_step
    push('review-'+i,p,lead,'qa.scored',review,{contact_event_id:contact,criteria_scores:criteria,critical_error:grade===0,reviewer_id:'qa-'+(i%2+1),scale:100},30,'quality')
   }
   if(responds&&i<=scenario.survey.length+1){
    const invite=push('invite-'+i,p,lead,'survey.invited',reply+45*mins,{contact_event_id:contact,channel:'email'},0,'survey')
    if(i<=scenario.survey.length)push('survey-'+i,p,lead,'survey.responded',reply+(55+i*7)*mins,{invitation_id:invite,score:scenario.survey[i-1],scale:5},4,'survey')
   }
   if(i<=(p==='C'?1+dailyNoise%wins[parity][p].length:wins[parity][p].length)){
    const when=shift+wins[parity][p][i-1]*3600000+i*mins
    push('sale-'+i,p,lead,'deal.won',when,{order_id:lead+'/order',status:'won',amount_rub:3500+i*100},i===4?180:0)
   }
   if(p==='A'&&parity===0&&i===5)push('late-sale-5',p,lead,'deal.won',at+7*dayMS+1000,
    {order_id:lead+'/order',status:'won',amount_rub:3900,arrived_after_conversion_window:true},1)
  }
  // Existing leads get genuine individual follow-up calls. Their totals differ by manager,
  // but they still enter full PBX AHT coverage; the volume target is a separate KPI.
  const followup=p==='A'?28:p==='B'?12:9+dailyNoise%23
  const previous=iso(Date.parse(day)-dayMS).slice(0,10)
  // Do not assign simultaneous calls to the same manager. Existing appointments take priority.
  const occupied=events.filter(e=>e.employee_id===p&&e.source_kind==='telephony'&&e.details.outcome==='answered')
   .map(e=>[Date.parse(e.details.answered_at),Date.parse(e.details.answered_at)+1000*(e.details.talk_s+e.details.hold_s+e.details.wrapup_s)]).sort((a,b)=>a[0]-b[0])
  for(let n=1;n<=followup;n++){
   const lead=[provider,previous,p,'lead-'+((n-1)%10+1)].join('/')
   let answered=shift+(16+n*16+(p==='A'?0:p==='B'?2:5))*mins
   const talk=200+(n*19)%120, hold=n%4===0?21:8, wrap=28+n%11
   const length=(talk+hold+wrap)*1000
   for(const [a,b] of occupied){if(a>=answered+length)break;if(b>answered&&a<answered+length)answered=b+5000}
   if(answered+length>shift+9*3600000)continue
   occupied.push([answered,answered+length]);occupied.sort((a,b)=>a[0]-b[0])
   push('follow-up-'+n,p,lead,'call.completed',answered+talk*1000,{
    direction:'outbound',outcome:'answered',duration_s:talk,original_call_id:day+'/'+p+'/follow-up/'+n,
    answered_at:iso(answered),talk_s:talk,hold_s:hold,wrapup_s:wrap,activity:'existing_lead_followup',
   },n%8===0?3:0,'telephony')
  }
 }
 return events.sort((a,b)=>a.received_at.localeCompare(b.received_at)||a.event_id.localeCompare(b.event_id))
}
export function readyEvents(now,days=8){
 const end=Number(now), isoNow=iso(end)
 return Array.from({length:days},(_,n)=>dayInMSK(end-n*dayMS)).flatMap(day=>providers.flatMap(p=>generateShift(p,day)))
  .filter(e=>e.received_at<=isoNow)
}
