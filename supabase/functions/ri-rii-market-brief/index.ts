import {createClient} from "npm:@supabase/supabase-js@2";
import {marketBrief} from "./market.mjs";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const CA=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const origins=["https://ruginspect.com","https://www.ruginspect.com"];
function respond(req:Request,x:any,status=200){const origin=req.headers.get("origin")||"";return new Response(JSON.stringify(x),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Origin":origins.includes(origin)?origin:origins[0],"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"}})}
async function fetchJSON(url:string){const r=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(7000),redirect:"error"});if(!r.ok)throw Error("Unavailable");return r.json()}
let cached:any=null,pending:Promise<any>|null=null;
async function collect(){
 const sources:any[]=[],candidates=new Set<string>();
 const add=(xs:any)=>{for(const x of Array.isArray(xs)?xs:[]){const ca=x.contract??x.tokenAddress??x.ca;if(CA.test(ca||""))candidates.add(ca)}};
 await Promise.all([
 (async()=>{try{const r=await db.from("ruginspect_main_trending").select("items,updated_at,board").order("updated_at",{ascending:false}).limit(8);if(r.error)throw Error();const xs=(r.data||[]).filter((x:any)=>Date.now()-Date.parse(x.updated_at)<=15*60000).flatMap((x:any)=>Array.isArray(x.items)?x.items:[]);add(xs);sources.push({name:"RugInspect Trending",ok:xs.length>0,count:xs.length,url:"https://ruginspect.com/#trending"})}catch{sources.push({name:"RugInspect Trending",ok:false,count:0})}})(),
 (async()=>{try{const j=await fetchJSON("https://api.geckoterminal.com/api/v2/networks/solana/trending_pools?page=1");if(!Array.isArray(j.data))throw Error();const xs=j.data.map((x:any)=>({contract:x.relationships?.base_token?.data?.id?.replace(/^solana_/,"")}));add(xs);sources.push({name:"GeckoTerminal trending pools",ok:true,count:xs.length,url:"https://www.geckoterminal.com/solana/pools"})}catch{sources.push({name:"GeckoTerminal trending pools",ok:false,count:0})}})(),
 (async()=>{try{const j=await fetchJSON("https://api.dexscreener.com/token-profiles/latest/v1");if(!Array.isArray(j))throw Error();const xs=j.filter((x:any)=>x.chainId==="solana");add(xs);sources.push({name:"DEX Screener token profiles (discovery, not popularity)",ok:true,count:xs.length,url:"https://dexscreener.com/solana"})}catch{sources.push({name:"DEX Screener token profiles",ok:false,count:0})}})()
 ]);
 const mints=[...candidates].slice(0,120),pairs:any[]=[];let batches=0;
 await Promise.all(Array.from({length:Math.ceil(mints.length/30)},(_,i)=>mints.slice(i*30,i*30+30)).map(async b=>{try{const j=await fetchJSON("https://api.dexscreener.com/tokens/v1/solana/"+b.join(","));if(Array.isArray(j)){pairs.push(...j);batches++;}}catch{}}));
 const rows=marketBrief(pairs,new Set(mints));const result={checked_at:new Date().toISOString(),candidates:mints.length,quoted:new Set(pairs.filter(p=>p.chainId==="solana"&&mints.includes(p.baseToken?.address)).map(p=>p.baseToken.address)).size,rows,sources:[...sources,{name:"DEX Screener market quotes",ok:batches>0,count:rows.length,url:"https://dexscreener.com/solana"}],scope:"Recent trading activity in sampled Solana pools, not X popularity, token safety or meme classification."};
 if(rows.length)cached=result;return result;
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return respond(req,{ok:true});if(req.method!=="POST")return respond(req,{error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");
 // Internal server-only credential for bounded production validation; never returned or embedded in client.
 const secret=req.headers.get("x-discovery-secret");let allowed=false;
 if(secret&&secret.length===72){const r=await db.from("ri_smart_discovery_secret").select("token").eq("id",true).single();allowed=!r.error&&r.data?.token===secret}
 if(!allowed&&auth){const user=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});const a=await user.rpc("ri_premium_access");allowed=!a.error&&(a.data?.is_admin===true||a.data?.premium_active===true)}
 if(!allowed)return respond(req,{error:"Premium access required"},403);
 try{if(cached&&Date.now()-Date.parse(cached.checked_at)<60000)return respond(req,cached);
 if(!pending)pending=collect().finally(()=>pending=null);return respond(req,await pending)}catch{return respond(req,{error:"Market sources unavailable"},503)}
});
