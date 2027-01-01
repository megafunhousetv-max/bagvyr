import {parseSwap} from "./parse.mjs";
import {balances,marketPairs,overlapSignals} from "./deep.mjs";
const programs=["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA","TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const rpcUrls=[Deno.env.get("HELIUS_SOLANA_RPC_URL"),Deno.env.get("ALCHEMY_SOLANA_RPC_URL"),"https://api.mainnet-beta.solana.com"].filter((x):x is string=>!!x&&x.startsWith("https://"));
const cache=new Map<string,{time:number,data:any}>();
const inFlight=new Map<string,Promise<any>>();
const mintRE=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
async function rpc(method:string,params:any[]){
 for(const url of rpcUrls){try{const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(5000),redirect:"error"});if(!r.ok)continue;const j=await r.json();if(j.error||!Object.hasOwn(j,"result"))continue;return j.result}catch{}}
 return null;
}
async function build(db:any,wallet:string,roster:any[]){
 const now=Date.now(),since=new Date(now-864e5).toISOString();
 const group=new Map(roster.map((r:any)=>[r.wallet,r.handle])); 
 const [accounts,tradeResult,states,catalog]=await Promise.all([
 Promise.all(programs.map(programId=>rpc("getTokenAccountsByOwner",[wallet,{programId},{encoding:"jsonParsed",commitment:"finalized"}]))),
 db.from("ri_sd_kol_trade_events").select("wallet,mint,side,trade_at,signature,token_amount,quote_mint,quote_amount").eq("wallet",wallet).gte("trade_at",since).order("trade_at",{ascending:false}).limit(150),
 db.from("ri_sd_kol_poll_state").select("wallet,checked_at,status").in("wallet",[...group.keys()]),
 db.from("ri_token_catalog").select("contract").gte("market_cap_usd",10000).order("market_checked_at",{ascending:false,nullsFirst:false}).limit(800)
 ]);
 const valid=accounts.filter(x=>Array.isArray(x?.value)),agg=balances(valid);
 const present=agg.holdings;
 // Quote only a bounded set. Unpriced assets are explicitly listed, never identified by guessed tickers.
 const owned=new Set(present.map(x=>x.mint));
 const trading=(tradeResult.data||[]).map((t:any)=>t.mint).filter((m:string)=>owned.has(m));
 const active=(catalog.data||[]).map((t:any)=>t.contract).filter((m:string)=>owned.has(m));
 const recentTradeMints=(tradeResult.data||[]).map((t:any)=>t.mint).filter((m:string)=>mintRE.test(m)).slice(0,20);
 const quoteMints=[...new Set([...trading,...recentTradeMints,...active,...present.map(x=>x.mint)])].slice(0,90);const pairs:any[]=[];
 await Promise.all(Array.from({length:Math.ceil(quoteMints.length/30)},(_,i)=>quoteMints.slice(i*30,i*30+30)).map(async batch=>{
  try{const r=await fetch("https://api.dexscreener.com/tokens/v1/solana/"+batch.join(","),{signal:AbortSignal.timeout(7000),redirect:"error"});if(r.ok){const j=await r.json();if(Array.isArray(j))pairs.push(...j)}}catch{}
 }));
 const prices=marketPairs(pairs,new Set(quoteMints));const rows=present.map(x=>{const p=prices.get(x.mint);return {...x,name:p?.name||null,symbol:p?.symbol||null,price:p?.price??null,value_usd:p?x.amount*p.price:null}});
 rows.sort((a,b)=>(b.value_usd??-1)-(a.value_usd??-1)||a.mint.localeCompare(b.mint));
 let own=tradeResult.error?[]:tradeResult.data||[];
 let liveSignatures=0,liveDecoded=0,liveStatus="not needed";
 if(!own.length||now-Date.parse(own[0]?.trade_at)>30*60000){
  const list=await rpc("getSignaturesForAddress",[wallet,{limit:7,commitment:"finalized"}]);
  liveStatus=Array.isArray(list)?"bounded sample":"unavailable";
  if(Array.isArray(list)){
   const seen=new Set(own.map((t:any)=>t.signature)),fresh=list.filter((t:any)=>t.err===null&&Number.isInteger(t.blockTime)&&now-t.blockTime*1000<=864e5&&!seen.has(t.signature)).slice(0,6);
   liveSignatures=fresh.length;
   for(let i=0;i<fresh.length;i+=3){const parsed=await Promise.all(fresh.slice(i,i+3).map(async (s:any)=>{const tx=await rpc("getTransaction",[s.signature,{encoding:"jsonParsed",commitment:"finalized",maxSupportedTransactionVersion:0}]);if(!tx)return null;liveDecoded++;return parseSwap(tx,wallet,s.signature,now,864e5)}));own.push(...parsed.filter(Boolean));}
   own.sort((a:any,b:any)=>Date.parse(b.trade_at)-Date.parse(a.trade_at));
   if(liveDecoded<liveSignatures)liveStatus="partial";
  }
 }
 const mints=[...new Set(own.filter((t:any)=>t.side==="buy"&&mintRE.test(t.mint)).map((t:any)=>t.mint))].slice(0,80);
 let peerResult:any={data:[],error:null};
 if(mints.length)peerResult=await db.from("ri_sd_kol_trade_events").select("wallet,mint,side,trade_at,signature").in("wallet",[...group.keys()].filter(w=>w!==wallet)).in("mint",mints).eq("side","buy").gte("trade_at",since).order("trade_at",{ascending:false}).limit(500);
 const coverage=states.error?[]:states.data||[],fresh=coverage.filter((r:any)=>["limited","checked"].includes(r.status)&&now-Date.parse(r.checked_at)<30*60000);
 return {wallet,checked_at:new Date().toISOString(),holdings_status:valid.length===0?"unavailable":valid.length===2&&!agg.malformed?"complete":"partial",token_programs_checked:valid.length,holdings_count:valid.length?rows.length:null,priced_count:rows.filter(r=>r.value_usd!==null).length,holdings:rows.slice(0,35),unpriced_count:rows.filter(r=>r.value_usd===null).length,quotes_scope:quoteMints.filter(m=>owned.has(m)).length,quote_selection:"Recently traded and recently catalogued assets first, then remaining balances (bounded sample)",trade_status:tradeResult.error&&liveStatus==="unavailable"?"unavailable":"sample",live_trade_status:liveStatus,live_signatures:liveSignatures,live_decoded:liveDecoded,recent_trades:own.slice(0,12).map((t:any)=>({...t,symbol:prices.get(t.mint)?.symbol??null,name:prices.get(t.mint)?.name??null})),peer_signals:overlapSignals(own,peerResult.data||[],group,now).map((t:any)=>({...t,symbol:prices.get(t.mint)?.symbol??null})),coverage_wallets:fresh.length,coverage_total:roster.length,own_coverage:coverage.find((r:any)=>r.wallet===wallet)||null,source:"Finalized SPL token accounts (both programs); DEX Screener primary liquidity pair; stored and bounded live finalized DEX swaps (24h sample)"};
}
export async function walletDetail(db:any,wallet:string,roster:any[]){
 const old=cache.get(wallet);if(old&&Date.now()-old.time<120000)return old.data;
 if(inFlight.has(wallet))return await inFlight.get(wallet);
 if(inFlight.size>=5)throw Error("Wallet checks busy");
 const req=build(db,wallet,roster).then(data=>{cache.set(wallet,{time:Date.now(),data});if(cache.size>60)cache.delete(cache.keys().next().value!);return data}).finally(()=>inFlight.delete(wallet));
 inFlight.set(wallet,req);return await req;
}
