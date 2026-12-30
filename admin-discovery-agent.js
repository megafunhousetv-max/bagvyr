(() => {
"use strict";
const panel=document.getElementById("discoveryAgentSection");if(!panel)return;
const get=k=>panel.querySelector("[data-da-"+k+"]");
const BATCH=15, caPattern=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
let current=null,busy=false,page=0,total=0,editBudget=false,editWallet=false;
let liveSignals=[],livePositions=[],liveVariants=[],livePortfolio=null,liveBusy=false,liveRetryAt=0,liveFailure="",liveFetchedAt=0,liveFailures=0;
const liveQuotes=new Map(), LIVE_MAX_AGE=10000;
const price=x=>num(x)===null?"—":"$"+new Intl.NumberFormat("en-US",{maximumSignificantDigits:6,useGrouping:false}).format(Number(x));
const timeOf=x=>new Date(x).toLocaleTimeString("en-GB",{timeZone:"Europe/Bratislava"});
function setValue(el,value,shade){if(!el)return;if(el.textContent!==value)el.textContent=value;if(shade!==undefined&&el.className!==shade)el.className=shade;}
function quoteOf(ca){const q=liveQuotes.get(ca);return q&&Date.now()-q.at<=LIVE_MAX_AGE?q:null;}
function quotesFor(batch,pairs,at){
 const best=new Map(),wanted=new Set(batch);
 for(const p of pairs){const ca=p?.baseToken?.address,px=num(p?.priceUsd),liq=num(p?.liquidity?.usd),mc=num(p?.marketCap);
  if(p?.chainId!=="solana"||!wanted.has(ca)||px===null||px<=0||liq===null||liq<0)continue;
  const old=best.get(ca);if(!old||liq>old.liq)best.set(ca,{price:px,mc:mc!==null&&mc>=0?mc:null,liq,at});
 }
 return best;
}
function liveValue(row){const q=quoteOf(row.contract),units=num(row.units);return q&&q.liq>0&&units!==null?units*q.price*.99:null;}
function paintLive(){
 if(panel.hidden||document.hidden||!current)return;
 const draw=(row)=>{const q=quoteOf(row.contract);setValue(row.priceCell,price(q?.price));setValue(row.mcCell,usd(q?.mc));};
 for(const row of liveSignals)draw(row);
 for(const row of livePositions){draw(row);const val=liveValue(row),pl=val===null?null:val-Number(row.cost_usd);setValue(row.valueCell,usd(val));setValue(row.pnlCell,usd(pl),cls(pl));}
 const sum=(rows,n)=>{if(rows.length!==n)return null;const values=rows.map(liveValue);return values.some(v=>v===null)?null:values.reduce((a,b)=>a+b,0);};
 if(livePortfolio){const v=sum(livePositions,livePortfolio.count),eq=v!==null&&livePortfolio.cash!==null?v+livePortfolio.cash:null,pl=eq!==null&&livePortfolio.budget!==null?eq-livePortfolio.budget:null;setValue(livePortfolio.equityCell,usd(eq));setValue(livePortfolio.pnlCell,usd(pl),cls(pl));}
 for(const v of liveVariants){const value=sum(v.positions,v.count),eq=value===null||v.cash===null?null:value+v.cash;setValue(v.equityCell,usd(eq));}
 const ids=liveIds(),ready=ids.filter(ca=>quoteOf(ca)).length;
 const status=liveFailure?liveFailure+(liveFetchedAt?" · Last response "+timeOf(liveFetchedAt):""):ids.length?liveFetchedAt?"DEX Screener · "+ready+"/"+ids.length+" prices · Fetched "+timeOf(liveFetchedAt):"Fetching current quotes…":"No visible or open tokens";
 setValue(get("live-status"),status);
}
const liveIds=()=>[...new Set([...livePositions,...liveSignals,...liveVariants.flatMap(v=>v.positions)].map(r=>r.contract).filter(ca=>caPattern.test(ca||"")))];
async function liveTick(){
 if(panel.hidden||document.hidden||!current)return;
 paintLive();if(liveBusy||Date.now()<liveRetryAt)return;
 const ids=liveIds();if(!ids.length)return;
 liveBusy=true;
 try{
  const groups=[];for(let i=0;i<ids.length;i+=30)groups.push(ids.slice(i,i+30));
  const results=await Promise.allSettled(groups.map(async batch=>{
   const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),4500);
   try{const res=await fetch("https://api.dexscreener.com/tokens/v1/solana/"+batch.join(","),{cache:"no-store",credentials:"omit",signal:ctrl.signal});
    if(!res.ok){const e=new Error("DEX HTTP "+res.status);e.code=res.status;e.retry=res.headers.get("retry-after");throw e;}
    const pairs=await res.json();if(!Array.isArray(pairs))throw Error("Invalid DEX response");
    return {batch,quotes:quotesFor(batch,pairs,Date.now())};
   }finally{clearTimeout(timeout);}
  }));
  let failed=false,delay=0;
  for(const result of results){if(result.status==="fulfilled"){const {batch,quotes}=result.value;for(const ca of batch){if(quotes.has(ca))liveQuotes.set(ca,quotes.get(ca));else liveQuotes.delete(ca);}liveFetchedAt=Date.now();}
    else{failed=true;const e=result.reason;const retry=Number(e?.retry);delay=Math.max(delay,e?.code===429||e?.code===403?30000:0,Number.isFinite(retry)&&retry>0?Math.min(retry*1000,120000):0);}
  }
  if(failed){liveFailures++;liveRetryAt=Date.now()+Math.max(delay,Math.min(30000,2000*2**Math.min(liveFailures-1,4)));liveFailure=delay>=30000?"Quote provider limited · retrying":"Quote feed temporarily unavailable · retrying";}
  else{liveFailures=0;liveRetryAt=0;liveFailure="";}
  const keep=new Set(liveIds());for(const ca of liveQuotes.keys())if(!keep.has(ca))liveQuotes.delete(ca);
 }finally{liveBusy=false;paintLive();}
}

