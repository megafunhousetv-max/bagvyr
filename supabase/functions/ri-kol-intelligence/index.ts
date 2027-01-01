import {walletDetail} from "./detail.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const address=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const cors={"Access-Control-Allow-Origin":"https://www.ruginspect.com","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
function response(req:Request,data:any,status=200){const origin=req.headers.get("origin");return new Response(JSON.stringify(data),{status,headers:{...cors,...(["https://ruginspect.com","https://www.ruginspect.com"].includes(origin||"")?{"Access-Control-Allow-Origin":origin!}:{}),"Content-Type":"application/json","Cache-Control":"no-store"}})}
function handle(raw:any){try{const u=new URL(String(raw));if(!["x.com","www.x.com","twitter.com","www.twitter.com"].includes(u.hostname)||u.protocol!=="https:"||u.port||u.username||u.password)return null;const m=u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);if(!m||/^(home|explore|search|intent|settings|messages|notifications|login|logout|signup|i)$/i.test(m[1]))return null;return m[1]}catch{return null}}
function metric(o:any,keys:string[]){for(const k of keys){const v=o?.[k];if(v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0)return Number(v)}return null}
function rate(v:any){const n=signed(v);return n!==null&&n>=0&&n<=1?n*100:null}
function history(v:any){return (Array.isArray(v)?v:[]).slice(-90).flatMap(x=>{const d=typeof x?.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)?x.date:when(x?.date)?.slice(0,10);const pnl=signed(x?.pnlUsd);return d&&pnl!==null?[{date:d,pnl_usd:pnl}]:[]}).sort((a,b)=>a.date.localeCompare(b.date))}
function signed(v:any){return v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(Number(v))?Number(v):null}
function when(v:any){const n=signed(v);if(n===null||n<=0)return null;const t=n<1e12?n*1000:n;return t>0&&t<=Date.now()+86400000?new Date(t).toISOString():null}
function tokenCount(x:any){const total=metric(x,["totalTradedTokens","tradedTokenCount","tokenCount","tradeTokenCount"]);if(total!==null)return total;const b=x.tokenCountByPnlPercent;const ks=["above500Percent","between0And500Percent","betweenNeg50And0Percent","belowNeg50Percent"];return b&&ks.every(k=>metric(b,[k])!==null)?ks.reduce((n,k)=>n+Number(b[k]),0):null}
function topTokens(v:any){return (Array.isArray(v)?v:[]).filter(x=>address.test(x?.tokenContractAddress||"")).slice(0,3).map(x=>({contract:x.tokenContractAddress,symbol:String(x.tokenSymbol||"").slice(0,24),pnl_usd:signed(x.tokenPnlUsd??x.tokenPnLUsd)}))}
async function candidates(){
 const api=Deno.env.get("BINANCE_WEB3_API_KEY"),secret=Deno.env.get("BINANCE_WEB3_SECRET_KEY");if(!api||!secret)throw Error("Binance credentials unavailable");
 const enc=new TextEncoder(),key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const rows=new Map(),fields=new Set<string>();let cursor="",fetched=0;
 for(let page=0;page<2;page++){
  const q=new URLSearchParams({binanceChainId:"CT_501",timeFrame:"3",sortBy:"3",walletType:"2",limit:"50"});if(cursor)q.set("cursor",cursor);
  const path="/build/api/v1/dex/market/leaderboard/list?"+q,ts=new Date().toISOString();
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(ts+"GET"+path)));
  const res=await fetch("https://web3.binance.com"+path,{headers:{Accept:"application/json","X-OC-APIKEY":api,"X-OC-TIMESTAMP":ts,"X-OC-SIGN":btoa(String.fromCharCode(...sig))},signal:AbortSignal.timeout(12000),redirect:"error"});
  const data=await res.json();if(!res.ok||String(data?.code)!=="0"||!Array.isArray(data?.data?.items))throw Error("Binance leaderboard unavailable: "+res.status+" / "+String(data?.code??""));
  for(const x of data.data.items){fetched++;Object.keys(x).forEach(k=>fields.add(k));const wallet=x.walletAddress,h=handle(x.walletTwitterUrl);if(!address.test(wallet||"")||!h)continue;
   rows.set(wallet,{wallet,handle:h,name:typeof x.walletName==="string"?x.walletName.slice(0,80):h,trade_count:metric(x,["txs","totalTxCnt","txCount","txCnt","transactionCount","tradeCount","totalTxCount","totalTransactionCount"]),tokens:tokenCount(x),volume_usd:metric(x,["totalVolume","txVolume","tradeVolume","volume","totalTradeVolume"]),buys:metric(x,["buyTxCnt","buyTxCount","buyCount"]),sells:metric(x,["sellTxCnt","sellTxCount","sellCount"]),win_rate:rate(x.winRatePercent),sol_balance:metric(x,["nativeTokenBalance"]),sol_value_usd:metric(x,["nativeTokenBalanceUsd"]),realized_pnl_usd:signed(x.realizedPnlUsd),last_active:when(x.lastActiveTimestamp),top_tokens:topTokens(x.topPnlTokenList),pnl_history:history(x.dailyPnl),provider_fields:Object.keys(x).filter(k=>/tx|trade|volume|token|time/i.test(k)).slice(0,25),daily_shape: Array.isArray(x.dailyPnl)?{length:x.dailyPnl.length,keys:Object.keys(x.dailyPnl[0]||{})}:{keys:Object.keys(x.dailyPnl||{})},token_bucket_keys:Object.keys(x.tokenCountByPnlPercent||{})});
  }
  const next=data.data.cursor;if(typeof next!=="string"||!next||next===cursor)break;cursor=next;
 }
 const ranked=[...rows.values()].sort((a,b)=>(b.trade_count??-1)-(a.trade_count??-1));const handles=new Set<string>();return {rows:ranked.filter(r=>{const h=r.handle.toLowerCase();if(handles.has(h))return false;handles.add(h);return true}),fields:[...fields],fetched};
}
async function verify(row:any){
 const secret=Deno.env.get("RI_PROJECT_VERIFY_SECRET");if(!secret)return null;
 try{const r=await fetch("https://bagvyr-api.megafunhousetv.workers.dev/api/rii/project-x-internal",{method:"POST",headers:{"X-RI-Project-Secret":secret,"Content-Type":"application/json"},body:JSON.stringify({ca:row.wallet,links:["https://x.com/"+row.handle],include_context:false}),signal:AbortSignal.timeout(17000),redirect:"error"});if(!r.ok)return null;const x=await r.json();const actual=String(x?.author||"").replace(/^@/,"").toLowerCase();if(actual!==row.handle.toLowerCase()||handle(x?.profile)?.toLowerCase()!==actual||["unavailable","no_link","not_found_profile","suspended"].includes(x?.status))return null;return {x_url:"https://x.com/"+row.handle,x_verified_at:new Date().toISOString(),wallet_mention:["bio","pinned","recent"].includes(x.status)?x.status:null};}catch{return null}
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return response(req,{ok:true});if(req.method!=="POST")return response(req,{error:"Use POST"},405);
 try{
 const supplied=req.headers.get("x-kol-secret");let authorized=false;
 if(supplied&&supplied.length===64){const j=await db.from("ri_kol_intelligence_job").select("secret").eq("id",true).single();authorized=!j.error&&j.data.secret===supplied;}
 if(!authorized){const auth=req.headers.get("Authorization");if(auth){const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});const a=await client.rpc("ri_premium_access");authorized=!a.error&&a.data?.is_admin===true;}}
 const body=await req.json().catch(()=>({}));
 if(body?.action==="wallet_detail"){
  // Same entitlement as the leaderboard. Restrict lookup to current listed wallets.
  let allowed=authorized;
  if(!allowed){const auth=req.headers.get("Authorization");if(auth){const user=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});const a=await user.rpc("ri_kol_intelligence_allowed");allowed=!a.error&&a.data===true}}
  if(!allowed)return response(req,{error:"Access restricted"},403);
  const wallet=body.wallet;if(!address.test(wallet||""))return response(req,{error:"Invalid wallet"},400);
  const snap=await db.from("ri_kol_intelligence_snapshot").select("items").eq("id",true).single();
  const roster=(snap.data?.items||[]).filter((r:any)=>address.test(r.wallet||"")&&Date.now()-Date.parse(r.x_verified_at)<86400000);
  if(snap.error||!roster.some((r:any)=>r.wallet===wallet))return response(req,{error:"Wallet not in current directory"},404);
  try{return response(req,await walletDetail(db,wallet,roster))}catch{return response(req,{error:"Wallet detail temporarily unavailable"},503)}
 }
 if(!authorized)return response(req,{error:"Admin required"},403);
 const lease=await db.rpc("ri_kol_intelligence_claim");if(lease.error)throw Error("Lease unavailable");if(!lease.data)return response(req,{status:"refreshing"},202);
 try{
 const prior=await db.from("ri_kol_intelligence_snapshot").select("items").eq("id",true).single();
 const old=new Map((prior.data?.items||[]).map((x:any)=>[x.wallet,x]));
 const job=await db.from("ri_kol_intelligence_job").select("negative_x").eq("id",true).single();const negative:Record<string,string>={};for(const [h,t] of Object.entries(job.data?.negative_x||{})){if(/^[a-z0-9_]{1,15}$/.test(h)&&typeof t==="string"&&Date.now()-Date.parse(t)<12*3600000)negative[h]=t;}
 const feed=await candidates(),items:any[]=[];let checked=0,unverified=0,cached=0;const attempted=new Set<string>();
 for(let i=0;i<Math.min(feed.rows.length,75)&&items.length<30;i+=5){
  const batch=feed.rows.slice(i,i+5);const results=await Promise.all(batch.map(async(row:any)=>{
   if(attempted.has(row.wallet))return null;attempted.add(row.wallet);const p:any=old.get(row.wallet);
   if(p&&p.handle===row.handle&&Date.now()-Date.parse(p.x_verified_at)<20*3600000){cached++;return {...row,x_url:p.x_url,x_verified_at:p.x_verified_at,wallet_mention:p.wallet_mention}}
   const h=row.handle.toLowerCase();if(negative[h])return null;if(checked>=30)return null;checked++;const proof=await verify(row);if(!proof){unverified++;negative[h]=new Date().toISOString();return null}delete negative[h];return {...row,...proof}
  }));
  items.push(...results.filter(Boolean));
 }
 await db.from("ri_kol_intelligence_job").update({negative_x:negative}).eq("id",true);
 let visible=items.slice(0,30).map(({provider_fields,daily_shape,token_bucket_keys,...r})=>({...r,source:"Binance Web3 leaderboard",attribution:"Provider-tagged public wallet; profile existence does not prove wallet control"}));
 try{const e=await db.rpc("ri_kol_recent_evidence",{p_wallets:visible.map(r=>r.wallet)});if(!e.error&&e.data)visible=visible.map(r=>({...r,onchain_evidence:e.data[r.wallet]||null}));}catch{/* optional coverage; provider snapshot remains available */}
 const reconcile=visible.length>0&&visible.every(r=>r.pnl_history?.length===90&&r.realized_pnl_usd!==null&&Math.abs(r.pnl_history.reduce((sum,d)=>sum+d.pnl_usd,0)-r.realized_pnl_usd)<0.02);
 const stats={source:"Binance Web3 signed leaderboard",provider_query:"timeFrame=3; sortBy=3; walletType=2",source_rows:feed.fetched,candidates:feed.rows.length,x_checked:checked,x_failed:unverified,x_cached:cached,valid_profiles:visible.length,fields:feed.fields,daily_shape:feed.rows[0]?.daily_shape,token_bucket_keys:feed.rows[0]?.token_bucket_keys,window:reconcile?"90-day realized PnL reconciled against daily history; trade metrics from same provider query.":"Binance timeframe code 3; aggregate period not confirmed. Daily PnL dates shown separately.",ranking:visible.some(x=>x.trade_count!==null)?"Trades reported by Binance, ranked among sampled wallets":"Provider order; trade count unavailable"};
 const upd=await db.from("ri_kol_intelligence_snapshot").update({items:visible,stats,updated_at:new Date().toISOString(),status:"ready"}).eq("id",true);if(upd.error)throw Error("Snapshot save failed");
 return response(req,{status:"ready",...stats});
 }catch(err){await db.from("ri_kol_intelligence_snapshot").update({status:"source_unavailable"}).eq("id",true);return response(req,{status:"source_unavailable",error:String(err instanceof Error?err.message:err).slice(0,160)},502);}
 finally{await db.from("ri_kol_intelligence_job").update({lease_until:new Date(Date.now()+5*60000).toISOString()}).eq("id",true)}
 }catch{return response(req,{error:"Refresh unavailable"},500)}
});
