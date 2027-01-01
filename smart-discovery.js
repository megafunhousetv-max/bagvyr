(() => {
"use strict";
if(window.RI_DISCOVERY)return;
const CA=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const PAGE=15, MARKET_MAX_AGE=5*60e3, RISK_MAX_AGE=60*60e3;
const defaults={minMC:"10000",maxMC:"500000",minAge:"",maxAge:"7",minLiquidity:"2000",minVolume:"2000",launch:"all",maxDrop:"40"};
let filters={...defaults},page=1,queue=false,view="auto",allowed=false,admin=false,accessLoading=false,accessVersion=0,accessAt=0,loadedAt=0,snapshot=null,panel=null,request=null,userId=null;
const el=(tag,cls="",value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;};
const n=v=>v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const money=v=>n(v)===null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2}).format(Number(v));
const percent=v=>n(v)===null?"—":Number(v).toLocaleString("en-US",{maximumFractionDigits:2})+"%";
const timestamp=v=>Number.isFinite(Date.parse(v))?Date.parse(v):null;
const age=v=>{const t=timestamp(v);return t===null||t>Date.now()?null:(Date.now()-t)/864e5;};
const ageText=v=>v===null?"—":v<1?Math.floor(v*24)+"h":v.toFixed(v<10?1:0)+"d";
const fresh=(v,max)=>timestamp(v)!==null&&Date.now()-Date.parse(v)>=-10000&&Date.now()-Date.parse(v)<=max;
const safeImg=v=>{try{const u=new URL(v);return u.protocol==="https:"?u.href:null;}catch{return null;}};
const inputValue=(key,fallback)=>n(filters[key])??fallback;
function accessChanged(value,isAdmin){const changed=allowed!==value||admin!==isAdmin;allowed=value;admin=isAdmin;if(!value){snapshot=null;loadedAt=0;queue=false;view="auto";panel=null;}if(changed){document.dispatchEvent(new Event("ri:discovery-access"));if(value&&location.hash==="#trending")void load(false,true);}}
async function checkAccess(force=false){
 if(accessLoading||!force&&Date.now()-accessAt<30000)return;
 const client=window.RI_ACCOUNT_CLIENT;if(!client){accessChanged(false,false);return;}
 const version=accessVersion;accessLoading=true;
 try{
 const sess=await client.auth.getSession();const uid=sess.data?.session?.user?.id;
 if(version!==accessVersion)return;
 if(!uid){userId=null;accessChanged(false,false);return;}
 if(userId!==uid){userId=uid;snapshot=null;queue=false;view="auto";loadedAt=0;}
 const [config,access]=await Promise.all([client.from("ri_smart_discovery_config").select("premium_enabled,collection_enabled").eq("id",true).maybeSingle(),client.rpc("ri_premium_access")]);
 if(version!==accessVersion)return;
 if(config.error||access.error||!config.data||!access.data){accessChanged(false,false);return;}
 const a=access.data;accessChanged(a.is_admin===true||config.data.premium_enabled===true&&a.premium_active===true,a.is_admin===true);accessAt=Date.now();
 }catch{if(version===accessVersion)accessChanged(false,false);}finally{accessLoading=false;if(version!==accessVersion)void checkAccess(true);}
}
function active(){return allowed&&panel?.isConnected&&location.hash==="#trending"&&!document.hidden&&!document.getElementById("trendingRoot")?.classList.contains("ri-showing-smart-money");}
function limits(){
 return {minMC:Math.max(10000,inputValue("minMC",10000)),maxMC:Math.min(500000,inputValue("maxMC",500000)),minAge:inputValue("minAge",0),maxAge:inputValue("maxAge",Infinity),minLiquidity:Math.max(1000,inputValue("minLiquidity",1000)),minVolume:Math.max(1000,inputValue("minVolume",1000)),drop:Math.min(50,Math.max(30,inputValue("maxDrop",40)))};
}
function marketPass(row,l,ignoreAge=false){
 if(!CA.test(row.contract||"")||!fresh(row.market_at,MARKET_MAX_AGE))return false;
 const mc=n(row.market_cap_usd), liq=n(row.liquidity_usd), vol=n(row.volume_24h_usd), a=age(row.created_at);
 return mc!==null&&mc>=l.minMC&&mc<=l.maxMC&&liq!==null&&liq>=l.minLiquidity&&vol!==null&&vol>=l.minVolume&&(ignoreAge&&a===null||a!==null&&a>=l.minAge&&a<=l.maxAge||a===null&&l.minAge===0&&l.maxAge===Infinity)&& (filters.launch==="all"||row.launch?.status===filters.launch);
}
function fullyChecked(r){
 return CA.test(r.contract||"")&&fresh(r.market_at,MARKET_MAX_AGE)&&fresh(r.risk_at,RISK_MAX_AGE)&&age(r.created_at)!==null&&n(r.market_cap_usd)!==null&&r.market_cap_usd>=10000&&r.market_cap_usd<=500000&&n(r.bundlers)!==null&&r.bundlers>=0&&r.bundlers<=6&&["insiders","linked"].every(k=>n(r[k])!==null&&r[k]>=0&&r[k]<=6)&&n(r.score)!==null&&r.score>=80&&n(r.ath_drop)!==null&&r.ath_drop<=60&&["top10","bundlers","insiders","linked","ath_drop","liquidity_usd","volume_24h_usd"].every(k=>n(r[k])!==null)&&["bonding","migrated","migration_pending"].includes(r.launch?.status)&&(r.launch.status!=="bonding"||n(r.launch.progress)!==null);
}
const signed=v=>v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(Number(v))?Number(v):null;
const meme=r=>r.category==="Meme / Community"&&!!r.category_evidence;
function popularity(r){
 const a=r.activity,buys=n(a?.buys_1h),sells=n(a?.sells_1h),vol=n(a?.volume_1h_usd);
 if(!a||buys===null||sells===null||vol===null||signed(a.price_change_1h)===null||buys+sells<40||vol<1000||r.volume_24h_usd<10000)return null;
 return Math.log1p(buys+sells)*12+Math.log1p(vol)*6+Math.log1p(r.liquidity_usd)*2;
}
function riskReasons(r,l){return [[r.ath_drop>l.drop,"ATH drawdown"],[r.bundlers>2,"Bundlers"],[r.insiders>3,"Insiders"],[r.linked>3,"Linked wallets"],[r.top10>23,"Top 10"]].filter(x=>x[0]).map(x=>x[1]);}
function riskState(r,l){
 const keys=["score","top10","bundlers","insiders","linked","ath_drop"];
 if(!fresh(r.risk_at,RISK_MAX_AGE))return "Pending";
 if((n(r.score)!==null&&r.score<80)||(n(r.top10)!==null&&r.top10>23)||(n(r.bundlers)!==null&&r.bundlers>2)||(n(r.insiders)!==null&&r.insiders>3)||(n(r.linked)!==null&&r.linked>3)||(n(r.ath_drop)!==null&&r.ath_drop>l.drop))return "Outside limits";
 if(keys.some(k=>n(r[k])===null))return "Pending";
 return r.score>=80&&r.top10<=23&&r.bundlers<=2&&r.insiders<=3&&r.linked<=3&&r.ath_drop<=l.drop?"Match":"Outside limits";
}
function field(key,label,type="number",options={}){
 const wrap=el("label","sd-field");wrap.append(el("span","",label));
 const input=el(type==="select"?"select":"input","sd-input");input.setAttribute("aria-label",label);input.dataset.sdField=key;
 if(type==="select"){for(const [v,t] of options.values){const option=el("option","",t);option.value=v;input.append(option);}}
 else{input.type="number";input.min=String(options.min??0);input.step=String(options.step??1);if(options.max!==undefined)input.max=String(options.max);if(options.placeholder)input.placeholder=options.placeholder;}
 input.value=filters[key];input.addEventListener("input",()=>{filters[key]=input.value;page=1;paint();});
 wrap.append(input);return wrap;
}
function mount(parent){
 if(!allowed)return;
 panel=el("section","sd-panel");panel.id="riSmartDiscovery";
 const hero=el("div","sd-hero"), beam=el("div","sd-radar");beam.setAttribute("aria-hidden","true");beam.append(el("i","sd-radar-dot sd-dot1"),el("i","sd-radar-dot sd-dot2"),el("i","sd-radar-dot sd-dot3"));
 const copy=el("div","sd-hero-copy"), badge=el("span","sd-premium","♛ PREMIUM");copy.append(badge,el("h2","sd-title","Smart Discovery"),el("p","sd-description","Find Solana tokens that meet your market and risk criteria."));
 const live=el("div","sd-live");live.append(el("span","sd-live-dot"),el("span","","2-min refresh"));hero.append(copy,live,beam);panel.append(hero);
 const summary=el("div","sd-stats");for(const [k,l] of [["candidates","Candidates discovered"],["verified_ready","Verified candidates"],["matches","Matches your filters"]]){const card=el("div","sd-stat");card.append(el("span","",l));const v=el("strong","","—");v.dataset.sdStat=k;card.append(v);summary.append(card);}panel.append(summary);
 const form=el("div","sd-filters"), head=el("div","sd-filter-head"), heading=el("h3","","Your filters"),reset=el("button","sd-text-button","Reset filters");reset.type="button";reset.onclick=()=>{filters={...defaults};page=1;for(const f of panel.querySelectorAll("[data-sd-field]"))f.value=filters[f.dataset.sdField];paint();};head.append(heading,reset);form.append(head);
 const grid=el("div","sd-filter-grid");grid.append(field("minMC","Min MC ($)","number",{min:10000,step:1000}),field("maxMC","Max MC ($)","number",{min:10000,max:500000,step:1000,placeholder:"500,000"}),field("minAge","Min age (days)","number",{step:0.1,placeholder:"Any"}),field("maxAge","Max age (days)","number",{step:0.1,placeholder:"Any"}),field("minLiquidity","Min liquidity ($)","number",{min:1000,step:1000}),field("minVolume","Min volume 24h ($)","number",{min:1000,step:1000}),field("launch","Launch status","select",{values:[["all","All"],["bonding","Bonding"],["migrated","Migrated"],["migration_pending","Migration pending"]]}),field("maxDrop","Max ATH drop (%)","number",{min:30,max:50}));form.append(grid);
 const rules=el("div","sd-rules");for(const v of ["Score ≥ 80","MC $10K–$500K","Peak drop ≤ 60%","Bundle / insider / linked hard caps ≤ 6% each","Strict bundle ≤ 2%","Insiders ≤ 3%","Linked ≤ 3%","Top 10 ≤ 23%"])rules.append(el("span","sd-rule",v));form.append(rules);panel.append(form);
 const modes=el("div","sd-views");for(const [v,t] of [["strict","Filter matches"],["popular","Popular now"]]){const b=el("button","sd-text-button",t);b.type="button";b.dataset.sdView=v;b.onclick=()=>{view=v;queue=false;page=1;paint();};modes.append(b);}panel.append(modes);
 const toolbar=el("div","sd-toolbar");const status=el("p","sd-status","Loading cached results…");status.dataset.sdStatus="true";toolbar.append(status);
 if(admin){const btn=el("button","sd-text-button","Verified candidates");btn.type="button";btn.dataset.sdQueue="true";btn.onclick=()=>{queue=!queue;view=queue?"queue":"strict";page=1;paint();};toolbar.append(btn);}
 const refresh=el("button","sd-refresh","↻ Refresh list");refresh.type="button";refresh.onclick=()=>void load(true);toolbar.append(refresh);panel.append(toolbar);
 if(admin){const learn=el("p","sd-learning","Learning · collecting observations");learn.dataset.sdLearning="true";panel.append(learn);}
 const out=el("div","sd-results");out.dataset.sdResults="true";panel.append(out);
 const source=el("details","sd-sources");source.append(el("summary","","Data sources & coverage"));const sourceList=el("div","sd-source-list");sourceList.dataset.sdSources="true";source.append(sourceList,el("p","","Market data is refreshed every 2 minutes. Only complete, recent risk checks are displayed. Peak drawdown uses available historical market cap. Popular now does not waive or hide risk findings. 1h activity is for the main liquidity pair, not proof of organic interest."));panel.append(source);
 panel.append(el("p","sd-disclaimer","A match means the observed data meets your filters, not that the token is safe or a recommended investment. Verify before trading."));
 parent.append(panel);paint();void load(false);
}
function paint(){
 if(!panel?.isConnected||!allowed)return;
 const out=panel.querySelector("[data-sd-results]"),status=panel.querySelector("[data-sd-status]"),sources=panel.querySelector("[data-sd-sources]");
 if(!out||!status)return;
 const setStat=(k,v)=>{const e=panel.querySelector('[data-sd-stat="'+k+'"]');if(e)e.textContent=v===null||v===undefined?"—":Number(v).toLocaleString("en-US");};
 if(!snapshot){out.replaceChildren(el("div","sd-empty","Waiting for the first cached results."));return;}
 const l=limits(),items=Array.isArray(snapshot.items)?snapshot.items:[],filtered=items.filter(r=>fullyChecked(r)&&marketPass(r,l)),matches=filtered.filter(r=>riskState(r,l)==="Match");
 const queueRows=filtered;
 const popular=filtered.filter(r=>popularity(r)!==null).sort((a,b)=>Number(meme(b))-Number(meme(a))||popularity(b)-popularity(a));
 const popularView=view==="popular"||view==="auto"&&!matches.length&&popular.length>0;
 let rows=queue&&admin?queueRows:popularView?popular:matches;
 for(const b of panel.querySelectorAll("[data-sd-view]")){const isPopular=b.dataset.sdView==="popular";b.textContent=(isPopular?"Popular now":"Filter matches")+" ("+(isPopular?popular.length:matches.length)+")";b.setAttribute("aria-pressed",String(!queue&&(isPopular?popularView:!popularView)));}

 setStat("candidates",snapshot.candidates);setStat("verified_ready",items.filter(fullyChecked).length);setStat("matches",matches.length);
 const dt=timestamp(snapshot.updated_at);status.textContent=dt===null?"Awaiting update":(fresh(snapshot.updated_at,MARKET_MAX_AGE)?"Updated ":"Stale · last refresh ")+new Date(dt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})+" · "+filtered.length+" checked within your market filters"+(admin&&n(snapshot.pending_count)!==null?" · "+snapshot.pending_count+" incomplete / awaiting check":"");
 const q=panel.querySelector("[data-sd-queue]");if(q){q.textContent=queue?"Show filter matches":"Verified candidates";q.setAttribute("aria-pressed",String(queue));}
 const learn=panel.querySelector("[data-sd-learning]");if(learn){const x=snapshot.learning||{};learn.textContent="Learning · "+(x.status==="active"?"Validated ranking active":"Collecting / validating data")+" · "+(n(x.observed_today)??0)+" tokens tracked for next review · 23:00 Bratislava"+(x.last_review_day?" · Last review "+x.last_review_day:"");}
 if(sources){sources.replaceChildren();for(const s of snapshot.sources??[]){const e=el("span","sd-source");e.append(el("span",s.ok?"sd-source-ok":"sd-source-off",s.ok?"●":"○"),el("span","",s.name),el("b","",s.ok?s.count:"Unavailable"));sources.append(e);}}
 out.replaceChildren();
 if(l.maxMC<l.minMC||l.maxAge<l.minAge){out.append(el("div","sd-empty","Maximum must be greater than or equal to minimum."));return;}
 if(popularView){const note=el("div","sd-pop-note");note.append(el("strong","","Popular now · Activity watchlist"),el("span","",view==="auto"?"No strict matches yet. Showing active tokens instead.":"Ranked by recent swaps, volume and liquidity, with identified memecoins first."),el("small","","Peak drop is capped at 60% and bundlers at 6%. Stricter ATH and wallet limits may be exceeded; these are not filter matches. Trading activity can be artificial."));out.append(note);}
 if(!rows.length){out.append(el("div","sd-empty",fresh(snapshot.updated_at,MARKET_MAX_AGE)?popularView?"No fully checked tokens with enough recent activity yet.":"No fully verified matches yet. New candidates are being checked in the background.":"Market data is stale. Waiting for the next refresh."));return;}
 const pages=Math.max(1,Math.ceil(rows.length/PAGE));page=Math.min(page,pages);
 const tableWrap=el("div","sd-table-wrap"),table=el("table","sd-table"),thead=el("thead"),tr=el("tr");
 for(const h of ["Token","MC","Liquidity","24h volume",...(popularView?["1h swaps","1h volume","1h price Δ"]:[]),"Age","Launch","Score","Peak ↓","Bundle","Insider / linked","Top 10",""])tr.append(el("th","",h));thead.append(tr);table.append(thead);
 const body=el("tbody");
 for(const r of rows.slice((page-1)*PAGE,page*PAGE)){
 const row=el("tr"),token=el("td","sd-token"),identity=el("div","sd-identity"),img=el("div","sd-avatar",(r.symbol||r.name||"?").slice(0,2).toUpperCase());
 const uri=safeImg(r.image_url);if(uri){const i=el("img");i.alt="";i.loading="lazy";i.referrerPolicy="no-referrer";i.src=uri;i.addEventListener("error",()=>i.remove(),{once:true});img.append(i);}
 const name=el("div","sd-name");name.append(el("strong","",r.name||r.symbol),el("small","",r.symbol||r.contract.slice(0,6)+"…"));identity.append(img,name);token.append(identity);
 if(popularView){const kind=el("small","sd-category "+(meme(r)?"sd-meme":""),meme(r)?"Meme / Community":r.category||"Category unchecked");if(r.category_evidence)kind.title=r.category_evidence;token.append(kind);}
 if(popularView||queue&&admin){const reasons=riskReasons(r,l),flag=el("small","sd-queue-state "+(reasons.length?"sd-outside":""),reasons.length?"Outside limits · "+reasons.length:"Filter match");flag.title=reasons.join(" · ");token.append(flag);}row.append(token);
 for(const v of [money(r.market_cap_usd),money(r.liquidity_usd),money(r.volume_24h_usd),...(popularView?[String(r.activity.buys_1h+r.activity.sells_1h),money(r.activity.volume_1h_usd),(r.activity.price_change_1h>0?"+":"")+Number(r.activity.price_change_1h).toFixed(2)+"%"]:[]),ageText(age(r.created_at))]){const cell=el("td","",v);cell.title=(r.market_source||"Market")+" · "+new Date(r.market_at).toLocaleTimeString();row.append(cell);}
 const launch=el("td"),state=r.launch?.status,label=state==="migrated"?"Migrated":state==="bonding"?"Bonding "+percent(r.launch.progress):state==="migration_pending"?"Migration pending":"Unknown";launch.append(el("span","sd-launch "+(state==="migrated"?"sd-migrated":""),label));row.append(launch);
 const score=el("td");score.append(el("span","sd-score "+(n(r.score)!==null&&r.score>=80?"sd-score-good":""),n(r.score)===null?"—":r.score+"/100"));row.append(score);
 for(const [v,exceeds,tip] of [[percent(r.ath_drop),r.ath_drop>l.drop,"Recorded peak: "+money(r.observed_peak)+" · "+(r.ath_source||"Available history")],[percent(r.bundlers),r.bundlers>2,"Bundler limit 2%"],[percent(r.insiders)+" / "+percent(r.linked),r.insiders>3||r.linked>3,"Insider / linked limit 3% each"],[percent(r.top10),r.top10>23,"Top 10 limit 23%"]]){const cell=el("td",exceeds?"sd-outside":"",v);cell.title=tip+(timestamp(r.risk_at)!==null?" · Risk check "+new Date(r.risk_at).toLocaleTimeString():"");row.append(cell);}
 const action=el("td"),link=el("a","sd-analyze","Analyze ↗");link.href="/?ca="+encodeURIComponent(r.contract)+"#scanner";link.addEventListener("click",event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||typeof window.analyzeToken!=="function")return;event.preventDefault();const input=document.getElementById("contractInput");if(input)input.value=r.contract;location.hash="scanner";setTimeout(()=>window.analyzeToken(r.contract),0);});action.append(link);row.append(action);body.append(row);
 }
 table.append(body);tableWrap.append(table);out.append(tableWrap);
 const footer=el("div","sd-pagination"),label=el("span","",((page-1)*PAGE+1)+"–"+Math.min(page*PAGE,rows.length)+" of "+rows.length+" · 15 per page"),buttons=el("div","sd-page-buttons");
 for(const [text,delta] of [["Previous",-1],["Next",1]]){const b=el("button","sd-page-button",text);b.type="button";b.disabled=delta<0?page===1:page===pages;b.onclick=()=>{page+=delta;paint();};buttons.append(b);}footer.append(label,buttons);out.append(footer);
}
async function load(force=false,prefetch=false){
 if((!active()&&!(prefetch&&allowed&&location.hash==="#trending"&&!document.hidden))||request||!force&&Date.now()-loadedAt<15000)return;
 const version=accessVersion,client=window.RI_ACCOUNT_CLIENT;if(!client)return;
 const local={};request=local;
 try{
 const {data,error}=await client.from("ri_smart_discovery_cache").select("snapshot,updated_at").eq("id",true).maybeSingle();
 if(version!==accessVersion||!allowed)return;
 if(error||!data){snapshot=null;await checkAccess(true);if(panel?.isConnected){panel.querySelector("[data-sd-status]").textContent="Discovery results unavailable.";paint();}return;}
 snapshot=data.snapshot||{items:[]};if(!snapshot.updated_at)snapshot.updated_at=data.updated_at;
 loadedAt=Date.now();paint();
 }catch{if(panel?.isConnected&&version===accessVersion){panel.querySelector("[data-sd-status]").textContent="Refresh failed; waiting to retry.";}}
 finally{if(request===local)request=null;}
}
window.RI_DISCOVERY={allowed:()=>allowed,mount};
function invalidate(){accessVersion++;accessAt=0;snapshot=null;userId=null;loadedAt=0;queue=false;accessChanged(false,false);void checkAccess(true);}
document.addEventListener("ri:account-change",invalidate);
document.addEventListener("ri:premium-change",()=>void checkAccess(true));
window.addEventListener("hashchange",()=>{if(location.hash==="#trending"){void checkAccess(true);void load(false,true);}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){void checkAccess(true);void load(false);}});
setInterval(()=>{if(location.hash==="#trending"&&!document.hidden){void checkAccess();void load(false);}},15000);
void checkAccess(true);
})();
