(() => {
"use strict";
const panel=document.getElementById("discoveryAgentSection");
const card=panel?.querySelector("[data-lt-card]");
if(!card)return;
const view=card.closest("[data-da-page-view]");
const get=k=>card.querySelector("[data-lt-"+k+"]");
const text=(k,s)=>{get(k).textContent=String(s);};
const visible=()=>!panel.hidden&&!view.hidden&&!document.hidden;
const mintOK=s=>typeof s==="string"&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const url="https://ri-live-trading.megafunhousetv.workers.dev/status";
let busy=false,lastAttempt=0;
function clear(){
  for(const k of ["address","sol","count","route","updated","source"])text(k,"—");
  get("tokens").replaceChildren();get("details").hidden=true;
  get("explorer").hidden=true;get("explorer").removeAttribute("href");
}
function render(data){
  if(data.mode!=="read_only"||data.live_enabled!==false||!mintOK(data.address))throw Error("Unexpected wallet service response");
  text("address",data.address);
  get("explorer").href="https://solscan.io/account/"+encodeURIComponent(data.address);get("explorer").hidden=false;
  text("sol",typeof data.sol==="number"&&Number.isFinite(data.sol)?data.sol.toLocaleString("en-US",{maximumFractionDigits:9})+" SOL":"Unavailable");
  const rows=Array.isArray(data.tokens)?data.tokens.filter(r=>mintOK(r.mint)&&/^\d+(?:\.\d+)?$/.test(r.amount)):[];
  text("count",data.coverage==="complete"?rows.length:rows.length+" found · partial");
  text("route",data.route_provider==="bagvyr-api"?"Connected · bagvyr-api":data.route_key_configured?"Configured":"Not configured");
  text("source",data.wallet_source==="helius"?"Helius":data.wallet_source==="helius+public_rpc"?"Helius + public RPC":"Public RPC");
  const checked=Date.parse(data.checked_at);
  text("updated",Number.isFinite(checked)?new Date(checked).toLocaleTimeString("sk-SK",{timeZone:"Europe/Bratislava"}):"—");
  const body=get("tokens");body.replaceChildren();
  for(const row of rows.slice(0,100)){
    const line=document.createElement("div");line.className="da-controls";line.style.cssText="justify-content:space-between;overflow-wrap:anywhere";
    const a=document.createElement("a");a.href="https://solscan.io/token/"+encodeURIComponent(row.mint);a.target="_blank";a.rel="noopener noreferrer";a.textContent=row.mint.slice(0,8)+"…"+row.mint.slice(-6);
    const amount=document.createElement("strong");amount.textContent=row.amount;line.append(a,amount);body.append(line);
  }
  if(rows.length>100){const p=document.createElement("p");p.textContent="Showing first 100 token balances.";body.append(p);}
  get("details").hidden=rows.length===0;
  text("status",data.coverage==="complete"?"Wallet connected · balances checked":"Wallet connected · some balances unavailable");
}
async function refresh(force=false){
  if(busy||!visible()||(!force&&Date.now()-lastAttempt<20000))return;
  const client=window.BAGVYR_ADMIN_CLIENT,apikey=window.BAGVYR_SUPABASE?.publishableKey;
  if(!client||!apikey)return;
  busy=true;lastAttempt=Date.now();get("refresh").disabled=true;
  text("status","Checking wallet…");
  try{
    const {data:{session}}=await client.auth.getSession();
    if(!session?.access_token){clear();text("status","Admin sign-in required.");return;}
    const r=await fetch(url,{headers:{authorization:"Bearer "+session.access_token,apikey},cache:"no-store",signal:AbortSignal.timeout(18000)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok){
      clear();
      const reason=data.error==="wallet_secret_invalid_or_unavailable"?"Wallet secret could not be decoded. Check the key format in Cloudflare.":r.status===403?"Admin access required.":"Wallet service is temporarily unavailable.";
      text("status",reason);return;
    }
    render(data);
  }catch{clear();text("status","Wallet service unavailable. Refresh to retry.");}
  finally{busy=false;get("refresh").disabled=false;}
}

let quoteBusy=false;
function rawDisplay(raw,decimals){
  if(typeof raw!=="string"||! /^\d{1,20}$/.test(raw))return "—";
  const s=raw.padStart(decimals+1,"0");
  if(!decimals)return s;
  return (s.slice(0,-decimals)+"."+s.slice(-decimals)).replace(/\.?0+$/,"");
}
async function testQuote(){
  if(quoteBusy||!visible())return;
  const client=window.BAGVYR_ADMIN_CLIENT,apikey=window.BAGVYR_SUPABASE?.publishableKey;
  if(!client||!apikey)return;
  quoteBusy=true;get("quote-run").disabled=true;
  text("quote-status","Checking both quote directions… no funds used.");
  try{
    const {data:{session}}=await client.auth.getSession();
    if(!session?.access_token)throw Error("admin");
    const r=await fetch(url.replace(/\/status$/,"/quote-test"),{headers:{authorization:"Bearer "+session.access_token,apikey},cache:"no-store",signal:AbortSignal.timeout(25000)});
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.ok||d.mode!=="quote_only"||!d.buy?.ok||!d.sell?.ok){
      const error=d.code||d.sell?.code||d.error;
      text("quote-status","Quote test unavailable"+(/^[a-z0-9_]{1,60}$/.test(error||"")?" ("+error+")":"")+". No trade submitted.");return;
    }
    text("quote-status","Both directions OK · "+rawDisplay(d.buy.inAmount,9)+" SOL → "+rawDisplay(d.buy.outAmount,6)+" USDC → "+rawDisplay(d.sell.outAmount,9)+" SOL. Quotes only; no transaction submitted.");
  }catch{text("quote-status","Quote test unavailable. No transaction submitted.");}
  finally{quoteBusy=false;get("quote-run").disabled=false;}
}
get("quote-run").addEventListener("click",testQuote);

get("refresh").addEventListener("click",()=>refresh(true));
const observer=new MutationObserver(()=>{if(visible())refresh();});
observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});
observer.observe(view,{attributes:true,attributeFilter:["hidden"]});
document.addEventListener("visibilitychange",()=>{if(visible())refresh();});
window.addEventListener("bagvyr-admin-ready",()=>refresh());
setInterval(()=>refresh(),20000);refresh();
})();