const num=x=>x!==null&&x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
const usd=x=>num(x)===null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(Number(x));
const pct=x=>num(x)===null?"—":(Number(x)>0?"+":"")+Number(x).toFixed(2)+"%";
const tm=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleString("sk-SK",{timeZone:"Europe/Bratislava"}):"—";
const cls=x=>num(x)===null?"":Number(x)>0?"da-positive":Number(x)<0?"da-negative":"";
const node=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(className)e.className=className;return e;};
function stat(parent,label,value,className=""){const card=node("div",undefined,"da-stat"),strong=node("strong",value,className);card.append(node("span",label),strong);parent.append(card);return strong;}
function stats(key,items){const el=get(key);el.replaceChildren();return items.map(item=>stat(el,...item));}
function cell(row,text,className=""){const td=node("td",text,className);row.append(td);return td;}
function token(row,r){const td=node("td"),mint=r.contract;if(caPattern.test(mint||"")){const a=node("a",r.entry_snapshot?.symbol||r.entry_snapshot?.name||mint.slice(0,6)+"…"+mint.slice(-4));a.href="https://www.ruginspect.com/?ca="+encodeURIComponent(mint)+"#scanner";a.target="_blank";a.rel="noopener noreferrer";td.append(a);td.append(node("small",mint.slice(0,6)+"…"+mint.slice(-4)));}else td.textContent="—";row.append(td);}
function empty(parent,text,columns){const tr=node("tr"),td=node("td",text,"da-sub");td.colSpan=columns;tr.append(td);parent.append(tr);}
function renderControls(){
 const on=current?.config?.paper_enabled===true;const enabled=!!current&&!busy;
 get("toggle").disabled=!enabled;
 get("toggle").textContent=on?"Pause paper trading":current?.config?.paper_budget!=null?"Resume paper trading":"Start paper trading";
 get("paper-status").textContent=on?"PAPER RUNNING":"PAPER PAUSED";
 get("budget").disabled=!enabled||current?.paper?.open>0||current?.paper?.closed>0||on;
 get("wallet").disabled=!enabled;get("save-wallet").disabled=!enabled;
 get("prev").disabled=!enabled||page===0;get("next").disabled=!enabled||(page+1)*BATCH>=total;get("reload").disabled=busy;
}
async function refresh(){
 if(busy||panel.hidden||document.hidden)return;const client=window.BAGVYR_ADMIN_CLIENT;if(!client)return;
 busy=true;renderControls();
 try{
  const [config,st,summary,paper,positions,signals,strategies,strategyPositions]=await Promise.all([
   client.from("ri_sd_agent_settings").select("paper_enabled,paper_budget,public_wallet").eq("id",true).single(),
   client.from("ri_sd_agent_state").select("model,report,updated_at,last_review_day,last_tick_at").eq("id",true).single(),
   client.rpc("ri_sd_agent_summary"),client.rpc("ri_sd_agent_paper_summary"),
   client.from("ri_sd_paper_positions").select("*,ri_sd_signals(entry_snapshot)").order("opened_at",{ascending:false}).limit(80),
   client.from("ri_sd_signals").select("contract,announced_at,entry_mc,entry_price,outcome_mc,price_change_pct,mc_change_pct,outcome_status,outcome_at,risk_notes,entry_snapshot",{count:"exact"}).order("announced_at",{ascending:false}).range(page*BATCH,(page+1)*BATCH-1),
   client.rpc("ri_sd_strategy_summary"),
   client.from("ri_sd_strategy_positions").select("strategy_id,contract,units").is("closed_at",null).limit(100)
  ]);
  if([config,st,summary,paper,positions,signals,strategies,strategyPositions].some(r=>r.error)||!config.data||!st.data||!paper.data||!summary.data)throw Error("Admin data unavailable");
  current={config:config.data,state:st.data,summary:summary.data,paper:paper.data};total=signals.count??0;
  if(!editBudget&&document.activeElement!==get("budget"))get("budget").value=config.data.paper_budget??"";
  if(!editWallet&&document.activeElement!==get("wallet"))get("wallet").value=config.data.public_wallet??"";
  const wl=get("wallet-link");wl.hidden=!caPattern.test(config.data.public_wallet||"");if(!wl.hidden)wl.href="https://solscan.io/account/"+config.data.public_wallet;else wl.removeAttribute("href");
  const m=st.data.model||{},s=summary.data||{},p=paper.data||{},daily=st.data.report?.last_24h||{};
  get("model").textContent=m.status==="active"?"Validated model active":"Learning · "+(m.samples??0)+" measured training samples";
  const now=Date.now(),tick=Date.parse(st.data.last_tick_at);
  get("sync").textContent="Tracking: "+(Number.isFinite(tick)?tm(st.data.last_tick_at)+(now-tick>900000?" (stale)":""):"Waiting for first cycle")+" · Model review: "+(st.data.last_review_day||"Pending")+" · Daily at 23:00 Bratislava";
  stats("overview",[["First announced",s.announced??0],["Awaiting 24h",s.pending??0],["Price measured",s.measured??0],["Private research samples",s.research_observed??0],["Research 24h measured",s.research_measured??0],["Up",s.up??0,"da-positive"],["Down",s.down??0,"da-negative"],["Loss > 50%",s.severe??0,"da-negative"],["Median price Δ",pct(s.median_pct),cls(s.median_pct)],["Unavailable / MC only",(s.unavailable??0)+(s.mc_only??0)]]);
  stats("daily",[["Measured last review",daily.measured??"—"],["Up",daily.up??"—","da-positive"],["Down",daily.down??"—","da-negative"],["Severe",daily.severe??"—","da-negative"],["Average price Δ",pct(daily.average_pct),cls(daily.average_pct)],["Training / holdout",(m.train_samples??0)+" / "+(m.validation_samples??0)],["Eligible measured input",m.eligible_samples??"—"],["Research measured input",m.research_samples??"—"]]);
  const metrics=m.metrics;get("validation").textContent=metrics?"Validation Brier (lower is better): up "+Number(metrics.up_brier).toFixed(3)+" / baseline "+Number(metrics.up_baseline).toFixed(3)+" · severe "+Number(metrics.severe_brier).toFixed(3)+" / baseline "+Number(metrics.severe_baseline).toFixed(3):"Waiting for sufficient independent, time-ordered results; no prediction quality claimed yet.";
  const loss=get("loss");loss.replaceChildren();const notes=st.data.report?.loss_associations||[];if(!notes.length)loss.append(node("li","No reviewed associations yet."));else for(const item of notes)loss.append(node("li",item.finding+" · "+item.count+" observed"));
  const cash=num(p.cash),open=num(p.open_estimated),equity=cash!==null&&open!==null?cash+open:null,base=num(p.budget),delta=equity!==null&&base!==null?equity-base:null;
  liveSignals=[];livePositions=[];liveVariants=[];
  const portfolioCells=stats("portfolio",[["Starting balance",usd(p.budget)],["Virtual cash",usd(cash)],["Estimated equity",usd(equity)],["Total estimated P&L",usd(delta),cls(delta)],["Realized P&L",usd(p.realized_pnl),cls(p.realized_pnl)],["Open / closed",(p.open??0)+" / "+(p.closed??0)],["Closed winners",p.wins??0],["Stale marks",p.stale_positions??0]]);
  livePortfolio={cash,budget:base,count:Number(p.open??0),equityCell:portfolioCells[2],pnlCell:portfolioCells[3]};
  const ps=get("positions");ps.replaceChildren();
  if(!positions.data?.length)empty(ps,"No paper positions yet. Waiting for a token that meets the paper risk gates.",10);
  for(const row of positions.data||[]){const tr=node("tr");token(tr,{...row,entry_snapshot:row.ri_sd_signals?.entry_snapshot});const stale=!row.closed_at&&(Date.now()-Date.parse(row.last_at)>600000||num(row.last_liquidity)===null||Number(row.last_liquidity)<=0),val=row.closed_at?num(row.proceeds_usd):stale?null:num(row.units)*num(row.last_price)*.99,pl=val===null?null:val-Number(row.cost_usd);cell(tr,row.closed_at?row.exit_reason||"Closed":stale?"Open · stale":"Open");cell(tr,usd(row.cost_usd));cell(tr,price(row.entry_price));const priceCell=cell(tr,"—"),mcCell=cell(tr,"—"),valueCell=cell(tr,usd(val)),pnlCell=cell(tr,usd(pl),cls(pl));if(!row.closed_at)livePositions.push({...row,priceCell,mcCell,valueCell,pnlCell});const when=cell(tr,"Buy: "+tm(row.opened_at));if(row.closed_at)when.append(node("small","Sell: "+tm(row.closed_at)));const d=row.entry_decision||{},reason=cell(tr,row.rationale||"Paper entry");if(num(d.score)!==null)reason.append(node("small","Score "+d.score+" · Bundle "+d.bundlers+"% · Insider "+d.insiders+"% · Linked "+d.linked+"%"));if(num(d.model_rank)!==null)reason.append(node("small","Model rank "+Number(d.model_rank).toFixed(3)));if(row.closed_at)reason.append(node("small","Exit: "+row.exit_reason));else if(!stale)reason.append(node("small","Monitoring paper exit rules"));ps.append(tr);}
  const ex=get("strategies");ex.replaceChildren();
  const variants=Array.isArray(strategies.data)?strategies.data:[];
  for(const item of variants){const tr=node("tr");cell(tr,item.label||item.id);cell(tr,item.size_pct+"%");cell(tr,"−"+item.stop_pct+"% / +"+item.target_pct+"%");cell(tr,item.insider_exit_pct+"%");cell(tr,(item.open??0)+" / "+(item.closed??0));const equityCell=cell(tr,usd(item.equity));liveVariants.push({count:Number(item.open??0),cash:num(item.cash),equityCell,positions:(strategyPositions.data||[]).filter(p=>p.strategy_id===item.id)});cell(tr,usd(item.realized_pnl),cls(item.realized_pnl));ex.append(tr);}
  if(!variants.length)empty(ex,"No strategies yet.",7);
  const review=st.data.report?.strategy_review;
  get("strategy-state").textContent=review?.selected_strategy?"Validated paper candidate: "+review.selected_strategy:"Collecting comparable outcomes · no validated winner yet";
  const aspects=get("aspects");aspects.replaceChildren();const groups=st.data.report?.aspect_review||[];
  if(!groups.length)empty(aspects,"Waiting for at least 5 measured 24h outcomes per group.",5);
  for(const a of groups){const tr=node("tr");cell(tr,a.aspect+" · "+a.group);cell(tr,a.n);cell(tr,a.up_pct+"%");cell(tr,a.severe_pct+"%");cell(tr,pct(a.median_pct),cls(a.median_pct));aspects.append(tr);}
  const rows=get("signals");rows.replaceChildren();if(!signals.data?.length)empty(rows,"Waiting for eligible tokens in the next Smart Discovery refresh.",9);
  for(const r of signals.data||[]){const tr=node("tr");token(tr,r);cell(tr,tm(r.announced_at));cell(tr,usd(r.entry_mc));cell(tr,price(r.entry_price));const mcCell=cell(tr,"—"),priceCell=cell(tr,"—");liveSignals.push({contract:r.contract,mcCell,priceCell});cell(tr,usd(r.outcome_mc));const c=cell(tr,r.outcome_status==="measured"?pct(r.price_change_pct):r.outcome_status==="mc_only"?"Price unavailable":r.outcome_status==="pending"?"Awaiting 24h":"Unavailable",cls(r.price_change_pct));if(r.outcome_status==="mc_only")c.append(node("small","MC Δ "+pct(r.mc_change_pct)));if(r.outcome_at)c.append(node("small",tm(r.outcome_at)));const notes=Array.isArray(r.risk_notes)?r.risk_notes:[];cell(tr,notes.length?notes.join(" · "):r.outcome_status==="measured"&&Number(r.price_change_pct)<-50?"No explanatory signal confirmed":"—");rows.append(tr);}
  get("page").textContent=(page+1)+" / "+Math.max(1,Math.ceil(total/BATCH));paintLive();void liveTick();
 }catch(e){current=null;get("sync").textContent="Data unavailable or admin access denied. Refresh to retry.";}
 finally{busy=false;renderControls();}
}
async function save(patch){
 if(!current||busy)return;const client=window.BAGVYR_ADMIN_CLIENT;if(!client)return;busy=true;renderControls();
 try{const a=await client.from("ri_sd_agent_settings").update(patch).eq("id",true).select("paper_enabled,paper_budget,public_wallet").single();if(a.error||!a.data)throw Error("Update denied");current.config=a.data;editBudget=false;editWallet=false;get("sync").textContent="Settings saved.";}
 catch{get("sync").textContent="Settings not saved. Check admin permission and the paper budget.";}
 finally{busy=false;renderControls();void refresh();}
}
get("budget").addEventListener("input",()=>editBudget=true);
get("wallet").addEventListener("input",()=>editWallet=true);
get("toggle").onclick=()=>{if(!current)return;if(current.config.paper_enabled){void save({paper_enabled:false});return;}const budget=num((!current.paper.open&&!current.paper.closed)?get("budget").value:current.config.paper_budget);if(budget===null||budget<=0||budget>100000000){get("sync").textContent="Enter a valid virtual starting balance.";return;}void save(current.config.paper_budget===null||(!current.paper.open&&!current.paper.closed)?{paper_budget:budget,paper_enabled:true}:{paper_enabled:true});};
get("save-wallet").onclick=()=>{const v=get("wallet").value.trim();if(v&&!caPattern.test(v)){get("sync").textContent="Enter a public Solana address only, not a private key.";return;}void save({public_wallet:v||null});};
get("reload").onclick=()=>void refresh();
get("prev").onclick=()=>{if(page>0&&!busy){page--;void refresh();}};
get("next").onclick=()=>{if((page+1)*BATCH<total&&!busy){page++;void refresh();}};
document.addEventListener("bagvyr:admin-section",e=>{if(e.detail?.section==="discovery-agent")void refresh();});
window.addEventListener("bagvyr-admin-ready",()=>void refresh());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refresh();});
setInterval(()=>void refresh(),30000);
setInterval(()=>void liveTick(),1000);
void refresh();
})();
