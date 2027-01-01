import { createClient } from "npm:@supabase/supabase-js@2";
import { hardGate, agentFeatures, researchFeatures, rankAgent, MAX_MC } from "./agent-model.mjs";
import { isResurgence, candidatePool } from "./resurgence.mjs";
import {projectSignals,domainFacts,attachDomain} from "./project-signals.mjs";
const API = "https://bagvyr-api.megafunhousetv.workers.dev";
const DEX = "https://api.dexscreener.com";
const GECKO = "https://api.geckoterminal.com/api/v2/networks/solana";
const CA = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MIN_MC = 10000, MAX_POOL = 240, RISK_FRESH = 60 * 60e3, MIN_SCORE=80, HOURLY_SCAN_LIMIT=60, CYCLE_SCAN_LIMIT=3;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {auth:{persistSession:false,autoRefreshToken:false}});
const num = (x:any):number|null => (x !== null && x !== undefined && (typeof x==="number" || (typeof x==="string" && x.trim()!=="")) && Number.isFinite(Number(x)) && Number(x)>=0) ? Number(x):null;
const signed=(x:any):number|null=>x!==null&&x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
function activity(c:any){
 const b=num(c.market?.buys_1h),s=num(c.market?.sells_1h),v=num(c.market?.volume_1h),change=signed(c.market?.price_change_1h);
 if(c.market?.source!=="DEX Screener"||b===null||s===null||v===null||change===null)return null;
 return {buys_1h:b,sells_1h:s,volume_1h_usd:v,price_change_1h:change,source:"DEX Screener primary liquidity pair"};
}
function activityRank(c:any){const a=activity(c);if(!a)return -1;return Math.log1p(a.buys_1h+a.sells_1h)*12+Math.log1p(a.volume_1h_usd)*6+Math.log1p(c.market?.liquidity??0)*2;}
const pct = (x:any):number|null => {const n=num(x);return n!==null&&n<=100?n:null};
const str = (v:any, max=120) => typeof v==="string"?v.slice(0,max):"";
const date = (x:any):number|null => {if(x===null||x===undefined||x==="")return null;const t=typeof x==="number"||/^\d{10,13}$/.test(String(x))?Number(x)*(Number(x)<1e11?1000:1):Date.parse(String(x));return Number.isFinite(t)&&t>0&&t<=Date.now()+60000?t:null};
const iso=(n:number|null)=>n===null?null:new Date(n).toISOString();
const localDay=(t=Date.now())=>{const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Bratislava",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(t));const get=(type:string)=>p.find(x=>x.type===type)?.value;return get("year")+"-"+get("month")+"-"+get("day");};
function complete(r:any){
  const age=date(r.created_at), checked=date(r.risk_at), market=date(r.market_at);
  return age!==null&&checked!==null&&market!==null&&Date.now()-checked<=RISK_FRESH&&Date.now()-market<=180000&&
    ["score","top10","bundlers","insiders","linked","ath_drop"].every(k=>pct(r[k])!==null)&&
    [r.market_cap_usd,r.liquidity_usd,r.volume_24h_usd].every(v=>num(v)!==null)&&r.market_cap_usd>=MIN_MC&&r.liquidity_usd>=1000&&r.volume_24h_usd>=1000&&
    ["migrated","bonding","migration_pending"].includes(r.launch?.status)&&
    (r.launch.status!=="bonding"||pct(r.launch.progress)!==null);
}
function featureVector(r:any):number[]|null{
 if(!complete(r)||r.market_cap_usd<10000||r.market_cap_usd>25000)return null;
 const age=(Date.now()-date(r.created_at)!)/864e5, mc=r.market_cap_usd;
 return [r.score/100,r.top10/100,r.bundlers/100,r.insiders/100,r.linked/100,r.ath_drop/100,Math.log(mc/10000),Math.log1p(Math.min(100,r.liquidity_usd/mc)),Math.log1p(Math.min(100,r.volume_24h_usd/mc)),Math.log1p(Math.min(1000,Math.max(0,age))),r.launch.status==="migrated"?1:r.launch.status==="bonding"?0:.5];
}
function learningRank(r:any,m:any):number|null{
 if(m?.status!=="active"||m.version!==1||!Array.isArray(m.weights)||m.weights.length!==12||!Array.isArray(m.mean)||m.mean.length!==11||!Array.isArray(m.scale)||m.scale.length!==11)return null;
 const x=featureVector(r);if(!x)return null;
 const z=x.reduce((s,v,i)=>s+m.weights[i+1]*Math.max(-5,Math.min(5,(v-m.mean[i])/Math.max(.0001,m.scale[i]))),m.weights[0]);
 return Number.isFinite(z)?1/(1+Math.exp(-Math.max(-30,Math.min(30,z)))):null;
}
const json=(x:any,status=200)=>new Response(JSON.stringify(x),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
async function fetchJSON(url:string,ms=12000){const r=await fetch(url,{headers:{"accept":"application/json"},signal:AbortSignal.timeout(ms)});if(!r.ok)throw Error("HTTP "+r.status);return await r.json();}
function validLaunch(d:any,ca:string){
  if(d?.success!==true || d.contract!==ca)return null;
  if(d.status==="migrated" && (CA.test(d.migrated_pool||"") || (d.migration_verified===true&&d.source==="Solana LaunchLab PoolState"&&CA.test(d.launch_pool||""))))return {status:"migrated",progress:null,at:d.fetched_at||null,source:str(d.source)};
  const t=date(d.fetched_at);
  if(t===null||Date.now()-t>5*60e3)return null;
  if(d.status==="bonding"&&pct(d.progress_percent)!==null)return {status:"bonding",progress:pct(d.progress_percent),at:iso(t),source:str(d.source)};
  if(d.status==="migration_pending")return {status:"migration_pending",progress:null,at:iso(t),source:str(d.source)};
  return null;
}
function riskData(a:any,ca:string){
  if(a?.success!==true||a.contractAddress!==ca||a.token?.contractAddress!==ca)return null;
  const score=pct(a.score?.score), t=date(a.timestamp);
  if(t===null||Date.now()-t>RISK_FRESH||a.dataCompleteness?.canScore!==true)return null;
  const info=a.providerTokenInfo?.token_info||{}, h=a.holderAnalysis||{};
  const top10=pct(h.adjusted?.top10Concentration??h.top10Concentration??a.binanceHolderConcentration?.top10_percent);
  const bundlers=pct(info.bundler_holding_percent), insiders=pct(info.insider_holding_percent);
  // Same largest-connected-network interpretation as the scanner. Never sum potentially overlapping groups.
  const network=a.insiderAnalysis, supply=num(a.token.supplyFormatted)??(((num(a.token.supply)??0)>0&&Number.isInteger(Number(a.token.decimals))&&Number(a.token.decimals)>=0&&Number(a.token.decimals)<=18)?num(a.token.supply)!/10**Number(a.token.decimals):null);
  const groups=Array.isArray(network?.networks)?network.networks:null;
  let linked:number|null=null;
  if(groups&&supply!==null&&supply>0){
    const values=groups.map((g:any)=>{const amount=num(g?.currentHolding);return amount===null?null:pct(amount/supply*100)});
    if(groups.length>0&&values.every((x:any)=>x!==null))linked=Math.max(...values);
    if(groups.length===0&&num(network.insidersDetected)===0&&network.source)linked=0;
  }
  const ageDays=num(a.score?.breakdown?.find((x:any)=>x.metric==="Age (days)")?.value);
  const created=date(a.token?.createdTimestamp)??(ageDays!==null?t-ageDays*864e5:null);
  const peak=num(a.market?.peakMarketCap);
  const athComplete=a.market?.athHistoryComplete===true&&a.market?.athEstimated!==true;
  return {score,top10,bundlers,insiders,linked,peak:athComplete&&peak!==null&&peak>0?peak:null,ath_source:str(a.market?.athSource),created_at:iso(created),checked_at:iso(t),score_missing:Array.isArray(a.score?.missing)?a.score.missing.length:null};
}
async function run(previous:any){
 const now=Date.now(), sources:any[]=[];
 const day=localDay(now+3600e3), sinceDay=localDay(now-2*864e5+3600e3);
 const previousByCa=new Map<string,any>((Array.isArray(previous?.items)?previous.items:[]).map((x:any)=>[x.contract,x]));
 const map=new Map<string,any>();
 function add(x:any,source:string,priority:number){
   const ca=x?.contract??x?.tokenAddress??x?.ca;
   if(!CA.test(ca||""))return;
   const existing=map.get(ca)||{contract:ca,sources:[],priority:0};
   const name=str(x.name), symbol=str(x.symbol), image=str(x.image_url??x.icon,500);
   if(name&&!existing.name)existing.name=name;
   if(symbol&&!existing.symbol)existing.symbol=symbol;
   if(image&&!existing.image_url)existing.image_url=image;
   if(source==="DEX Screener profiles"&&typeof x.description==="string"&&/\b(?:meme\s*coin|memecoin|meme\s*token)\b/i.test(x.description)&&!/\b(?:not|no)\s+(?:a\s+)?(?:meme\s*coin|memecoin|meme\s*token)\b/i.test(x.description)){existing.category??="Meme / Community";existing.category_evidence??="Project self-description on DEX Screener";existing.category_at??=new Date().toISOString();}
   if(!existing.sources.includes(source))existing.sources.push(source);
   existing.priority=Math.max(existing.priority,priority);
   const ct=date(x.token_created_at??x.created_at);
   if(ct!==null)existing.created_at=iso(ct);
   const launch=validLaunch(x.launch_data??x.launch,ca);
   if(launch&&(!existing.launch||existing.launch.status!=="migrated"))existing.launch=launch;
   const checked=date(x.score_measured_at??x.inspected_at);
   if(pct(x.score)!==null&&checked!==null&&(!existing.score_at||checked>Date.parse(existing.score_at))){existing.hint_score=pct(x.score);existing.score_at=iso(checked);}
   if(source.includes("GeckoTerminal")&&x.pool_stats){
     const old=existing.pool_stats;
     if(!old||(num(x.pool_stats.liquidity)??-1)>(num(old.liquidity)??-1))existing.pool_stats=x.pool_stats;
   }
   if(x.market_checked_at||x.measured_at||x.last_checked_at){
     const time=date(x.market_checked_at??x.measured_at??x.last_checked_at);
     if(time!==null&&now-time<=150000&&(!existing.market||time>Date.parse(existing.market.at))){
       existing.market={mc:num(x.market_cap_usd),liquidity:num(x.liquidity_usd),volume:num(x.volume_24h_usd),at:iso(time),source};
     }
   }
   map.set(ca,existing);
 }
 async function collect(name:string,fn:()=>Promise<any[]>,priority:number){
   try {const rows=await fn();if(!Array.isArray(rows))throw Error("invalid response");for(const a of rows)add(a,name,priority);sources.push({name,count:rows.length,ok:true});}
   catch(e){sources.push({name,count:0,ok:false,error:str((e as Error).message,100)});}
 }
 function geckoRows(data:any){
   const at=new Date().toISOString();
   return (data?.data??[]).map((x:any)=>{const a=x.attributes??{};const mc=num(a.market_cap_usd), liq=num(a.reserve_in_usd), vol=num(a.volume_usd?.h24);
    return {contract:x.relationships?.base_token?.data?.id?.replace(/^solana_/,""),name:a.name?.split(" / ")[0],pool_stats:{liquidity:liq,volume:vol,at},...(mc!==null&&liq!==null&&vol!==null?{market_cap_usd:mc,liquidity_usd:liq,volume_24h_usd:vol,measured_at:at}:{})};});
 }
 async function query(table:string,build:(q:any)=>any){const {data,error}=await build(db.from(table));if(error)throw Error(error.message);return data||[]}
 await Promise.all([
 collect("On-chain discovery",async()=>{const {data,error}=await db.rpc("ri_sd_kol_candidates");if(error)throw Error("On-chain discovery unavailable");return (Array.isArray(data)?data:[]).slice(0,20).map((r:any)=>({contract:r.contract}));},101),
 collect("RugInspect Trending",async()=>{const rows=await query("ruginspect_main_trending",q=>q.select("board,items,updated_at"));return rows.flatMap(x=>Array.isArray(x.items)?x.items.map((i:any)=>({...i,measured_at:i.measured_at??x.updated_at})):[]);},100),
 collect("RugInspect Inspected",async()=>{const rows=await query("ri_inspected_tokens",q=>q.select("contract,score,inspected_at,payload,launch_data").gte("score",78).order("inspected_at",{ascending:false}).limit(150));return rows.map(x=>({...x.payload,...x}));},90),
 collect("RugInspect catalog",()=>query("ri_token_catalog",q=>q.select("contract,name,symbol,image_url,market_cap_usd,market_checked_at,last_seen_at").gte("market_cap_usd",MIN_MC).order("market_checked_at",{ascending:false,nullsFirst:false}).limit(150)),65),
 collect("RugInspect discovery archive",()=>query("ruginspect_trending_candidates",q=>q.select("contract,name,symbol,image_url,market_cap_usd,liquidity_usd,volume_24h_usd,token_created_at,last_checked_at,discovery_source").gte("market_cap_usd",MIN_MC).order("last_seen_at",{ascending:false,nullsFirst:false}).limit(100)),30),
 collect("RugInspect older archive",()=>{const page=Math.floor(now/120000)%5;return query("ruginspect_trending_candidates",q=>q.select("contract,name,symbol,image_url,token_created_at,market_cap_usd").gte("market_cap_usd",MIN_MC).lte("market_cap_usd",MAX_MC).lt("token_created_at",new Date(now-7*864e5).toISOString()).order("token_created_at",{ascending:false}).order("contract").range(page*100,page*100+99));},55),
 collect("RugInspect older catalog",()=>{const page=Math.floor(now/120000)%6;return query("ri_token_catalog",q=>q.select("contract,name,symbol,image_url,market_cap_usd,last_seen_at").gte("market_cap_usd",MIN_MC).lte("market_cap_usd",MAX_MC).lt("last_seen_at",new Date(now-7*864e5).toISOString()).order("last_seen_at",{ascending:false}).order("contract").range(page*100,page*100+99));},45),
 collect("DEX Screener profiles",async()=> (await fetchJSON(DEX+"/token-profiles/latest/v1")).filter((x:any)=>x.chainId==="solana"),82),
 collect("DEX Screener boosts",async()=> (await fetchJSON(DEX+"/token-boosts/latest/v1")).filter((x:any)=>x.chainId==="solana"),78),
 collect("GeckoTerminal trending",async()=>geckoRows(await fetchJSON(GECKO+"/trending_pools?page=1")),85),
 collect("GeckoTerminal new pools",async()=>geckoRows(await fetchJSON(GECKO+"/new_pools?page=1")),83),
 collect("Pump.fun pools via GeckoTerminal",async()=>geckoRows(await fetchJSON(GECKO+"/dexes/pump-fun/pools?page=1")),86),
 collect("PumpSwap pools via GeckoTerminal",async()=>geckoRows(await fetchJSON(GECKO+"/dexes/pumpswap/pools?page=1")),84)
 ]);
 const riskRows=await query("ri_smart_discovery_risk",q=>q.select("contract,checked_at,data").gte("checked_at",new Date(now-8*3600e3).toISOString()).order("checked_at",{ascending:false}).limit(550));
 const riskMap=new Map(riskRows.map(x=>[x.contract,x]));
 // Preserve previously qualified candidates while they remain in the current market refresh universe.
 for(const x of (Array.isArray(previous?.items)?previous.items:[]))if(riskMap.has(x.contract)&&date(x.market_at)!==null&&now-date(x.market_at)!<20*60e3){
  add({...x,launch:x.launch}, "Previous discovery",x.score>=MIN_SCORE?95:45);
 }
 // Hold all recent, eligible risk snapshots in the quote universe, not only previously published rows.
 // This prevents the archive rotation from discarding already expensive checks.
 for(const row of riskRows){const r=row.data||{};if(now-Date.parse(r.checked_at)>RISK_FRESH||!r.checked_at||r.score<MIN_SCORE||![r.score,r.top10,r.bundlers,r.insiders,r.linked,r.peak].every(v=>num(v)!==null)||r.bundlers>6||r.insiders>6||r.linked>6||r.peak<=0)continue;add({contract:row.contract,created_at:r.created_at,launch:r.launch},"Recent risk check",110);}
 const total=map.size;
 // Hold a rotating slice of the lower-priority archive as well as today's discovery sources.
 const ranked=[...map.values()].sort((a,b)=>b.priority-a.priority||a.contract.localeCompare(b.contract));
 const candidates=candidatePool(ranked,now,MAX_POOL);
 const cMap=new Map(candidates.map(x=>[x.contract,x]));
 const ageRows=await query("ri_inspected_token_age",q=>q.select("contract,token_created_at,age_source").in("contract",candidates.map(x=>x.contract)).limit(MAX_POOL)).catch(()=>[]);
 for(const x of ageRows){const c=cMap.get(x.contract);if(c&&date(x.token_created_at)!==null)c.created_at=iso(date(x.token_created_at));}
 let marketOk=0, marketBatches=0;
 for(let i=0;i<candidates.length;i+=90){
   const batches=[];for(let j=i;j<Math.min(i+90,candidates.length);j+=30)batches.push(candidates.slice(j,j+30));
   await Promise.all(batches.map(async group=>{
     try{
       const pairs=await fetchJSON(DEX+"/tokens/v1/solana/"+group.map(x=>x.contract).join(","));
       if(!Array.isArray(pairs))throw Error("bad DEX response");
       marketBatches++;
       const best=new Map<string,any>();
       for(const p of pairs){const ca=p.baseToken?.address;if(p.chainId!=="solana"||!cMap.has(ca)||num(p.marketCap)===null||num(p.liquidity?.usd)===null)continue;const old=best.get(ca);if(!old||num(p.liquidity.usd)!>num(old.liquidity.usd)!)best.set(ca,p);}
       for(const [ca,p] of best){const c=cMap.get(ca);c.name=str(p.baseToken?.name)||c.name;c.symbol=str(p.baseToken?.symbol)||c.symbol;c.image_url=str(p.info?.imageUrl,500)||c.image_url;c.dex=str(p.dexId);c.market_info=p.info?{websites:Array.isArray(p.info.websites)?p.info.websites.slice(0,6):null,socials:Array.isArray(p.info.socials)?p.info.socials.slice(0,6):null}:null;c.market={mc:num(p.marketCap),price:num(p.priceUsd),liquidity:num(p.liquidity?.usd),volume:num(p.volume?.h24),buys_1h:num(p.txns?.h1?.buys),sells_1h:num(p.txns?.h1?.sells),volume_1h:num(p.volume?.h1),price_change_1h:signed(p.priceChange?.h1),at:new Date().toISOString(),source:"DEX Screener"};marketOk++;}
     }catch{}
   }));
 }
 sources.push({name:"DEX Screener market",count:marketOk,ok:marketBatches>0});
 // Limited fallback for unlisted/bonding tokens; never present SOL reserves as USD liquidity.
 const missingMarket=candidates.filter(x=>(!x.market||num(x.market.mc)===null||num(x.market.liquidity)===null||num(x.market.volume)===null)&&x.priority>=65).sort((a,b)=>Number(b.sources.some((s:string)=>s.startsWith("Pump.fun")))-Number(a.sources.some((s:string)=>s.startsWith("Pump.fun")))||Number(b.launch?.status==="bonding")-Number(a.launch?.status==="bonding")||b.priority-a.priority);
 const pumps=missingMarket.filter(x=>x.sources.some((s:string)=>s.startsWith("Pump.fun")));
 const rest=missingMarket.filter(x=>!pumps.includes(x));
 function rotating(list:any[],limit:number){if(!list.length)return [];const offset=Math.floor(now/120000)*limit%list.length;return [...list.slice(offset),...list.slice(0,offset)].slice(0,limit);}
 const fallback=[...rotating(pumps,2),...rotating(rest,Math.max(1,3-Math.min(2,pumps.length)))].slice(0,3);
 let fallbackOk=0;
 await Promise.all(fallback.map(async c=>{try{const m=await fetchJSON(API+"/api/board-market?ca="+c.contract,12000);const t=date(m.timestamp);if(m.success===true&&m.contractAddress===c.contract&&t!==null&&Date.now()-t<150000){const pool=c.pool_stats;const poolFresh=pool&&date(pool.at)!==null&&Date.now()-date(pool.at)!<180000;const liquidity=m.liquidityScope==="launchlab_curve"?null:num(m.liquidityUsd);const volume=num(m.volume24hUsd);c.market={mc:num(m.marketCapUsd),liquidity:liquidity??(poolFresh?num(pool.liquidity):null),volume:volume??(poolFresh?num(pool.volume):null),at:iso(t),source:poolFresh&&(liquidity===null||volume===null)?"RugInspect + GeckoTerminal pool":"RugInspect market"};fallbackOk++;}}catch{}}));
 sources.push({name:"RugInspect market fallback",count:fallbackOk,ok:fallback.length===0||fallbackOk>0});
 const scoreHints=await query("ri_trending_scores",q=>q.select("contract,score,measured_at,ath_drop_percent,ath_measured_at").in("contract",candidates.map(x=>x.contract)).limit(MAX_POOL)).catch(()=>[]);
 for(const x of scoreHints){const c=cMap.get(x.contract);if(!c)continue;const t=date(x.measured_at);if(t!==null&&now-t<7200e3&&pct(x.score)!==null&&(!c.score_at||t>Date.parse(c.score_at))){c.hint_score=pct(x.score);c.score_at=iso(t);}const at=date(x.ath_measured_at);if(at!==null&&now-at<7200e3&&pct(x.ath_drop_percent)!==null)c.hint_drop=pct(x.ath_drop_percent);}
 // Reuse existing Token Context category, not token names or paid boosts, as evidence of a meme.
 const contexts=await query("ri_context_cache",q=>q.select("ca,payload,evidence,updated_at").in("ca",candidates.map(x=>x.contract)).gte("updated_at",new Date(now-7*864e5).toISOString()).limit(MAX_POOL)).catch(()=>[]);
 for(const x of contexts){const c=cMap.get(x.ca);if(!c||x.payload?.contract!==x.ca)continue;c.context_record=x;const cat=str(x.payload?.category,80);if(cat&&cat!=="Unclear"){c.category=cat;c.category_at=x.updated_at;c.category_evidence="RugInspect AI Token Context";}}
 const eligible=candidates.filter(c=>c.market?.mc>=MIN_MC&&c.market.mc<=MAX_MC&&c.market.liquidity!==null&&c.market.volume!==null&&c.market.liquidity>=1000&&c.market.volume>=1000&&date(c.market.at)!==null&&Date.now()-date(c.market.at)!<180000);
 // At most three new scans per cycle and 60 per rolling hour. Keep the existing concurrency and freshness limits.
 const startedHour=riskRows.filter(x=>now-Date.parse(x.checked_at)<3600e3).length;
 const allowance=Math.max(0,Math.min(CYCLE_SCAN_LIMIT,HOURLY_SCAN_LIMIT-startedHour));
 const queue=eligible.filter(c=>{
   const old=riskMap.get(c.contract);
   const time=old?Date.parse(old.checked_at):0;
   const r=old?.data||{};
   const near=[r.score,r.top10,r.bundlers,r.insiders,r.linked,r.peak].every(v=>num(v)!==null)&&r.score>=MIN_SCORE&&r.top10<=23&&r.bundlers<=2&&r.insiders<=3&&r.linked<=3&&r.peak>0&&c.market.mc>=r.peak*.5;
   const act=activity(c),popular=act&&act.buys_1h+act.sells_1h>=40&&act.volume_1h_usd>=1000&&c.market.volume>=10000;
   const surge=isResurgence({...c,created_at:c.created_at??r.created_at},now);
  const highRisk=[r.bundlers,r.insiders,r.linked].some(v=>num(v)!==null&&v>6)||num(r.score)!==null&&r.score<MIN_SCORE;
   const incomplete=[r.score,r.top10,r.bundlers,r.insiders,r.linked,r.peak].some(v=>num(v)===null);
   const delay=highRisk?4*3600e3:near?45*60e3:incomplete?90*60e3:popular&&r.score>=MIN_SCORE?60*60e3:surge?90*60e3:4*3600e3;
   return now-time>delay && (surge||!(c.hint_score!==undefined&&c.hint_score<MIN_SCORE&&now-Date.parse(c.score_at)<30*60e3));
 });
 // Prioritize recently high-scoring and already viable candidates; rotate unscanned contracts by age of attempt.
 function ranking(c:any){
   const rec=riskMap.get(c.contract)?.data;
   const ct=date(c.created_at??rec?.created_at), days=ct===null?null:(now-ct)/864e5;
   const score=c.score_at&&now-Date.parse(c.score_at)<7200e3?c.hint_score:null;
   const drop=c.hint_drop;
   // Prefer recent high-score, modest-drawdown coins with enough activity; retain some broad exploration.
   let p=(score!==null&&score!==undefined?score>=MIN_SCORE?40+(score-MIN_SCORE)*2:0:12);
   p+=drop===null||drop===undefined?8:drop<=40?45:drop<=50?25:drop>80?-25:-10;
   p+=days===null?3:days<=7?22:days<=30?8:0;
  if(isResurgence({...c,created_at:c.created_at??rec?.created_at},now))p+=45;
   p+=c.market.liquidity>=2000&&c.market.volume>=2000?12:0;
   p+=c.market.mc>=10000&&c.market.mc<=25000?25:0;
   p+=c.priority/10; const a=activity(c);if(a&&a.buys_1h+a.sells_1h>=40&&a.volume_1h_usd>=1000&&c.market.volume>=10000){p+=Math.min(25,activityRank(c)/5);if(c.category==="Meme / Community")p+=18;}
   if(rec?.score>=MIN_SCORE&&[rec.top10,rec.bundlers,rec.insiders,rec.linked].every(v=>num(v)!==null)&&rec.bundlers<=6&&rec.insiders<=6&&rec.linked<=6)p+=22;
   if([rec?.score,rec?.top10,rec?.bundlers,rec?.insiders,rec?.linked,rec?.peak].every(v=>num(v)!==null)&&rec.score>=MIN_SCORE&&rec.top10<=23&&rec.bundlers<=2&&rec.insiders<=3&&rec.linked<=3)p+=50;
   return p;
 }
 queue.sort((a,b)=>ranking(b)-ranking(a)||((riskMap.get(a.contract)?.checked_at||"").localeCompare(riskMap.get(b.contract)?.checked_at||""))||b.market.volume-a.market.volume);
 let scanned=0;
 const chosen:any[]=[];
 const surgeCandidate=queue.find(c=>isResurgence({...c,created_at:c.created_at??riskMap.get(c.contract)?.data?.created_at},now));
 const bandCandidate=queue.find(c=>c.market.mc>=10000&&c.market.mc<=25000);
 // Alternate first choice if only one scan slot remains; keep the existing hourly cap.
 const priorityPair=Math.floor(now/120000)%2===0?[surgeCandidate,bandCandidate]:[bandCandidate,surgeCandidate];
 for(const c of priorityPair)if(c&&chosen.length<allowance&&!chosen.includes(c))chosen.push(c);
 const hotCandidate=queue.filter(c=>!chosen.includes(c)&&c.category==="Meme / Community"&&activityRank(c)>0&&c.market.volume>=10000&&activity(c)!.buys_1h+activity(c)!.sells_1h>=40&&activity(c)!.volume_1h_usd>=1000).sort((a,b)=>activityRank(b)-activityRank(a))[0];
 if(hotCandidate&&chosen.length<allowance)chosen.push(hotCandidate);
 for(const q of queue){if(chosen.length>=allowance)break;if(!chosen.includes(q))chosen.push(q);}
 await Promise.all(chosen.map(async c=>{
   const checked_at=new Date().toISOString();let data:any={error:"Scan unavailable"};
   try{
     const [a,l]=await Promise.all([fetchJSON(API+"/api/analyze?ca="+c.contract,38000),fetchJSON(API+"/api/launch-status?ca="+c.contract,24000).catch(()=>null)]);
     const risk=riskData(a,c.contract);
     if(risk){data={...risk,launch:validLaunch(l,c.contract)??c.launch??null};scanned++;}
     else data={error:"Incomplete or stale scanner response"};
   }catch{}
   const {error}=await db.from("ri_smart_discovery_risk").upsert({contract:c.contract,checked_at,data});
   if(!error)riskMap.set(c.contract,{contract:c.contract,checked_at,data});
 }));
 // Refresh launch status separately for risk-screened bonding or pending tokens.
 const launchCandidates=eligible.filter(c=>{
   const r=riskMap.get(c.contract)?.data;
   const prior=previousByCa.get(c.contract)?.launch;
   const l=c.launch??prior??r?.launch;
   return r?.score>=MIN_SCORE && l?.status!=="migrated" && (!l||date(l.at)===null||Date.now()-date(l.at)!>120000);
 }).sort((a,b)=>Number((previousByCa.get(b.contract)?.launch??riskMap.get(b.contract)?.data?.launch)?.status==="bonding")-Number((previousByCa.get(a.contract)?.launch??riskMap.get(a.contract)?.data?.launch)?.status==="bonding")).slice(0,5);
 await Promise.all(launchCandidates.map(async c=>{try{const l=validLaunch(await fetchJSON(API+"/api/launch-status?ca="+c.contract,15000),c.contract);if(l)c.launch=l;}catch{}}));
 // Only collect project facts for current eligible market candidates; missing fields remain null.
 for(const c of eligible)c.project_signals=projectSignals(c.market_info,c.context_record,now);
 const domainMap=await domainFacts(db,eligible.map(c=>c.project_signals),now).catch(()=>new Map());
 for(const c of eligible)c.project_signals=attachDomain(c.project_signals,domainMap.get(c.project_signals?.domain),now);
 const rows=eligible.map(c=>{
   const rec=riskMap.get(c.contract), risk=rec?.data||{};
   const checked=date(risk.checked_at), fresh=checked!==null&&Date.now()-checked<=RISK_FRESH;
   const prior=previousByCa.get(c.contract);
   const launches=[c.launch,prior?.launch,risk.launch].filter(Boolean);
   const l=launches.find(x=>x.status==="migrated")??launches.filter(x=>date(x.at)!==null&&Date.now()-date(x.at)!<300000).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0]??null;
   const basePeak=fresh?num(risk.peak):null;
   const peak=basePeak!==null&&basePeak>0?Math.max(basePeak,c.market.mc,prior?.risk_at===risk.checked_at?(num(prior.observed_peak)??0):0):null;
   const drop=peak!==null?Math.max(0,100*(1-c.market.mc/peak)):null;
   return {contract:c.contract,name:c.name||c.symbol||c.contract.slice(0,6),symbol:c.symbol||"",image_url:c.image_url||null,sources:c.sources,dex:c.dex||null,created_at:risk.created_at??c.created_at??null,market_cap_usd:c.market.mc,price_usd:c.market.source==="DEX Screener"?num(c.market.price):null,liquidity_usd:c.market.liquidity,volume_24h_usd:c.market.volume,market_at:c.market.at,market_source:c.market.source,launch:l,score:fresh?pct(risk.score):null,top10:fresh?pct(risk.top10):null,bundlers:fresh?pct(risk.bundlers):null,insiders:fresh?pct(risk.insiders):null,linked:fresh?pct(risk.linked):null,ath_drop:drop,observed_peak:peak,risk_at:fresh?risk.checked_at:null,ath_source:fresh?risk.ath_source:null,category:c.category??null,category_at:c.category_at??null,category_evidence:c.category_evidence??null,activity:activity(c),project_signals:c.project_signals??null};
 }).sort((a,b)=>(b.score??-1)-(a.score??-1)||b.volume_24h_usd-a.volume_24h_usd);
 // Record every seen $10k–$25k coin, including unscanned market-only candidates.
 // Continue sampling recent cohorts even after they leave the discovery MC range.
 let learning:any={status:"collecting",samples:0,observed_today:0,review_time:"23:00 Europe/Bratislava"};
 let model:any=null;
 try{
   const byCa=new Map<string,any>();
   const rowMap=new Map(rows.map(r=>[r.contract,r]));
   for(const c of candidates){if(num(c.market?.mc)!==null&&date(c.market.at)!==null&&Date.now()-date(c.market.at)!<=180000){
      const r=rowMap.get(c.contract);byCa.set(c.contract,{contract:c.contract,sample_at:c.market.at,mc:c.market.mc,source:c.market.source,features:r?featureVector(r):null});
   }}
   const tracked=await query("ri_sd_observations",q=>q.select("contract,cohort_day,last_at,entry_at,horizon_at").gte("cohort_day",sinceDay).order("last_at",{ascending:false}).limit(800));
   const unique=[...new Set(tracked.filter(x=>!byCa.has(x.contract)).map(x=>x.contract))];
   const due=[...new Set(tracked.filter(x=>!byCa.has(x.contract)&&x.entry_at&&!x.horizon_at&&now-Date.parse(x.entry_at)>=24*3600e3&&now-Date.parse(x.entry_at)<=26*3600e3).map(x=>x.contract))];
   const rotatingTrack=rotating(unique,60);
   const monitor=[...new Set([...due,...rotatingTrack])].slice(0,60);
   for(let i=0;i<monitor.length;i+=30){const batch=monitor.slice(i,i+30);try{
     const pairs=await fetchJSON(DEX+"/tokens/v1/solana/"+batch.join(","),9000);const best=new Map<string,any>();
     for(const p of (Array.isArray(pairs)?pairs:[])){const ca=p.baseToken?.address;if(p.chainId!=="solana"||!batch.includes(ca)||num(p.marketCap)===null)continue;const old=best.get(ca);if(!old||(num(p.liquidity?.usd)??0)>(num(old.liquidity?.usd)??0))best.set(ca,p);}
     const at=new Date().toISOString();for(const [ca,p] of best)byCa.set(ca,{contract:ca,sample_at:at,mc:num(p.marketCap),source:"DEX Screener cohort tracking",features:null});
   }catch{}}
   const {error:recError}=await db.rpc("ri_sd_record_market",{p_rows:[...byCa.values()]});if(recError)throw Error(recError.message);
   const [daily,learned]=await Promise.all([db.rpc("ri_sd_daily_summary",{p_day:day}),db.from("ri_sd_learning_state").select("model,summary,updated_at,last_review_day").eq("id",true).single()]);
   if(learned.data){model=learned.data.model;learning={...learning,...learned.data.summary,status:model?.status||"collecting",samples:model?.samples||0,last_review_day:learned.data.last_review_day,updated_at:learned.data.updated_at};}
   if(daily.data){learning.observed_today=daily.data.observed||0;learning.features_today=daily.data.features_ready||0;}
 }catch(e){learning.status="tracking_delayed";console.error("Discovery learning collection",str((e as Error).message,200));}
 const completeRows=rows.filter(complete);
 const {data:agent}=await db.from("ri_sd_agent_state").select("model,report,last_review_day").eq("id",true).maybeSingle();
 const agentModel=agent?.model;
 // Rejected complete observations are useful negative/positive research controls, not public picks.
 const study=completeRows.filter(r=>!hardGate(r)&&r.market_source==="DEX Screener"&&num(r.price_usd)!==null&&r.price_usd>0).map(r=>({contract:r.contract,observed_at:r.market_at,entry_price:r.price_usd,entry_mc:r.market_cap_usd,features:researchFeatures(r,now),entry_snapshot:r,observed_reason:"Complete scanner sample outside public risk limits"})).filter(x=>x.features!==null).slice(0,60);
 if(study.length){const {error}=await db.from("ri_sd_research_samples").upsert(study,{onConflict:"contract",ignoreDuplicates:true});if(error)console.error("Private research sample write",str(error.message,120));}
 sources.push({name:"Older coins: current 1h activity spike",count:eligible.filter(c=>isResurgence({...c,created_at:c.created_at??riskMap.get(c.contract)?.data?.created_at},now)).length,ok:true});
 const published=completeRows.filter(hardGate).map(r=>({...r,agent_features:agentFeatures(r,now),learning_rank:rankAgent(r,agentModel,now)}));
 learning={...learning,status:agentModel?.status??"collecting",samples:agentModel?.samples??0,last_review_day:agent?.last_review_day??null,target:"24h price return and severe-loss avoidance",announced:agent?.report?.announced??null,severe:agent?.report?.severe??null};
 // Validated learning can adjust ordering only; it cannot change risk values, eligibility or thresholds.
 published.sort((a,b)=>(b.learning_rank??-1)-(a.learning_rank??-1)||(b.score??-1)-(a.score??-1)||b.volume_24h_usd-a.volume_24h_usd);
 return {items:published,sources,candidates:total,market_checked:candidates.length,market_ready:eligible.length,verified_ready:published.length,complete_count:completeRows.length,rejected_count:completeRows.length-published.length,pending_count:Math.max(0,eligible.length-completeRows.length),scanned,scans_last_hour:startedHour+chosen.length,scan_limit_hour:HOURLY_SCAN_LIMIT,learning,updated_at:new Date().toISOString(),interval_seconds:120,risk_valid_minutes:60};
}
Deno.serve(async req=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const supplied=req.headers.get("x-discovery-secret");if(!supplied||supplied.length!==72)return json({error:"Unauthorized"},401);
 const {data:secret,error:secretError}=await db.from("ri_smart_discovery_secret").select("token").eq("id",true).single();
 if(secretError||!secret||secret.token!==supplied)return json({error:"Unauthorized"},401);
 const {data:config,error:ce}=await db.from("ri_smart_discovery_config").select("collection_enabled").eq("id",true).single();
 if(ce||!config)return json({error:"Settings unavailable"},503);
 if(!config.collection_enabled)return json({paused:true});
 const now=new Date().toISOString();
 const {data:lock,error:le}=await db.from("ri_smart_discovery_cache").update({lease_until:new Date(Date.now()+300000).toISOString()}).eq("id",true).or("lease_until.is.null,lease_until.lt."+now).select("snapshot").maybeSingle();
 if(le)return json({error:"Lease unavailable"},503);
 if(!lock)return json({busy:true});
 try {
   const snapshot=await run(lock.snapshot);
   // Do not wipe a usable snapshot just because all market providers are temporarily down.
   if(snapshot.market_ready===0&&lock.snapshot?.items?.length&&!snapshot.sources.some((x:any)=>x.name==="DEX Screener market"&&x.ok))return json({error:"Market sources unavailable; retained previous snapshot"},503);
   const {error}=await db.rpc("ri_sd_agent_publish",{p_snapshot:snapshot});
   if(error)throw Error("Cache write failed");
   // Bound storage to seven days; only this feature's own table is affected.
   await db.from("ri_smart_discovery_risk").delete().lt("checked_at",new Date(Date.now()-7*864e5).toISOString());
   return json({ok:true,candidates:snapshot.candidates,market_ready:snapshot.market_ready,scanned:snapshot.scanned,updated_at:snapshot.updated_at});
 }catch(e){console.error("Smart Discovery refresh",str((e as Error).message,300));return json({error:"Refresh failed; previous cache retained"},503);}
 finally{await db.from("ri_smart_discovery_cache").update({lease_until:null}).eq("id",true);}
});
