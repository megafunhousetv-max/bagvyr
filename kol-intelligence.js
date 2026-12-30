(() => {
"use strict";
if(window.RI_KOL)return;
const CA=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, H=/^[A-Za-z0-9_]{1,15}$/;
const el=(tag,cls="",value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;};
const number=(v)=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
const fmt=(v)=>number(v)===null?"—":new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(Number(v));
const usd=(v)=>number(v)===null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2}).format(Number(v));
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
function detail(row){
 const d=el("details","ki-detail"),s=el("summary","","Wallet details");d.append(s);
 const grid=el("div","ki-grid");grid.append(tile("Buy / sell trades",fmt(row.buys)+" / "+fmt(row.sells)),tile("SOL balance",fmt(row.sol_balance)+" SOL"),tile("SOL value",usd(row.sol_value_usd)),tile("Last active",date(row.last_active)));d.append(grid);
 d.append(el("p","ki-muted",row.wallet_mention?"Exact wallet text found in X "+row.wallet_mention+"; this does not establish control.":"Public wallet attribution by Binance. X account was independently reached; control of this wallet is not independently proven."));
 d.append(el("p","ki-muted","X verified: "+date(row.x_verified_at)));
 const wal=el("div","ki-address");wal.append(external(row.wallet,"https://solscan.io/account/"+row.wallet));d.append(wal);
 const chain=row.onchain_evidence;
 if(chain){
  const ev=el("div","ki-tokens");ev.append(el("strong","","Observed on-chain trades"),el("small","ki-muted",chain.coverage||"Stored finalized transactions only"));
  const trades=(Array.isArray(chain.recent_trades)?chain.recent_trades:[]).filter(t=>CA.test(t.mint||"")&&/^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(t.signature||""));
  ev.append(el("small","ki-muted",fmt(chain.observed_trade_count)+" recorded trade events · up to 6 shown"));
  for(const t of trades){const r=el("div","ki-token");r.style.flexWrap="wrap";const token=scanner({contract:t.mint,symbol:short(t.mint)});const label=el("span","",String(t.side||"").toUpperCase()+" · "+date(t.block_time));r.append(token,label,external("Tx ↗","https://solscan.io/tx/"+t.signature));ev.append(r)}
  if(!trades.length)ev.append(el("small","ki-muted","No finalized trades in our stored sample; not proof of no trading."));
  const risks=(Array.isArray(chain.token_risk_events)?chain.token_risk_events:[]).filter(t=>CA.test(t.mint||""));
  for(const t of risks){const r=el("div","ki-token");r.append(scanner({contract:t.mint,symbol:short(t.mint)}),el("span","",String(t.event_type||"").replaceAll("_"," ")+" · "+date(t.occurred_at)));ev.append(r)}
  if(risks.length)ev.append(el("small","ki-muted","Token-level signals only. They do not establish misconduct by the wallet."));
  const holdings=(Array.isArray(chain.fresh_holdings)?chain.fresh_holdings:[]).filter(t=>CA.test(t.mint||"")&&Number.isFinite(Date.parse(t.holding_checked_at))&&Date.now()-Date.parse(t.holding_checked_at)<86400000);
  ev.append(el("strong","","Observed token holdings"));for(const t of holdings){const r=el("div","ki-token");r.append(scanner({contract:t.mint,symbol:short(t.mint)}),el("span","",fmt(t.current_amount)+" tokens · "+date(t.holding_checked_at)));ev.append(r)}
  if(!holdings.length)ev.append(el("small","ki-muted","No fresh SPL holding snapshot available. Not treated as zero."));
  d.append(ev);
 }
 const ts=(Array.isArray(row.top_tokens)?row.top_tokens:[]).filter(t=>CA.test(t.contract||""));if(ts.length){const p=el("div","ki-tokens");p.append(el("strong","","Top reported PnL tokens"));for(const t of ts){const a=el("div","ki-token");a.append(scanner(t),el("span","",usd(t.pnl_usd)));p.append(a)}d.append(p)}
 const h=(Array.isArray(row.pnl_history)?row.pnl_history:[]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&number(x.pnl_usd)!==null);if(h.length>1){const block=el("div","ki-history");block.append(el("strong","","Daily realized PnL"),el("small","ki-muted",h[0].date+" – "+h[h.length-1].date));const bars=el("div","ki-bars");bars.setAttribute("role","img");bars.setAttribute("aria-label","Daily reported realized PnL chart");const m=Math.max(...h.map(x=>Math.abs(x.pnl_usd)),1);for(const x of h){const span=el("span",x.pnl_usd>=0?"ki-up":"ki-down");span.style.height=Math.max(2,Math.abs(x.pnl_usd)/m*100)+"%";span.title=x.date+": "+usd(x.pnl_usd);bars.append(span)}block.append(bars);d.append(block)}
 return d;
}
function render(host,snap,showAdmin){
 const state=viewState.get(host)||{page:1,sort:"trades"};viewState.set(host,state);host.replaceChildren();
 const data=(Array.isArray(snap?.items)?snap.items:[]).filter(r=>CA.test(r.wallet||"")&&H.test(r.handle||"")&&r.x_url==="https://x.com/"+r.handle&&Number.isFinite(Date.parse(r.x_verified_at))&&Date.now()-Date.parse(r.x_verified_at)<86400000);
 const header=el("div","ki-hero");header.append(el("div","ki-kicker","ON-CHAIN INTELLIGENCE"),el("h2","","KOL Intelligence"),el("p","","Explore public trader activity and inspect independently checked X profiles."));
 const stats=el("div","ki-grid");stats.append(tile("Checked wallet entries",data.length+" / 30"),tile("Wallet candidates",fmt(snap?.stats?.candidates)),tile("Reported trades",data.length&&data.every(x=>number(x.trade_count)!==null)?fmt(data.reduce((sum,r)=>sum+Number(r.trade_count),0)):"—"));header.append(stats);host.append(header);
 const meta=el("div","ki-meta");meta.append(el("span","ki-muted","Updated: "+date(snap?.updated_at)+(snap?.status==="refreshing"?" · Refresh in progress":snap?.status==="source_unavailable"?" · Source temporarily unavailable":"")),el("span","ki-muted","Binance Web3 · verified X lookup · 6h refresh"));host.append(meta);
 const sort=el("select","ki-select");for(const [v,t] of [["trades","Most trades"],["volume","Highest volume"],["pnl","Realized PnL"]]){const o=el("option","",t);o.value=v;sort.append(o)}sort.value=state.sort;sort.onchange=()=>{state.sort=sort.value;state.page=1;render(host,snap,showAdmin)};
 const top=el("div","ki-meta");top.append(el("strong","","Ranked public profiles"),sort);host.append(top);
 const k={trades:"trade_count",volume:"volume_usd",pnl:"realized_pnl_usd"}[state.sort];data.sort((a,b)=>(number(b[k])??-Infinity)-(number(a[k])??-Infinity));
 if(!data.length){host.append(el("div","ki-empty",snap?.status==="refreshing"?"Checking public profiles…":"No currently verified profiles available."));return}
 const pages=Math.ceil(data.length/15);state.page=Math.max(1,Math.min(state.page,pages));const list=el("div","ki-list");
 for(const [j,r] of data.slice((state.page-1)*15,state.page*15).entries()){
 const card=el("article","ki-card"),who=el("div","ki-who"),rank=el("span","ki-rank",String((state.page-1)*15+j+1).padStart(2,"0")),ident=el("div","");ident.append(external("@"+r.handle,r.x_url),el("small","ki-muted",r.name===r.handle?"":r.name||""),external(short(r.wallet),"https://solscan.io/account/"+r.wallet),el("span","ki-valid","✓ X checked"));who.append(rank,ident);card.append(who);
 const metrics=el("div","ki-card-metrics");metrics.append(tile("Trades",fmt(r.trade_count)),tile("PnL-counted tokens",fmt(r.tokens)),tile("Volume",usd(r.volume_usd)),tile("Realized PnL",usd(r.realized_pnl_usd)),tile("Win rate",number(r.win_rate)===null?"—":fmt(r.win_rate)+"%"));card.append(metrics,detail(r));list.append(card);
 }
 host.append(list);const foot=el("div","ki-meta");const prev=button("Previous",()=>{state.page--;render(host,snap,showAdmin)}),next=button("Next",()=>{state.page++;render(host,snap,showAdmin)});prev.disabled=state.page===1;next.disabled=state.page===pages;foot.append(el("span","ki-muted",state.page+" / "+pages+" · "+data.length+" profiles"),prev,next);host.append(foot);
 host.append(el("p","ki-muted","Ranked within the provider sample, not all Solana wallets. "+(snap?.stats?.window||"Aggregate period unconfirmed.")+" Public wallet attribution is not proof of personal ownership, investment quality or endorsement."));
}
async function load(host,admin=false){const c=client();if(!c||!host?.isConnected)return;const g=generation;try{const r=await c.from("ri_kol_intelligence_snapshot").select("items,stats,updated_at,status").eq("id",true).maybeSingle();if(g!==generation||!host.isConnected)return;if(r.error||!r.data){host.replaceChildren(el("p","ki-muted","KOL Intelligence is unavailable or access is restricted."));return}render(host,r.data,admin)}catch{if(host.isConnected)host.replaceChildren(el("p","ki-muted","Unable to load KOL Intelligence."))}}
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
const invalidate=()=>{generation++;lastCheck=0;setAllowed(false);void access(true)};
document.addEventListener("ri:account-change",invalidate);document.addEventListener("ri:premium-change",invalidate);
window.addEventListener("hashchange",()=>{if(location.hash==="#trending")void access(true)});
setInterval(()=>{if(document.hidden)return;if(location.hash==="#trending"){void access();if(allowed&&publicPanel?.isConnected)void load(publicPanel)}const section=document.getElementById("kolIntelligenceSection"),h=document.getElementById("kolIntelligenceContent");if(section&&!section.hidden&&h?.dataset.ready)void load(h,true);},60000);
setTimeout(()=>{void access(true);void adminMount()},1000);
})();