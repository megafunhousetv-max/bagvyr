(() => {
"use strict";
if(window.RI_KOL)return;
const CA=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, H=/^[A-Za-z0-9_]{1,15}$/;
const el=(tag,cls="",value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;};
const number=(v)=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
const fmt=(v)=>number(v)===null?"—":new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(Number(v));
const usd=(v)=>number(v)===null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2}).format(Number(v));
const balanceFmt=v=>{const n=number(v);return n===null?"—":n>0&&n<1e-8?"<0.00000001":new Intl.NumberFormat("en-US",{maximumFractionDigits:n>0&&n<1?8:2}).format(n)};
const holdingValue=v=>{const n=number(v);return n===null?"N/A":n>0&&n<.01?"<$0.01":usd(n)};
const date=(v)=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString("en-GB"):"—";
const short=(v)=>CA.test(v||"")?v.slice(0,6)+"…"+v.slice(-5):"—";
const external=(txt,href)=>{const a=el("a","ki-link",txt);a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a;};
const scanner=(r)=>{const a=el("a","ki-link",r.symbol||short(r.contract));a.href="/?ca="+encodeURIComponent(r.contract)+"#scanner";return a;};
let allowed=false,generation=0,checking=false,lastCheck=0,publicPanel=null;
const viewState=new WeakMap();
function client(){return window.BAGVYR_ADMIN_CLIENT||window.RI_ACCOUNT_CLIENT}
function setAllowed(v){if(v!==allowed){allowed=v;document.dispatchEvent(new Event("ri:kol-access"));}if(!v&&publicPanel){publicPanel.replaceChildren();publicPanel=null}}
async function access(force=false){if(checking||!client()||!force&&Date.now()-lastCheck<30000)return;checking=true;const g=generation;try{const r=await client().rpc("ri_kol_intelligence_allowed");if(g!==generation)return;setAllowed(!r.error&&r.data===true);lastCheck=Date.now()}catch{if(g===generation)setAllowed(false)}finally{checking=false;if(g!==generation)void access(true)}}
function button(txt,fn,kind=""){const b=el("button","ki-button "+kind,txt);b.type="button";b.onclick=fn;return b;}
function tile(label,value){const d=el("div","ki-tile");d.append(el("small","",label),el("strong","",value));return d;}
const deepCache=new Map();
function tokenLink(t){return scanner({contract:t.mint,symbol:t.symbol||short(t.mint)})}
function signatureLink(sig){return /^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(sig||"")?external("Transaction ↗","https://solscan.io/tx/"+sig):el("span","ki-muted","No transaction")}
function renderDeep(host,data){
 host.replaceChildren();
 const checked=el("div","ki-meta");checked.append(el("small","ki-muted","Checked "+date(data.checked_at)),el("span",data.holdings_status==="complete"?"ki-valid":"ki-muted",data.holdings_status==="complete"?"✓ Balance check complete":data.holdings_status==="partial"?"Partial balance coverage":"Balance unavailable"));host.append(checked);
 const holdings=el("section","ki-deep-section");holdings.append(el("h3","","Current holdings"));
 const count=number(data.holdings_count);
 const rows=(Array.isArray(data.holdings)?data.holdings:[]).filter(t=>CA.test(t.mint||"")&&number(t.amount)>0);
 function holdingTable(items){
  const table=el("div","ki-holdings");const header=el("div","ki-holding ki-holding-head");header.append(el("span","","Token"),el("span","","Balance"),el("span","","Est. value"));table.append(header);
  for(const t of items){const line=el("div","ki-holding"),identity=el("div","");identity.append(tokenLink(t));if(t.name&&t.name!==t.symbol)identity.append(el("small","ki-muted",t.name));line.append(identity,el("span","",balanceFmt(t.amount)),el("strong","",holdingValue(t.value_usd)));table.append(line)}return table;
 }
 if(rows.length){
  holdings.append(holdingTable(rows.slice(0,10)));
  if(rows.length>10){const more=el("details","ki-more");more.append(el("summary","","Show "+(rows.length-10)+" more tokens"),holdingTable(rows.slice(10)));holdings.append(more);}
  holdings.append(el("small","ki-muted",rows.length+" of "+fmt(count)+" balances available in list"+(rows.length<count?" · limited price coverage":"")));
 }else holdings.append(el("p","ki-muted",count===0?(data.holdings_status==="complete"?"No token balances found.":"No balances in the partial response."):"Holdings unavailable."));
 host.append(holdings);
 const trades=el("section","ki-deep-section");trades.append(el("h3","","Recent buys & sells"),el("small","ki-muted","Last 24h · observed DEX swaps"));
 const tradeRows=(data.recent_trades||[]).filter(t=>CA.test(t.mint||""));
 for(const t of tradeRows){const r=el("div","ki-event");r.append(tokenLink(t),el("span",t.side==="buy"?"ki-valid":"ki-sell",String(t.side||"").toUpperCase()),el("span","ki-muted",date(t.trade_at)),signatureLink(t.signature));trades.append(r)}
 if(!tradeRows.length)trades.append(el("p","ki-muted",data.trade_status==="unavailable"?"Trade source unavailable.":"No swaps found in available data."));host.append(trades);
 const signals=el("section","ki-deep-section");signals.append(el("h3","","Similar-time purchases"),el("small","ki-muted","Same token bought within 5 minutes by different listed wallets. Not proof of coordination."));
 const matches=(data.peer_signals||[]).filter(t=>CA.test(t.mint||"")&&H.test(t.peer_handle||""));
 for(const t of matches){const r=el("div","ki-event");r.append(tokenLink(t),external("@"+t.peer_handle,"https://x.com/"+t.peer_handle),el("strong","",fmt(t.seconds)+"s apart"),signatureLink(t.own_signature),signatureLink(t.peer_signature));signals.append(r)}
 if(!matches.length)signals.append(el("p","ki-muted","No matches found in available data."));
 signals.append(el("small","ki-muted","Recently checked wallets: "+fmt(data.coverage_wallets)+" / "+fmt(data.coverage_total)+" · sampled trades only."));host.append(signals);
 const sources=el("details","ki-sources");sources.append(el("summary","","Sources & data limits"),el("p","ki-muted",data.source||"Solana RPC and stored finalized swaps"),el("p","ki-muted",fmt(data.priced_count)+" priced · "+fmt(data.unpriced_count)+" unpriced · "+fmt(data.quotes_scope)+" inspected for quotes. Values are estimates, not a complete portfolio valuation."),el("p","ki-muted","Finalized swaps are sampled; missing history does not prove no trading. Similar-time purchases do not prove coordination or common ownership."));if(data.live_trade_status&&data.live_trade_status!=="not needed")sources.append(el("p","ki-muted","Latest transaction sample: "+fmt(data.live_decoded)+" / "+fmt(data.live_signatures)+" decoded · "+data.live_trade_status));host.append(sources);
}
async function loadDeep(host,row,force=false){
 const old=deepCache.get(row.wallet);if(!force&&old&&Date.now()-old.at<120000){renderDeep(host,old.data);return}
 host.replaceChildren(el("p","ki-muted","Checking both Solana token programs and recent swaps…"));const g=generation;
 try{const c=client();if(!c)throw Error();const result=await c.functions.invoke("ri-kol-intelligence",{body:{action:"wallet_detail",wallet:row.wallet}});if(g!==generation||!host.isConnected)return;if(result.error||result.data?.wallet!==row.wallet)throw Error();deepCache.set(row.wallet,{at:Date.now(),data:result.data});renderDeep(host,result.data)}
 catch{if(host.isConnected&&g===generation)host.replaceChildren(el("p","ki-muted","Live wallet data unavailable. Try Refresh holdings."))}
}
function detail(row){
 const d=el("details","ki-detail"),s=el("summary","","Holdings & recent activity");d.append(s);
 const action=el("div","ki-meta"),live=el("div","ki-deep");action.append(el("strong","","Wallet deep scan"),button("Refresh",()=>void loadDeep(live,row,true)));d.append(action,live);
 d.addEventListener("toggle",()=>{if(d.open&&!live.childElementCount)void loadDeep(live,row)});
 const more=el("details","ki-sources");more.append(el("summary","","Wallet attribution"),el("p","ki-muted",row.wallet_mention?"Exact wallet text found on X; wallet control not independently proven.":"Public wallet attribution by Binance. X existence checked, wallet control not proven."),external("View wallet on Solscan","https://solscan.io/account/"+row.wallet));d.append(more);return d;
}
function render(host,snap,showAdmin){
 const state=viewState.get(host)||{page:1,sort:"pnl"};viewState.set(host,state);host.replaceChildren();
 const data=(Array.isArray(snap?.items)?snap.items:[]).filter(r=>CA.test(r.wallet||"")&&H.test(r.handle||"")&&r.x_url==="https://x.com/"+r.handle&&Number.isFinite(Date.parse(r.x_verified_at))&&Date.now()-Date.parse(r.x_verified_at)<86400000);
 const header=el("div","ki-hero");header.append(el("h2","","KOL Intelligence"),el("p","","Explore current holdings, recent trades and similar-time purchases."));
 header.append(el("small","ki-muted",data.length+" checked profiles"));host.append(header);
 const meta=el("div","ki-meta");meta.append(el("span","ki-muted","Updated: "+date(snap?.updated_at)+(snap?.status==="refreshing"?" · Refresh in progress":snap?.status==="source_unavailable"?" · Source temporarily unavailable":"")),el("span","ki-muted","Public profile check"));host.append(meta);
 const sort=el("select","ki-select");for(const [v,t] of [["pnl","Realized PnL"],["win","Win rate"],["active","Last active"]]){const o=el("option","",t);o.value=v;sort.append(o)}sort.value=state.sort;sort.onchange=()=>{state.sort=sort.value;state.page=1;render(host,snap,showAdmin)};
 const top=el("div","ki-meta");top.append(el("strong","","Ranked public profiles"),sort);host.append(top);
 const k={win:"win_rate",pnl:"realized_pnl_usd",active:"last_active"}[state.sort];const rank=r=>state.sort==="active"?(Number.isFinite(Date.parse(r[k]))?Date.parse(r[k]):-Infinity):(number(r[k])??-Infinity);data.sort((a,b)=>rank(b)-rank(a));
 if(!data.length){host.append(el("div","ki-empty",snap?.status==="refreshing"?"Checking public profiles…":"No currently verified profiles available."));return}
 const pages=Math.ceil(data.length/15);state.page=Math.max(1,Math.min(state.page,pages));const list=el("div","ki-list");
 for(const [j,r] of data.slice((state.page-1)*15,state.page*15).entries()){
 const card=el("article","ki-card"),who=el("div","ki-who"),rank=el("span","ki-rank",String((state.page-1)*15+j+1).padStart(2,"0")),ident=el("div","");ident.append(external("@"+r.handle,r.x_url),external(short(r.wallet),"https://solscan.io/account/"+r.wallet),el("span","ki-valid","✓ X checked"));who.append(rank,ident);card.append(who);
 const metrics=el("div","ki-card-metrics");metrics.append(tile("Realized PnL",usd(r.realized_pnl_usd)),tile("Win rate",number(r.win_rate)===null?"—":fmt(r.win_rate)+"%"),tile("Last active",date(r.last_active)));card.append(metrics,detail(r));list.append(card);
 }
 host.append(list);const foot=el("div","ki-meta");const prev=button("Previous",()=>{state.page--;render(host,snap,showAdmin)}),next=button("Next",()=>{state.page++;render(host,snap,showAdmin)});prev.disabled=state.page===1;next.disabled=state.page===pages;foot.append(el("span","ki-muted",state.page+" / "+pages+" · "+data.length+" profiles"),prev,next);host.append(foot);
 const source=el("details","ki-sources");source.append(el("summary","","Sources & ranking"),el("p","ki-muted","Binance Web3 · checked X profiles · "+(snap?.stats?.window||"Aggregate period unconfirmed.")+". Ranked within the provider sample. Public wallet attribution is not proof of wallet control or endorsement."));host.append(source);
}
async function load(host,admin=false){const c=client();if(!c||!host?.isConnected||host.querySelector(".ki-detail[open]"))return;const g=generation;try{const r=await c.from("ri_kol_intelligence_snapshot").select("items,stats,updated_at,status").eq("id",true).maybeSingle();if(g!==generation||!host.isConnected)return;if(r.error||!r.data){host.replaceChildren(el("p","ki-muted","KOL Intelligence is unavailable or access is restricted."));return}render(host,r.data,admin)}catch{if(host.isConnected)host.replaceChildren(el("p","ki-muted","Unable to load KOL Intelligence."))}}
function mount(root){if(!allowed)return;const panel=el("section","ki-shell");panel.id="riKolIntelligence";publicPanel=panel;root.append(panel);panel.append(el("p","ki-muted","Loading KOL Intelligence…"));void load(panel)}
async function adminMount(){
 const c=window.BAGVYR_ADMIN_CLIENT,host=document.getElementById("kolIntelligenceContent"),mode=document.getElementById("kolIntelligenceMode"),status=document.getElementById("kolIntelligenceStatus"),save=document.getElementById("kolIntelligenceSave"),refresh=document.getElementById("kolIntelligenceRefresh");if(!c||!host||host.dataset.ready)return;
 const a=await c.rpc("ri_premium_access");if(a.error||a.data?.is_admin!==true)return;host.dataset.ready="1";
 const config=await c.from("ri_kol_intelligence_config").select("mode").eq("id",true).single();if(config.error){status.textContent="Access settings unavailable";return}mode.value=config.data.mode;status.textContent="Current access: "+mode.options[mode.selectedIndex].text;
 save.onclick=async()=>{save.disabled=true;const v=mode.value;try{const r=await c.from("ri_kol_intelligence_config").update({mode:v}).eq("id",true).select("mode").single();if(r.error||r.data?.mode!==v)throw Error();status.textContent="Saved: "+mode.options[mode.selectedIndex].text;void access(true)}catch{status.textContent="Access update failed"}finally{save.disabled=false}};
 refresh.onclick=async()=>{refresh.disabled=true;status.textContent="Checking wallet sources and X profiles…";try{const res=await c.functions.invoke("ri-kol-intelligence",{body:{}});if(res.error)throw Error();status.textContent=res.data?.status==="refreshing"?"Refresh already running or cooling down.":"Refresh complete.";await load(host,true)}catch{status.textContent="Refresh temporarily unavailable; last checked data retained."}finally{refresh.disabled=false}};
 await load(host,true);
}
window.RI_KOL={allowed:()=>allowed,mount};
document.addEventListener("bagvyr:admin-section",e=>{if(e.detail?.section==="kol-intelligence"){void adminMount();const h=document.getElementById("kolIntelligenceContent");if(h?.dataset.ready)void load(h,true)}});
window.addEventListener("bagvyr-admin-ready",()=>void adminMount());
const invalidate=()=>{deepCache.clear();generation++;lastCheck=0;setAllowed(false);void access(true)};
document.addEventListener("ri:account-change",invalidate);document.addEventListener("ri:premium-change",invalidate);
window.addEventListener("hashchange",()=>{if(location.hash==="#trending")void access(true)});
setInterval(()=>{if(document.hidden)return;if(location.hash==="#trending"){void access();if(allowed&&publicPanel?.isConnected)void load(publicPanel)}const section=document.getElementById("kolIntelligenceSection"),h=document.getElementById("kolIntelligenceContent");if(section&&!section.hidden&&h?.dataset.ready)void load(h,true);},60000);
setTimeout(()=>{void access(true);void adminMount()},1000);
})();
