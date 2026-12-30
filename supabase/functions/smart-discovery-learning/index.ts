import { createClient } from "npm:@supabase/supabase-js@2";
const API="https://bagvyr-api.megafunhousetv.workers.dev",DEX="https://api.dexscreener.com";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const num=(v:any):number|null=>v!==null&&v!==undefined&&(typeof v==="number"||(typeof v==="string"&&v.trim()!==""))&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const day=(t=Date.now())=>{const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Bratislava",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(t));const get=(type:string)=>p.find(x=>x.type===type)?.value;return get("year")+"-"+get("month")+"-"+get("day");};
const localHour=()=>Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Bratislava",hour:"2-digit",hourCycle:"h23"}).format(new Date()));
const json=(x:any,status=200)=>new Response(JSON.stringify(x),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const sigmoid=(z:number)=>1/(1+Math.exp(-Math.max(-30,Math.min(30,z))));
async function get(url:string,ms=12000){const r=await fetch(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(ms)});if(!r.ok)throw Error("HTTP "+r.status);return await r.json();}
function train(rows:any[]){
 const unique=new Map<string,any>();
 // One observation per mint to avoid leaking the same coin into train/validation.
 for(const r of rows.sort((a,b)=>Date.parse(a.entry_at)-Date.parse(b.entry_at))){
   const x=r.entry_features, start=num(r.entry_mc), end=num(r.horizon_mc), elapsed=Date.parse(r.horizon_at)-Date.parse(r.entry_at);
   if(unique.has(r.contract)||!Array.isArray(x)||x.length!==11||!x.every((v:any)=>typeof v==="number"&&Number.isFinite(v))||start===null||start<10000||start>25000||end===null||elapsed<864e5||elapsed>26*3600e3)continue;
   unique.set(r.contract,{x,y:end>start?1:0,at:r.entry_at});
 }
 const examples=[...unique.values()];
 const split=Math.floor(examples.length*.75), training=examples.slice(0,split), validation=examples.slice(split);
 const base:any={version:1,samples:examples.length,train_samples:training.length,validation_samples:validation.length,status:"collecting",target:"24h observed market cap direction", trained_at:new Date().toISOString()};
 if(training.length<80||validation.length<25||new Set(training.map(x=>day(Date.parse(x.at)))).size<3)return base;
 const positives=training.reduce((a,x)=>a+x.y,0), validPos=validation.reduce((a,x)=>a+x.y,0);
 if(positives<15||training.length-positives<15||validPos<5||validation.length-validPos<5)return {...base,status:"collecting_balanced_sample"};
 const mean=Array.from({length:11},(_,i)=>training.reduce((sum,r)=>sum+r.x[i],0)/training.length);
 const scale=mean.map((m,i)=>Math.max(.0001,Math.sqrt(training.reduce((sum,r)=>sum+(r.x[i]-m)**2,0)/training.length)));
 const standardize=(x:number[])=>x.map((v,i)=>Math.max(-5,Math.min(5,(v-mean[i])/scale[i])));
 const tr=training.map(r=>({x:standardize(r.x),y:r.y}));
 const baseRate=positives/training.length;
 const w=[Math.log(baseRate/(1-baseRate)),...Array(11).fill(0)];
 // L2-regularized logistic regression; feature inputs and labels are real observed snapshots.
 for(let epoch=0;epoch<240;epoch++){
  const g=Array(12).fill(0);
  for(const r of tr){const p=sigmoid(w[0]+r.x.reduce((s,v,i)=>s+w[i+1]*v,0));const err=p-r.y;g[0]+=err;for(let i=0;i<11;i++)g[i+1]+=err*r.x[i];}
  for(let i=0;i<12;i++)w[i]-=.08*(g[i]/tr.length+(i===0?0:.12*w[i]));
 }
 let brier=0, baseline=0, correct=0, baseCorrect=0;
 for(const r of validation){const x=standardize(r.x),p=sigmoid(w[0]+x.reduce((s,v,i)=>s+w[i+1]*v,0));brier+=(p-r.y)**2;baseline+=(baseRate-r.y)**2;correct+=Number((p>=.5?1:0)===r.y);baseCorrect+=Number((baseRate>=.5?1:0)===r.y);}
 brier/=validation.length;baseline/=validation.length;
 const metrics={validation_brier:brier,baseline_brier:baseline,validation_accuracy:correct/validation.length,baseline_accuracy:baseCorrect/validation.length};
 // Enable ranking only when the held-out future sample beats a constant baseline.
 if(!Number.isFinite(brier)||baseline-brier<.005)return {...base,...metrics,status:"validation_not_better"};
 return {...base,...metrics,status:"active",weights:w,mean,scale};
}
async function marketFor(rows:any[],preview=false){
 const pairMap=new Map<string,any>(), reached=new Set<string>(), failed=new Set<string>();
 const contracts=rows.map(r=>r.contract);
 for(let i=0;i<contracts.length;i+=90){
   const parts=[];for(let j=i;j<Math.min(i+90,contracts.length);j+=30)parts.push(contracts.slice(j,j+30));
   await Promise.all(parts.map(async group=>{
     try{const data=await get(DEX+"/tokens/v1/solana/"+group.join(","),10000);if(!Array.isArray(data))throw Error("Invalid response");group.forEach(c=>reached.add(c));for(const p of data){const ca=p.baseToken?.address;if(p.chainId!=="solana"||!group.includes(ca)||num(p.marketCap)===null)continue;const old=pairMap.get(ca);if(!old||(num(p.liquidity?.usd)??0)>(num(old.liquidity?.usd)??0))pairMap.set(ca,p);}}
     catch{group.forEach(c=>failed.add(c));}
   }));
 }
 const result=new Map<string,any>();
 for(const [ca,p] of pairMap)result.set(ca,{mc:num(p.marketCap),source:"DEX Screener",at:new Date().toISOString()});
 // If a pool disappeared or a token is bonding, try the existing market worker for a limited number per run.
 const missing=contracts.filter(c=>reached.has(c)&&!result.has(c));
 const fallback=missing.slice(0,preview?2:6);
 await Promise.all(fallback.map(async ca=>{try{const m=await get(API+"/api/board-market?ca="+ca,12000);const t=Date.parse(m.timestamp);if(m.success===true&&m.contractAddress===ca&&num(m.marketCapUsd)!==null&&Number.isFinite(t)&&Date.now()-t<150000&&t<=Date.now()+10000)result.set(ca,{mc:num(m.marketCapUsd),source:"RugInspect market fallback",at:new Date(t).toISOString()});}catch{}}));
 return {result,reached,failed,fallback};
}
Deno.serve(async req=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const supplied=req.headers.get("x-discovery-secret");if(!supplied||supplied.length!==72)return json({error:"Unauthorized"},401);
 const {data:secret,error:se}=await db.from("ri_smart_discovery_secret").select("token").eq("id",true).single();if(se||!secret||secret.token!==supplied)return json({error:"Unauthorized"},401);
 const {data:config,error:ce}=await db.from("ri_smart_discovery_config").select("collection_enabled").eq("id",true).single();if(ce||!config)return json({error:"Settings unavailable"},503);if(!config.collection_enabled)return json({paused:true});
 const request=await req.json().catch(()=>({})),hour=localHour(),preview=request.preview===true,today=preview?day(Date.now()+3600e3):hour===0?day(Date.now()-2*3600e3):day();
 if(!preview&&hour!==23&&hour!==0)return json({skipped:"Outside scheduled local review window"});
 if(preview){
   const [q,s,t]=await Promise.all([db.from("ri_sd_observations").select("contract,first_mc").eq("cohort_day",today).order("first_at").limit(15),db.rpc("ri_sd_daily_summary",{p_day:today}),db.from("ri_sd_observations").select("contract,entry_at,entry_mc,entry_features,horizon_at,horizon_mc").not("horizon_mc","is",null).gte("entry_at",new Date(Date.now()-60*864e5).toISOString()).order("entry_at",{ascending:false}).limit(1200)]);
   if(q.error||s.error||t.error)return json({error:"Preview query failed"},503);
   const m=await marketFor(q.data||[],true),model=train(t.data||[]);
   return json({preview:true,day:today,observed:s.data?.observed||0,checked_preview:m.result.size,model_status:model.status,samples:model.samples});
 }
 // Insert a single daily review, then atomically claim it; retries cannot duplicate outcomes.
 const ins=await db.from("ri_sd_daily_reviews").upsert({review_day:today,status:"running"},{onConflict:"review_day",ignoreDuplicates:true});
 if(ins.error)return json({error:"Review initialization failed"},503);
 const {data:lease,error:le}=await db.from("ri_sd_daily_reviews").update({status:"running",lease_until:new Date(Date.now()+240000).toISOString()}).eq("review_day",today).neq("status","complete").or("lease_until.is.null,lease_until.lt."+new Date().toISOString()).select("review_day").maybeSingle();
 if(le)return json({error:"Review lease failed"},503);if(!lease)return json({skipped:"Already complete or running"});
 try{
   const {data:rows,error:re}=await db.from("ri_sd_observations").select("contract,first_mc").eq("cohort_day",today).is("reviewed_at",null).order("first_at",{ascending:true}).limit(180);
   if(re)throw Error(re.message);
   if(rows?.length){
     const result=await marketFor(rows);
     // A provider outage stays pending for the next cron attempt; never interpret missing as zero.
     if(!result.reached.size)throw Error("All daily market batches unavailable");
     const observed:any[]=[];
     for(const r of rows){
       if(!result.reached.has(r.contract)&&!result.result.has(r.contract))continue;
       if(!result.result.has(r.contract)&&!result.fallback.includes(r.contract))continue;
       const m=result.result.get(r.contract);
       observed.push({contract:r.contract,cohort_day:today,reviewed_at:m?.at??new Date().toISOString(),review_mc:m?.mc??null,review_status:m?"measured":"unavailable",review_source:m?.source??"No current market-cap observation"});
     }
     // A single restricted invoker RPC patches only review fields on existing rows.
     const written=await db.rpc("ri_sd_record_review",{p_day:today,p_rows:observed});
     if(written.error)throw Error(written.error.message);
   }
   const {data:summary,error:sumError}=await db.rpc("ri_sd_daily_summary",{p_day:today});if(sumError||!summary)throw Error("Daily summary unavailable");
   if(summary.reviewed<summary.observed){
     await db.from("ri_sd_daily_reviews").update({status:"retry",report:summary}).eq("review_day",today);
     return json({ok:true,partial:true,observed:summary.observed,reviewed:summary.reviewed});
   }
   const {data:training,error:trError}=await db.from("ri_sd_observations").select("contract,entry_at,entry_mc,entry_features,horizon_at,horizon_mc").not("horizon_mc","is",null).gte("entry_at",new Date(Date.now()-60*864e5).toISOString()).order("entry_at",{ascending:false}).limit(1200);
   if(trError)throw Error(trError.message);
   const model=train(training||[]),at=new Date().toISOString();
   const publicModel={status:model.status,samples:model.samples,train_samples:model.train_samples,validation_samples:model.validation_samples,validation_brier:model.validation_brier??null,baseline_brier:model.baseline_brier??null,validation_accuracy:model.validation_accuracy??null,baseline_accuracy:model.baseline_accuracy??null,target:model.target};
   const report={...summary,...publicModel,finished_at:at,review_time:"23:00 Europe/Bratislava"};
   const save=await db.from("ri_sd_learning_state").update({model,summary:report,updated_at:at,last_review_day:today}).eq("id",true);
   if(save.error)throw Error("Learning state write failed");
   const finish=await db.from("ri_sd_daily_reviews").update({status:"complete",finished_at:at,report}).eq("review_day",today);if(finish.error)throw Error("Review state write failed");
   // Bound historical storage to 90 days; training uses at most the last 60 days.
   const cutoff=day(Date.now()-90*864e5);await db.from("ri_sd_observations").delete().lt("cohort_day",cutoff);await db.from("ri_sd_daily_reviews").delete().lt("review_day",cutoff);
   return json({ok:true,day:today,observed:summary.observed,reviewed:summary.reviewed,measured:summary.measured,up:summary.up,model_status:model.status,samples:model.samples});
 }catch(e){console.error("Smart Discovery daily review",String((e as Error).message).slice(0,250));await db.from("ri_sd_daily_reviews").update({status:"retry"}).eq("review_day",today);return json({error:"Daily review incomplete; will retry"},503);}
 finally{await db.from("ri_sd_daily_reviews").update({lease_until:null}).eq("review_day",today);}
});