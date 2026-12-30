(() => {
"use strict";
const panel=document.getElementById("discoveryAgentSection");if(!panel)return;
const get=k=>panel.querySelector("[data-da-"+k+"]"),views=[...panel.querySelectorAll("[data-da-page-view]")],tabs=[...panel.querySelectorAll("[data-da-view]")];
const BATCH=15,HISTORY=10, CA=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, FRESH=15000, ENGINE_FRESH=600000;
let current=null,busy=false,page=0,total=0,closedPage=0,closedTotal=0,activeView="portfolio",editBudget=false,editWallet=false;
let liveOpen=[],liveClosed=[],liveWatch=[],liveVariants=[],livePortfolio=null,liveBusy=false,liveRetryAt=0,liveFailure="",liveFetchedAt=0,failures=0;
let ideas=[],ideasBusy=false,ideasNext=0,ideasUpdated=0,ideasError=false;
const IDEA_MIN_MC=10000,IDEA_MAX_MC=40000,IDEA_MC_SCAN_MAX=60000,IDEA_SIZE=.05,IDEA_STOP=.10,IDEA_TARGET=.20,IDEA_MAX_POSITIONS=4;
const ideaBudget=()=>{const v=num(get("ideas-budget")?.value);return v!==null&&v>=1&&v<=1000000?v:null;};
function ideaRisk(r,q,now=Date.now()){
 const problems=[];
 const finiteWithin=(value,min,max)=>num(value)!==null&&num(value)>=min&&num(value)<=max;
 if(!ideasUpdated||now-ideasUpdated>240000||ideasUpdated>now+60000)problems.push("Discovery snapshot stale");
 if(!q||now-q.at>FRESH||q.at>now+60000||missing.has(r.contract)||positive(q.price)===null||positive(q.mc)===null)problems.push("Fresh market data unavailable");
 if(!q||!finiteWithin(q.mc,IDEA_MIN_MC,IDEA_MAX_MC))problems.push("MC outside $10K–$40K");
 if(!date(r.risk_at)||now-date(r.risk_at)>3600000||date(r.risk_at)>now+60000)problems.push("Risk scan stale");
 for(const [key,min,max,label] of [["score",80,100,"Score below 80 or unknown"],["bundlers",0,6,"Bundle above 6% or unknown"],["insiders",0,3,"Insiders above 3% or unknown"],["linked",0,3,"Linked above 3% or unknown"],["top10",0,23,"Top 10 above 23% or unknown"],["ath_drop",0,40,"ATH drop above 40% or unknown"]])if(!finiteWithin(r[key],min,max))problems.push(label);
 if(!q||positive(q.liq)===null||q.liq<2000)problems.push("Liquidity below $2K or unknown");
 if(!q||positive(q.vol)===null||q.vol<2000)problems.push("24h volume below $2K or unknown");
 return problems;
}
function makeIdea(r){
 const card=el("article",undefined,"da-trade"),head=el("div",undefined,"da-trade-head"),badge=el("strong","Checking…"),title=token({contract:r.contract,entry_snapshot:r});
 head.append(title,badge);card.append(head);
 const ca=el("div",r.contract,"da-sub");ca.style.overflowWrap="anywhere";card.append(ca);
 const grid=el("div",undefined,"da-metrics"),mc=metric(grid,"Market cap","—"),px=metric(grid,"Reference price","—"),liq=metric(grid,"Liquidity","—"),vol=metric(grid,"24h volume","—");
 metric(grid,"Scanner score",num(r.score)===null?"—":r.score+"/100");metric(grid,"ATH drop",share(r.ath_drop));metric(grid,"Top 10",share(r.top10));metric(grid,"Bundle",share(r.bundlers));metric(grid,"Insiders",share(r.insiders));metric(grid,"Linked",share(r.linked));
 card.append(grid);
 const plan=el("div",undefined,"da-metrics"),size=metric(plan,"Example position","—"),stop=metric(plan,"Stop reference","—"),target=metric(plan,"Profit reference","—"),worst=metric(plan,"Gross P&L at references","—");
 plan.hidden=true;card.append(plan);
 const why=el("p","Checking market…","da-sub"),riskTime=el("small","Risk scan "+tm(r.risk_at));card.append(why,riskTime);
 return {r,card,badge,mc,px,liq,vol,plan,size,stop,target,worst,why};
}
function paintIdeas(){
 if(activeView!=="ideas")return;
 const budget=ideaBudget(),size=budget===null?null:Math.floor(budget*IDEA_SIZE*100)/100;
 set(get("ideas-budget-info"),size===null||size<=0?"Enter a valid reference budget.":"Example only: "+usd(size)+" / position · up to "+IDEA_MAX_POSITIONS+" positions ("+usd(size*IDEA_MAX_POSITIONS)+") · stop −10% / target +20%.");
 const active=current?.state?.model?.status==="active";
 let pass=0,shown=0,waiting=0;
 for(const x of ideas){
  const q=quotes.get(x.r.contract),fresh=q&&Date.now()-q.at<=FRESH&&!missing.has(x.r.contract),liveMC=fresh?positive(q.mc):null,scannerMC=positive(x.r.market_cap_usd),reference=liveMC??scannerMC;
  x.card.hidden=reference===null||reference<IDEA_MIN_MC||reference>IDEA_MAX_MC;
  if(x.card.hidden)continue;shown++;
  const reasons=ideaRisk(x.r,fresh?q:null),eligible=!reasons.length&&!ideasError&&size!==null&&size>0;
  if(eligible)pass++;else if(!fresh)waiting++;
  set(x.mc,usd(reference)+(liveMC===null?" · snapshot":""));set(x.px,price(fresh?q.price:null));set(x.liq,usd(fresh?q.liq:null));set(x.vol,usd(fresh?q.vol:null));
  set(x.badge,eligible?"Passes filters":fresh?"Watch only":"Waiting for quote",eligible?"da-positive":"da-sub");
  x.plan.hidden=!eligible;
  if(eligible){set(x.size,usd(size));set(x.stop,"−10% · "+price(q.price*(1-IDEA_STOP)));set(x.target,"+20% · "+price(q.price*(1+IDEA_TARGET)));set(x.worst,usd(-size*IDEA_STOP)+" / +"+usd(size*IDEA_TARGET));}
  set(x.why,eligible?(active?"Research model available; outcome still uncertain.":"Rule-based watchlist · model not validated yet."):ideasError?"Discovery unavailable: wait for a fresh scan.":reasons.join(" · ")||"Reference budget invalid");
 }
 set(get("ideas-status"),ideasError?"Discovery data unavailable":ideasBusy&&!ideasUpdated?"Loading discovery…":pass+" passing · "+shown+" in range"+(waiting?" · "+waiting+" awaiting live quotes":"")+" · "+(active?"Research model active":"AI still learning"));
 const empty=get("ideas-empty");empty.hidden=shown>0;set(empty,ideasError?"Could not load discovery data. Retry shortly.":ideasBusy&&!ideasUpdated?"Checking discovery…":"No coins in the $10K–$40K range right now. Nothing is forced into the list.");
}
async function refreshIdeas(force=false){
 if(activeView!=="ideas"||!visible()||ideasBusy||(!force&&Date.now()<ideasNext))return;
 const client=window.BAGVYR_ADMIN_CLIENT;if(!client)return;
 ideasBusy=true;ideasNext=Date.now()+30000;paintIdeas();
 try{
  const result=await client.from("ri_smart_discovery_cache").select("snapshot,updated_at").eq("id",true).single();
  if(result.error||!result.data||!Array.isArray(result.data.snapshot?.items))throw Error("Discovery unavailable");
  ideasUpdated=date(result.data.updated_at);ideasError=false;
  const items=result.data.snapshot.items.filter(x=>CA.test(x?.contract||"")&&positive(x.market_cap_usd)!==null&&x.market_cap_usd<=IDEA_MC_SCAN_MAX);
  const unique=[...new Map(items.map(x=>[x.contract,x])).values()];
  unique.sort((a,b)=>(Number(b.market_cap_usd<=IDEA_MAX_MC)-Number(a.market_cap_usd<=IDEA_MAX_MC))||(num(b.score)??-1)-(num(a.score)??-1));
  ideas=unique.slice(0,30).map(makeIdea);get("ideas-list").replaceChildren(...ideas.map(x=>x.card));
 }catch{ideasError=true;}
 finally{ideasBusy=false;paintIdeas();void liveTick();}
}
const quotes=new Map(),saved=new Map(),missing=new Set(),expandedDetails=new Set();
const num=x=>x!==null&&x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
const positive=x=>num(x)!==null&&Number(x)>0?Number(x):null;
const nonnegative=x=>num(x)!==null&&Number(x)>=0?Number(x):null;
const usd=x=>num(x)===null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(Number(x));
const price=x=>num(x)===null?"—":"$"+new Intl.NumberFormat("en-US",{maximumSignificantDigits:6,useGrouping:false}).format(Number(x));
const pct=x=>num(x)===null?"—":(Number(x)>0?"+":"")+Number(x).toFixed(2)+"%";
const share=x=>num(x)===null?"—":Number(x).toFixed(2)+"%";
const delta=(a,b)=>num(a)!==null&&positive(b)!==null?(Number(a)/Number(b)-1)*100:null;
const cls=x=>num(x)===null?"":Number(x)>0?"da-positive":Number(x)<0?"da-negative":"";
const date=x=>{const t=Date.parse(x);return Number.isFinite(t)?t:0;};
const tm=x=>date(x)?new Date(x).toLocaleString("sk-SK",{timeZone:"Europe/Bratislava"}):"—";
const timeOf=x=>x?new Date(x).toLocaleTimeString("en-GB",{timeZone:"Europe/Bratislava"}):"—";
const el=(tag,text,className)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=String(text);if(className)a.className=className;return a;};
function set(e,value,shade){if(!e)return;const v=String(value);if(e.textContent!==v)e.textContent=v;if(shade!==undefined&&e.className!==shade)e.className=shade;}
const visible=()=>!panel.hidden&&!document.hidden;
function token(r){const box=el("div",undefined,"da-token"),ca=r.contract,s=r.ri_sd_signals?.entry_snapshot||r.entry_snapshot||{};if(CA.test(ca||"")){const link=el("a",s.symbol||s.name||ca.slice(0,6)+"…"+ca.slice(-4));link.href="https://www.ruginspect.com/?ca="+encodeURIComponent(ca)+"#scanner";link.target="_blank";link.rel="noopener noreferrer";box.append(link,el("small",ca.slice(0,6)+"…"+ca.slice(-4)));}else box.append(el("small","Unknown token"));return box;}
function metric(parent,name,value,shade=""){const box=el("div",undefined,"da-metric"),out=el("strong",value,shade);box.append(el("span",name),out);parent.append(box);return out;}
function stat(parent,name,value,shade=""){const box=el("div",undefined,"da-stat"),out=el("strong",value,shade);box.append(el("span",name),out);parent.append(box);return out;}
function stats(key,items){const box=get(key);box.replaceChildren();return items.map(item=>stat(box,...item));}
function cardEmpty(box,msg){box.replaceChildren(el("div",msg,"da-empty"));}
function detail(card,title,lines,key){const d=el("details");if(key){d.open=expandedDetails.has(key);d.addEventListener("toggle",()=>{if(d.open)expandedDetails.add(key);else expandedDetails.delete(key);});}d.append(el("summary",title));for(const l of lines.filter(Boolean))d.append(el("p",l));card.append(d);}
function cell(tr,value,shade=""){const td=el("td",value,shade);tr.append(td);return td;}
function emptyTable(box,msg,n){const tr=el("tr"),td=cell(tr,msg,"da-sub");td.colSpan=n;box.append(tr);}
function lastSaved(ca,source){
 if(!CA.test(ca||"")||!source)return;
 const at=date(source.last_at);if(!at)return;
 const old=saved.get(ca)||{},n={...old};
 const p=positive(source.last_price),m=nonnegative(source.last_mc);
 if(p!==null&&at>=(old.price?.at||0))n.price={value:p,at,source:"Scanner"};
 if(m!==null&&at>=(old.mc?.at||0))n.mc={value:m,at,source:"Scanner"};
 saved.set(ca,n);
}
function bestField(ca,key){
 const q=quotes.get(ca),s=saved.get(ca)?.[key],a=q&&q[key]!==null?{value:q[key],at:q.at,source:"DEX"}:q?.previous?.[key];
 if(a&&(!s||a.at>=s.at))return {...a,fresh:q?.[key]!==null&&q?.[key]!==undefined&&a.source==="DEX"&&Date.now()-a.at<=FRESH&&!missing.has(ca)};
 return s?{...s,fresh:false}:null;
}
function quoteSummary(ca,p,m){
 if(p?.fresh&&m?.fresh)return "DEX · "+timeOf(Math.min(p.at,m.at));
 const parts=[];if(p)parts.push("Price "+p.source+" "+timeOf(p.at));if(m)parts.push("MC "+m.source+" "+timeOf(m.at));
 return parts.length?"Last available · "+parts.join(" · "):"Market data unavailable";
}
function paintQuote(r){
 const p=bestField(r.contract,"price"),m=bestField(r.contract,"mc");
 set(r.priceCell,price(p?.value));set(r.mcCell,usd(m?.value));set(r.quoteNote,quoteSummary(r.contract,p,m));
 if(r.changeCell){const change=delta(p?.value,r.entry_price);set(r.changeCell,pct(change),cls(change));}
 if(r.mcChangeCell){const change=delta(m?.value,r.entry_mc);set(r.mcChangeCell,pct(change),cls(change));}
}
function selectPairs(batch,pairs,at){
 const best=new Map(),want=new Set(batch);
 for(const p of pairs){const ca=p?.baseToken?.address,px=positive(p?.priceUsd),liq=nonnegative(p?.liquidity?.usd),mc=nonnegative(p?.marketCap);if(p?.chainId!=="solana"||!want.has(ca)||(px===null&&mc===null)||liq===null)continue;const old=best.get(ca);if(!old||liq>old.liq)best.set(ca,{price:px,mc,liq,vol:nonnegative(p?.volume?.h24),at});}
 return best;
}
function mergeQuote(ca,q){
 const prev=quotes.get(ca),prior=key=>prev?.[key]!==null&&prev?.[key]!==undefined?{value:prev[key],at:prev.at,source:"DEX"}:prev?.previous?.[key];
 quotes.set(ca,{...q,previous:{mc:prior("mc"),price:prior("price")}});missing.delete(ca);
}
function mark(r){
 const q=quotes.get(r.contract),u=positive(r.units);
 if(!u)return null;
 if(q&&Date.now()-q.at<=FRESH&&!missing.has(r.contract)&&q.liq>0&&positive(q.price)!==null)return {value:u*q.price*.99,live:true};
 const p=positive(r.last_price),liq=positive(r.last_liquidity);
 if(p!==null&&liq!==null&&Date.now()-date(r.last_at)<=ENGINE_FRESH)return {value:u*p*.99,live:false};
 return null;
}
function sumMarks(rows,count){if(rows.length!==count)return null;const xs=rows.map(mark);return xs.some(x=>x===null)?null:{value:xs.reduce((s,x)=>s+x.value,0),live:xs.every(x=>x.live)};}
const liveIds=()=>[...new Set([...liveOpen,...(activeView==="portfolio"?liveClosed:[]),...(activeView==="watch"?liveWatch:[]),...(activeView==="ideas"?ideas.map(x=>x.r):[]),...(activeView==="strategies"?liveVariants.flatMap(v=>v.positions):[])].map(r=>r.contract).filter(ca=>CA.test(ca||"")))];
function paint(){
 if(!visible()||!current)return;
 for(const r of liveOpen){paintQuote(r);const v=mark(r),pl=v===null?null:v.value-Number(r.cost_usd);set(r.valueCell,usd(v?.value));set(r.resultCell,usd(pl),cls(pl));set(r.returnCell,pct(delta(v?.value,r.cost_usd)),cls(pl));set(r.markNote,v?.live?"Live estimate":v?"Latest scanner estimate":"Value unavailable");}
 if(activeView==="portfolio")for(const r of liveClosed)paintQuote(r);
 if(activeView==="watch")for(const r of liveWatch)paintQuote(r);
 if(activeView==="ideas")paintIdeas();
 if(livePortfolio){const v=sumMarks(liveOpen,livePortfolio.count),eq=v!==null&&livePortfolio.cash!==null?v.value+livePortfolio.cash:null,pl=eq!==null&&livePortfolio.budget!==null?eq-livePortfolio.budget:null;set(livePortfolio.equityCell,usd(eq));set(livePortfolio.pnlCell,usd(pl),cls(pl));set(get("value-status"),v?v.live?"Portfolio valued from latest market quotes.":"Portfolio includes last scanner estimates.":"Portfolio value temporarily unavailable; cash and closed trades remain recorded.");}
 if(activeView==="strategies")for(const v of liveVariants){const m=sumMarks(v.positions,v.count),eq=m!==null&&v.cash!==null?m.value+v.cash:null,pl=eq!==null&&v.budget!==null?eq-v.budget:null;set(v.equityCell,usd(eq));set(v.resultCell,usd(pl),"da-result "+cls(pl));set(v.note,m?m.live?"Live estimate":"Scanner estimate":"Value unavailable");}
 const ids=liveIds(),ready=ids.filter(ca=>{const p=bestField(ca,"price"),m=bestField(ca,"mc");return p?.fresh&&m?.fresh;}).length;
 const status=!ids.length?"No coins to refresh":liveFailure?"Market feed delayed · "+ready+"/"+ids.length+" live · "+(liveFetchedAt?"Last response "+timeOf(liveFetchedAt):"Retrying"):liveFetchedAt?"Market · "+ready+"/"+ids.length+" live · Fetched "+timeOf(liveFetchedAt):"Fetching market data…";
 set(get("live-status"),status);get("live-dot").dataset.state=ready===ids.length&&ready>0&&!liveFailure?"live":"waiting";
}
async function liveTick(){
 if(!visible()||!current)return;paint();if(liveBusy||Date.now()<liveRetryAt)return;
 const ids=liveIds();if(!ids.length)return;liveBusy=true;
 try{
  const groups=[];for(let i=0;i<ids.length;i+=30)groups.push(ids.slice(i,i+30));
  const results=await Promise.allSettled(groups.map(async batch=>{
   const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),5500);
   try{const res=await fetch("https://api.dexscreener.com/tokens/v1/solana/"+batch.join(","),{cache:"no-store",credentials:"omit",signal:ctrl.signal});if(!res.ok){const e=new Error("HTTP "+res.status);e.code=res.status;e.retry=res.headers.get("retry-after");throw e;}const pairs=await res.json();if(!Array.isArray(pairs))throw Error("Invalid quote response");return {batch,found:selectPairs(batch,pairs,Date.now())};}finally{clearTimeout(timeout);}
  }));
  let failed=false,delay=0;
  for(const result of results){if(result.status==="fulfilled"){for(const ca of result.value.batch){const q=result.value.found.get(ca);if(q)mergeQuote(ca,q);else missing.add(ca);}liveFetchedAt=Date.now();}else{failed=true;const e=result.reason,retry=Number(e?.retry);delay=Math.max(delay,e?.code===429||e?.code===403?30000:0,Number.isFinite(retry)&&retry>0?Math.min(retry*1000,120000):0);}}
  if(failed){failures++;liveRetryAt=Date.now()+Math.max(delay,Math.min(30000,2000*2**Math.min(failures-1,4)));liveFailure="Retrying";}
  else{liveFailure="";failures=0;liveRetryAt=0;}
  // Keep the last known quote rather than erasing it when a provider omits a token.
  // Limit cache to the current data set to avoid unbounded growth across pages.
  const keep=new Set([...liveOpen,...liveClosed,...liveWatch,...ideas.map(x=>x.r),...liveVariants.flatMap(v=>v.positions)].map(r=>r.contract));for(const ca of quotes.keys())if(!keep.has(ca)){quotes.delete(ca);missing.delete(ca);}
 }finally{liveBusy=false;paint();}
}
function makeTrade(r,closed){
 const card=el("div",undefined,"da-trade"),head=el("div",undefined,"da-trade-head"),resultWrap=el("div",undefined,"da-result"),net=closed&&num(r.proceeds_usd)!==null?Number(r.proceeds_usd)-Number(r.cost_usd):null;
 const resultCell=el("div",usd(net),cls(net)),returnCell=el("small",pct(closed?delta(r.proceeds_usd,r.cost_usd):null)),markNote=el("small",closed?"Realized P&L":"Pending quote");
 resultWrap.append(resultCell,returnCell,markNote);head.append(token(r),resultWrap);card.append(head);
 const metrics=el("div",undefined,"da-metrics"),d=r.entry_decision||{};
 metric(metrics,"Invested",usd(r.cost_usd));const valueCell=metric(metrics,closed?"Sold for":"Position value",closed?usd(r.proceeds_usd):"—");
 metric(metrics,"MC at buy",usd(d.mc));const mcCell=metric(metrics,closed?"MC now (after sale)":"Current MC","—");
 metric(metrics,"Buy price",price(r.entry_price));const priceCell=metric(metrics,closed?"Price now (after sale)":"Current price","—");
 const mcChangeCell=metric(metrics,"MC change since buy","—");if(closed)metric(metrics,"Exit price",price(r.exit_price));card.append(metrics);
 const quoteNote=el("small","Waiting for market data","da-quote-note");card.append(quoteNote,el("small","Bought "+tm(r.opened_at)+(closed?" · Sold "+tm(r.closed_at):"")));
 detail(card,closed?"Why the AI sold":"Why the AI bought",[
 closed?(r.exit_reason||"Closed"):r.rationale||"Paper entry",
 closed?r.rationale||"":null,
 num(d.score)!==null?"Score "+d.score+" · Bundle "+share(d.bundlers)+" · Insider "+share(d.insiders)+" · Linked "+share(d.linked):null,
 num(d.stop_pct)!==null?"Stop −"+d.stop_pct+"% · Target +"+d.target_pct+"%":null,
 num(d.model_rank)!==null?"Model rank "+Number(d.model_rank).toFixed(3):null],(closed?"closed:":"open:")+r.contract);
 return {card,row:{...r,entry_mc:d.mc,priceCell,mcCell,mcChangeCell,quoteNote,valueCell,resultCell,returnCell,markNote}};
}
function makeWatch(r){
 const card=el("div",undefined,"da-trade"),head=el("div",undefined,"da-trade-head"),result=el("div",undefined,"da-result"),changeCell=el("div","—");result.append(changeCell,el("small","Price change since detection"));head.append(token(r),result);card.append(head);
 const m=el("div",undefined,"da-metrics");metric(m,"MC at detection",usd(r.entry_mc));const mcCell=metric(m,"Current MC","—");metric(m,"Price at detection",price(r.entry_price));const priceCell=metric(m,"Current price","—");const mcChangeCell=metric(m,"MC change","—");const outcome=r.outcome_status==="measured"?pct(r.price_change_pct):r.outcome_status==="mc_only"?"MC only "+pct(r.mc_change_pct):r.outcome_status==="pending"?"Awaiting 24h":"Unavailable";metric(m,"Measured 24h return",outcome,cls(r.price_change_pct));card.append(m);
 const quoteNote=el("small","Waiting for market data","da-quote-note");card.append(quoteNote,el("small","Detected "+tm(r.announced_at)));const notes=Array.isArray(r.risk_notes)?r.risk_notes:[];if(notes.length||r.outcome_at)detail(card,"24h outcome",["MC: "+usd(r.outcome_mc),r.outcome_at?"Measured "+tm(r.outcome_at):null,...notes],"watch:"+r.contract);
 return {card,row:{...r,priceCell,mcCell,changeCell,mcChangeCell,quoteNote}};
}
function renderControls(){
 const on=current?.config?.paper_enabled===true,enabled=!!current&&!busy;
 set(get("paper-status"),current?on?"SIMULATION RUNNING":"SIMULATION PAUSED":"Loading…",on?"da-status da-positive":"da-status");
 set(get("toggle"),on?"Pause paper trading":current?.config?.paper_budget!=null?"Resume paper trading":"Start paper trading");get("toggle").disabled=!enabled;
 get("budget").disabled=!enabled||current?.paper?.open>0||current?.paper?.closed>0||on;
 get("wallet").disabled=!enabled;get("save-wallet").disabled=!enabled;
 get("prev").disabled=!enabled||page===0;get("next").disabled=!enabled||(page+1)*BATCH>=total;get("closed-prev").disabled=!enabled||closedPage===0;get("closed-next").disabled=!enabled||(closedPage+1)*HISTORY>=closedTotal;get("reload").disabled=busy;
}
async function refresh(){
 if(busy||!visible())return;const client=window.BAGVYR_ADMIN_CLIENT;if(!client)return;
 busy=true;renderControls();
 try{
  const rel="*,ri_sd_signals(entry_snapshot,last_at,last_mc,last_price)";
  const [config,st,summary,paper,open,closed,signals,variants,positions,kol]=await Promise.all([
   client.from("ri_sd_agent_settings").select("paper_enabled,paper_budget,public_wallet").eq("id",true).single(),
   client.from("ri_sd_agent_state").select("model,report,updated_at,last_review_day,last_tick_at").eq("id",true).single(),
   client.rpc("ri_sd_agent_summary"),client.rpc("ri_sd_agent_paper_summary"),
   client.from("ri_sd_paper_positions").select(rel).is("closed_at",null).order("opened_at",{ascending:false}).limit(20),
   client.from("ri_sd_paper_positions").select(rel,{count:"exact"}).not("closed_at","is",null).order("closed_at",{ascending:false}).range(closedPage*HISTORY,(closedPage+1)*HISTORY-1),
   client.from("ri_sd_signals").select("contract,announced_at,entry_mc,entry_price,last_at,last_mc,last_price,outcome_mc,price_change_pct,mc_change_pct,outcome_status,outcome_at,risk_notes,entry_snapshot",{count:"exact"}).order("announced_at",{ascending:false}).range(page*BATCH,(page+1)*BATCH-1),
   client.rpc("ri_sd_strategy_summary"),
   client.from("ri_sd_strategy_positions").select("strategy_id,contract,units,last_at,last_price,last_liquidity").is("closed_at",null).limit(100),
   client.rpc("ri_sd_kol_dashboard")
  ]);
  const responses=[config,st,summary,paper,open,closed,signals,variants,positions];if(responses.some(r=>r.error)||!config.data||!st.data||!paper.data||!summary.data)throw Error("Admin data unavailable");
  current={config:config.data,state:st.data,summary:summary.data,paper:paper.data};total=signals.count??0;closedTotal=closed.count??0;
  if(!editBudget&&document.activeElement!==get("budget"))get("budget").value=config.data.paper_budget??"";
  if(!editWallet&&document.activeElement!==get("wallet"))get("wallet").value=config.data.public_wallet??"";
  const wl=get("wallet-link");wl.hidden=!CA.test(config.data.public_wallet||"");if(!wl.hidden)wl.href="https://solscan.io/account/"+config.data.public_wallet;else wl.removeAttribute("href");
  const m=st.data.model||{},s=summary.data||{},p=paper.data||{},daily=st.data.report?.last_24h||{},cash=num(p.cash),budget=num(p.budget);
  set(get("sync"),"Trading engine: "+tm(st.data.last_tick_at)+(Date.now()-date(st.data.last_tick_at)>900000?" · delayed":"")+" · Market checked every second while open; provider may cache quotes.");
  const closedCount=num(p.closed),winCount=num(p.wins),measuredCount=num(s.measured),researchCount=num(s.research_measured);
  const winValid=Number.isInteger(closedCount)&&Number.isInteger(winCount)&&closedCount>=0&&winCount>=0&&winCount<=closedCount;
  const winText=winValid?(closedCount>0?winCount+" / "+closedCount+" profitable ("+(100*winCount/closedCount).toFixed(0)+"%)":"No closed trades yet"):"Win rate unavailable";
  const sampleText=measuredCount!==null&&researchCount!==null?measuredCount+" measured signals · "+researchCount+" measured research samples":"Outcome data unavailable";
  const reviewText=m.status==="active"?"Paper model validated on held-out data; not a live-trading validation.":"Paper model not yet validated.";
  set(get("paper-review"),winText+" · "+sampleText+" · "+reviewText);
  const px=stats("portfolio",[["Portfolio value","—"],["Total P&L","—"],["Available cash",usd(cash)],["Starting balance",usd(budget)],["Open / closed",(p.open??0)+" / "+(p.closed??0)],["Realized P&L",usd(p.realized_pnl),cls(p.realized_pnl)]]);
  livePortfolio={cash,budget,count:Number(p.open??0),equityCell:px[0],pnlCell:px[1]};
  saved.clear();for(const r of [...(open.data||[]),...(closed.data||[])]){lastSaved(r.contract,r.ri_sd_signals);lastSaved(r.contract,r);}
  for(const r of signals.data||[])lastSaved(r.contract,r);
  for(const r of positions.data||[])lastSaved(r.contract,r);
  liveOpen=[];liveClosed=[];liveWatch=[];liveVariants=[];
  const openBox=get("positions"),closedBox=get("trade-history"),watchBox=get("signals"),variantBox=get("strategies");for(const a of [openBox,closedBox,watchBox,variantBox])a.replaceChildren();
  for(const r of open.data||[]){const x=makeTrade(r,false);openBox.append(x.card);liveOpen.push(x.row);}
  for(const r of closed.data||[]){const x=makeTrade(r,true);closedBox.append(x.card);liveClosed.push(x.row);}
  for(const r of signals.data||[]){const x=makeWatch(r);watchBox.append(x.card);liveWatch.push(x.row);}
  if(!liveOpen.length)cardEmpty(openBox,"No open positions. Waiting for an eligible coin.");
  if(!liveClosed.length)cardEmpty(closedBox,"No closed trades yet.");
  if(!liveWatch.length)cardEmpty(watchBox,"Waiting for eligible tokens.");
  set(get("open-count"),"("+String(p.open??0)+")");set(get("closed-count"),"("+String(p.closed??0)+")");set(get("watch-count"),total+" tracked · "+(s.pending??0)+" awaiting 24h");
  const list=Array.isArray(variants.data)?variants.data:[];
  list.sort((a,b)=>{const order={quick:0,balanced:1,patient:2,kolquick:3,koltrend:4,koltrail:5,controlquick:6,controltrend:7,controltrail:8},aType=a.id.split("-")[0],bType=b.id.split("-")[0];return (order[aType]??9)-(order[bType]??9)||a.size_pct-b.size_pct;});
  let lastGroup=null;
  for(const v of list){const group=v.id.startsWith("kol")?"KOL-confirmed entries":v.id.startsWith("control")?"Comparison without KOL condition":"Standard strategies";
    if(group!==lastGroup){const heading=el("h4",group);heading.style.gridColumn="1 / -1";heading.style.margin="12px 0 0";variantBox.append(heading);lastGroup=group;}
    const card=el("article",undefined,"da-strategy"),label=v.label||v.id;card.append(el("h4",label));const resultCell=el("div","—","da-result"),note=el("small","Latest estimate");card.append(resultCell,note);const grid=el("div",undefined,"da-metrics"),equityCell=metric(grid,"Portfolio value",usd(v.equity));metric(grid,"Realized P&L",usd(v.realized_pnl),cls(v.realized_pnl));metric(grid,"Stop / target","−"+v.stop_pct+"% / +"+v.target_pct+"%");metric(grid,"Insider exit",v.insider_exit_pct+"%");metric(grid,"Open / closed",(v.open??0)+" / "+(v.closed??0));metric(grid,"Wins / losses",(v.wins??0)+" / "+(v.losses??0));metric(grid,"Average win",pct(v.avg_win_pct),cls(v.avg_win_pct));metric(grid,"Average loss",pct(v.avg_loss_pct),cls(v.avg_loss_pct));metric(grid,"Loss ≥ 50%",v.severe_losses??0);card.append(grid);variantBox.append(card);liveVariants.push({count:Number(v.open??0),cash:num(v.cash),budget:num(v.budget),equityCell,resultCell,note,positions:(positions.data||[]).filter(r=>r.strategy_id===v.id)});}
  if(!list.length)cardEmpty(variantBox,"No strategies yet.");
  const review=st.data.report?.strategy_review,kReview=st.data.report?.kol_strategy_review;
  set(get("strategy-state"),kReview?.selected_strategy?"KOL validated (paper): "+kReview.selected_strategy:review?.selected_strategy?"Standard validated (paper): "+review.selected_strategy:"Testing · no validated winner");
  const kFeed=get("kol-feed"),k=kol?.data;if(kFeed)set(kFeed,k&&!kol.error?"KOL wallets sampled: "+k.sampled+" / "+k.wallets+" · "+k.limited+" limited · Last 24h: "+k.buys+" buys / "+k.sells+" sells · Updated "+tm(k.updated_at):"KOL feed coverage unavailable");
  const kNote=get("kol-review");if(kNote)set(kNote,kReview?.selected_strategy?"Independent paper holdout candidate: "+kReview.selected_strategy:"KOL comparison collecting outcomes · no proven advantage yet");
  set(get("model"),m.status==="active"?"Validated model active":"Collecting outcomes");
  stats("overview",[["Tracked coins",s.announced??0],["Waiting for 24h",s.pending??0],["Measured 24h",s.measured??0],["Research samples",s.research_observed??0],["Research measured",s.research_measured??0],["Loss > 50%",s.severe??0,"da-negative"],["Up / down",(s.up??0)+" / "+(s.down??0)],["Median price change",pct(s.median_pct),cls(s.median_pct)]]);
  stats("daily",[["Measured last review",daily.measured??"—"],["Up / down",(daily.up??"—")+" / "+(daily.down??"—")],["Severe",daily.severe??"—"],["Average return",pct(daily.average_pct),cls(daily.average_pct)],["Training / holdout",(m.train_samples??0)+" / "+(m.validation_samples??0)],["Eligible measured input",m.eligible_samples??"—"],["Research measured input",m.research_samples??"—"]]);
  const met=m.metrics;set(get("validation"),met?"Validation Brier (lower is better): up "+Number(met.up_brier).toFixed(3)+" / baseline "+Number(met.up_baseline).toFixed(3)+" · severe "+Number(met.severe_brier).toFixed(3)+" / baseline "+Number(met.severe_baseline).toFixed(3):"Waiting for independent results before selecting a better strategy.");
  const loss=get("loss");loss.replaceChildren();const notes=st.data.report?.loss_associations||[];if(!notes.length)loss.append(el("li","No reviewed associations yet."));else for(const item of notes)loss.append(el("li",item.finding+" · "+item.count+" observed"));
  const aspects=get("aspects");aspects.replaceChildren();const groups=st.data.report?.aspect_review||[];if(!groups.length)emptyTable(aspects,"Waiting for at least 5 measured 24h outcomes per group.",5);
  for(const a of groups){const tr=el("tr");cell(tr,a.aspect+" · "+a.group);cell(tr,a.n);cell(tr,a.up_pct+"%");cell(tr,a.severe_pct+"%");cell(tr,pct(a.median_pct),cls(a.median_pct));aspects.append(tr);}
  set(get("page"),(page+1)+" / "+Math.max(1,Math.ceil(total/BATCH)));set(get("closed-page"),(closedPage+1)+" / "+Math.max(1,Math.ceil(closedTotal/HISTORY)));
  paint();void liveTick();void refreshIdeas();
 }catch(e){set(get("sync"),"Admin data refresh delayed. Retrying automatically.");console.warn("Trading lab refresh:",e.message);}
 finally{busy=false;renderControls();}
}
async function save(patch){
 if(!current||busy)return;const client=window.BAGVYR_ADMIN_CLIENT;if(!client)return;busy=true;renderControls();
 try{const a=await client.from("ri_sd_agent_settings").update(patch).eq("id",true).select("paper_enabled,paper_budget,public_wallet").single();if(a.error||!a.data)throw Error("Update denied");current.config=a.data;editBudget=false;editWallet=false;set(get("sync"),"Settings saved.");}
 catch{set(get("sync"),"Settings not saved. Check admin permission and the paper budget.");}
 finally{busy=false;renderControls();void refresh();}
}
function switchView(view){activeView=view;for(const p of views)p.hidden=p.dataset.daPageView!==view;for(const t of tabs)t.setAttribute("aria-pressed",String(t.dataset.daView===view));paint();void liveTick();if(view==="ideas")void refreshIdeas(true);}
for(const t of tabs)t.addEventListener("click",()=>switchView(t.dataset.daView));
get("budget").addEventListener("input",()=>editBudget=true);
if(get("ideas-budget"))get("ideas-budget").addEventListener("input",paintIdeas);
if(get("ideas-refresh"))get("ideas-refresh").addEventListener("click",()=>void refreshIdeas(true));
get("wallet").addEventListener("input",()=>editWallet=true);
get("toggle").onclick=()=>{if(!current)return;if(current.config.paper_enabled){void save({paper_enabled:false});return;}const budget=num((!current.paper.open&&!current.paper.closed)?get("budget").value:current.config.paper_budget);if(budget===null||budget<=0||budget>100000000){switchView("settings");set(get("sync"),"Enter a valid virtual starting balance in Settings.");get("budget").focus();return;}void save(current.config.paper_budget===null||(!current.paper.open&&!current.paper.closed)?{paper_budget:budget,paper_enabled:true}:{paper_enabled:true});};
get("save-wallet").onclick=()=>{const v=get("wallet").value.trim();if(v&&!CA.test(v)){set(get("sync"),"Enter a public Solana address only, not a private key.");return;}void save({public_wallet:v||null});};
get("reload").onclick=()=>{void refresh();void liveTick();};
get("prev").onclick=()=>{if(page>0&&!busy){page--;void refresh();}};
get("next").onclick=()=>{if((page+1)*BATCH<total&&!busy){page++;void refresh();}};
get("closed-prev").onclick=()=>{if(closedPage>0&&!busy){closedPage--;void refresh();}};
get("closed-next").onclick=()=>{if((closedPage+1)*HISTORY<closedTotal&&!busy){closedPage++;void refresh();}};
const wake=()=>{if(visible()){void refresh();void liveTick();}};
document.addEventListener("bagvyr:admin-section",e=>{if(e.detail?.section==="discovery-agent")wake();});
window.addEventListener("bagvyr-admin-ready",wake);document.addEventListener("visibilitychange",wake);
if(typeof MutationObserver!=="undefined")new MutationObserver(wake).observe(panel,{attributes:true,attributeFilter:["hidden"]});
setInterval(()=>void refresh(),15000);setInterval(()=>void liveTick(),1000);wake();
})();
