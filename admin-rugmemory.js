(() => {
  "use strict";
  const panel = document.getElementById("rugMemoryAdminSection");
  if (!panel) return;
  const $ = id => document.getElementById(id);
  const wallet = $("rmAdminWallet");
  const form = $("rmAdminForm");
  const notice = $("rmAdminNotice");
  const scan = $("rmAdminScan");
  const report = $("rmAdminReport");
  const historyList = $("rmAdminHistoryList");
  const historyNotice = $("rmAdminHistoryNotice");
  const historyPageLabel = $("rmAdminHistoryPage");
  const historyPrev = $("rmAdminHistoryPrev");
  const historyNext = $("rmAdminHistoryNext");
  const historyRefresh = $("rmAdminHistoryRefresh");
  const controlToggle = $("rmAdminBackgroundToggle");
  const controlRefresh = $("rmAdminBackgroundRefresh");
  const controlState = $("rmAdminBackgroundState");
  const controlMetrics = $("rmAdminBackgroundMetrics");
  const controlNotice = $("rmAdminBackgroundNotice");
  let controlGeneration=0, controlOwner=null, controlController=null, controlBusy=false, controlEnabled=null;
  const buttons = Array.from(form.querySelectorAll("button"));
  let generation = 0, owner = null, controller = null, busy = false, bound = false;
  let historyGeneration=0, historyOwner=null, historyController=null, historyBusy=false, historyPage=1, historyTotal=0;
  const b58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const signature = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
  const messages = {
    AUTH_REQUIRED: "Sign in again.",
    ADMIN_REQUIRED: "Administrator access is required.",
    DEEP_SCAN_CAPACITY: "Two deep scans are active. Try again after one finishes.",
    WALLET_BUSY_OR_RETRY_REQUIRED: "This wallet is being processed or requires a retry. Check again later.",
    INVALID_REQUEST: "Check the wallet address and scan limit.",
    RATE_LIMITED: "The service is temporarily rate-limited. Try later.",
    SERVICE_UNAVAILABLE: "The service is temporarily unavailable.",
    DATABASE_REQUEST_FAILED: "The database request did not complete. Try later.",
  };
  function reset() {
    generation++;
    controller?.abort();
    controller = null;
    busy = false;
    owner = null;
    buttons.forEach(b => b.disabled = false);
    notice.textContent = "";
    scan.replaceChildren(); scan.hidden = true;
    report.replaceChildren(); report.hidden = true;
  }
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = String(text);
    if (cls) node.className = cls;
    return node;
  }
  function date(value) {
    if (!value) return "—";
    const d = new Date(value); return Number.isFinite(d.getTime()) ? d.toLocaleString() : "—";
  }
  const exact = v => typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v) ? v+" SOL" : "—";
  function addressLink(a, isTx=false) {
    const value = typeof a === "string" ? a : "";
    if (!(isTx ? signature : b58).test(value)) return el("span","Unavailable");
    const link=el("a",isTx ? value.slice(0,8)+"…"+value.slice(-5) : value);
    link.href="https://solscan.io/"+(isTx?"tx/":"account/")+value;
    link.target="_blank";link.rel="noopener noreferrer";return link;
  }
  function summaryCard(label,value) {
    const card=el("div",undefined,"rm-admin-metric");
    card.append(el("span",label),el("strong",value??"—"));
    return card;
  }
  function table(headers, rows) {
    const wrap=el("div",undefined,"rm-admin-scroll"),t=el("table"),h=el("thead"),tr=el("tr");
    for (const header of headers) {const th=el("th",header);th.scope="col";tr.append(th);}
    h.append(tr);t.append(h);const body=el("tbody");
    for(const row of rows){const r=el("tr");for(const v of row){const cell=el("td");if(v instanceof Node)cell.append(v);else cell.textContent=String(v??"—");r.append(cell);}body.append(r);}
    t.append(body);wrap.append(t);return wrap;
  }
  function updateHistoryControls(){
    const pages=Math.max(1,Math.ceil(historyTotal/10));
    historyPrev.disabled=historyBusy||historyPage<=1;
    historyNext.disabled=historyBusy||historyPage>=pages;
    historyRefresh.disabled=historyBusy;
    historyPageLabel.textContent="Page "+historyPage+" of "+pages+" · "+historyTotal+" scan"+(historyTotal===1?"":"s");
  }
  function clearHistory(){
    historyGeneration++;historyController?.abort();historyController=null;
    historyOwner=null;historyBusy=false;historyPage=1;historyTotal=0;
    historyNotice.textContent="";historyList.replaceChildren();updateHistoryControls();
  }
  function storedProfile(value){
    if(typeof value!=="string"||!value)return null;
    try {
      const u=new URL(value);
      if(u.protocol!=="https:"||!u.hostname||u.username||u.password)return null;
      const link=el("a","Profile (unverified)","rm-admin-history-sub");
      link.href=u.href;link.target="_blank";link.rel="noopener noreferrer";return link;
    }catch{return null;}
  }
  function openStoredWallet(req,action){
    if(busy||!b58.test(req.wallet||""))return;
    reset();
    wallet.value=req.wallet;
    $("rmAdminLabel").value=req.label||"";
    $("rmAdminProfile").value=req.profile_url||"";
    const saved=String(req.requested_rows_per_provider);
    if(["10","100","250","500"].includes(saved))$("rmAdminRows").value=saved;
    void run(action,true);
  }
  function renderHistory(requests){
    historyList.replaceChildren();
    if(!requests.length){historyList.append(el("p","No saved deep scans on this page.","muted"));return;}
    const rows=requests.map(req=>{
      const w=el("div",undefined,"rm-admin-history-wallet");
      w.append(addressLink(req.wallet));
      if(req.label)w.append(el("span","Label: "+req.label,"rm-admin-history-sub"));
      const profile=storedProfile(req.profile_url);if(profile)w.append(profile);
      const state=req.status==="complete"?"Completed":req.status==="active"?"In progress":req.status==="failed"?"Failed":"Unknown";
      const status=el("div",undefined,"rm-admin-history-wallet");
      status.append(el("span",state,"rm-admin-history-state rm-admin-history-"+(["active","complete","failed"].includes(req.status)?req.status:"unknown")));
      if(req.last_error)status.append(el("span",String(req.last_error),"rm-admin-history-sub"));
      const dates=el("div",undefined,"rm-admin-history-wallet");
      dates.append(el("span",date(req.created_at)),el("span","Finished: "+date(req.finished_at),"rm-admin-history-sub"));
      const actions=el("div",undefined,"rm-admin-history-row-actions");
      for(const [action,label] of [["status","Progress"],["report","Funding"]]){
        const button=el("button",label);button.type="button";
        button.setAttribute("aria-label",label+" for "+req.wallet);
        button.addEventListener("click",()=>openStoredWallet(req,action));actions.append(button);
      }
      const size=el("div",undefined,"rm-admin-history-wallet");
      size.append(el("strong",req.requested_rows_per_provider??"—"));
      size.append(el("span",req.collection_policy==="primary_fallback"?(req.collection_provider==="helius"?"Backup used":"Primary-first"):"Legacy · per source","rm-admin-history-sub"));
      return [w,status,size,dates,actions];
    });
    historyList.append(table(["Wallet","Status","Scan size","Started / finished","View wallet"],rows));
  }
  function updateControlButtons() {
    controlToggle.disabled=controlBusy||controlEnabled===null;
    controlRefresh.disabled=controlBusy;
    controlToggle.textContent=controlEnabled===true?"Pause automatic scans":controlEnabled===false?"Enable automatic scans":"Automatic scans";
    controlToggle.className=controlEnabled===true?"rm-admin-control-pause":"primary";
  }
  function clearControl() {
    controlGeneration++;controlController?.abort();controlController=null;controlOwner=null;
    controlBusy=false;controlEnabled=null;
    controlState.textContent="Status unavailable";
    controlState.className="rm-admin-history-state rm-admin-history-unknown";
    controlMetrics.replaceChildren();
    controlNotice.textContent="";
    updateControlButtons();
  }
  const wholeNumber=v=>Number.isSafeInteger(v)&&v>=0;
  function showControl(data) {
    const counts=data.counts||{};
    const names=["stored_wallets","processed_wallets","queued_jobs","running_jobs","active_deep_scans","running_automatic_wallet_jobs","running_market_jobs"];
    if(typeof data.background_enabled!=="boolean"||!names.every(k=>wholeNumber(counts[k])))throw new Error("DATABASE_REQUEST_FAILED");
    controlEnabled=data.background_enabled;
    controlState.textContent=controlEnabled?"Running":"Paused";
    controlState.className="rm-admin-history-state rm-admin-history-"+(controlEnabled?"complete":"active");
    const fmt=v=>v.toLocaleString("en-US");
    controlMetrics.replaceChildren(summaryCard("Wallets stored",fmt(counts.stored_wallets)),
      summaryCard("Wallets processed",fmt(counts.processed_wallets)),summaryCard("Queued wallet jobs",fmt(counts.queued_jobs)),
      summaryCard("Manual deep scans active",fmt(counts.active_deep_scans)));
    const inflight=counts.running_automatic_wallet_jobs+counts.running_market_jobs;
    controlNotice.textContent=(controlEnabled?"Automatic wallet and market collection enabled.":inflight?"Paused · "+inflight+" automatic job(s) finishing.":"Paused · no automatic wallet or market jobs running.")+" Updated "+date(data.checked_at)+".";
  }
  async function loadControl(enabled) {
    if(controlBusy||panel.hidden||$("dashboard")?.hidden)return;
    const setting=typeof enabled==="boolean";
    const config=window.BAGVYR_SUPABASE,client=window.BAGVYR_ADMIN_CLIENT;
    if(!config?.url||!config?.publishableKey||!client){clearControl();controlNotice.textContent="Admin session unavailable.";return;}
    const gen=++controlGeneration;
    controlController?.abort();
    const local=new AbortController();controlController=local;controlBusy=true;updateControlButtons();
    const timeout=setTimeout(()=>local.abort(),20000);
    controlNotice.textContent=setting?"Saving background scan setting…":"Loading scan status…";
    try{
      const {data,error}=await client.auth.getSession();
      if(gen!==controlGeneration)return;
      if(error||!data?.session?.access_token)throw new Error("AUTH_REQUIRED");
      controlOwner=data.session.user.id;
      const body=setting?{action:"background_set",enabled}:{action:"background_status"};
      const result=await fetch(config.url.replace(/\/$/,"")+"/functions/v1/ri-rugmemory-deep-scan",{
        method:"POST",headers:{apikey:config.publishableKey,Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},
        body:JSON.stringify(body),cache:"no-store",signal:local.signal
      });
      const payload=await result.json().catch(()=>null);
      if(gen!==controlGeneration)return;
      if(!result.ok||payload?.success!==true)throw new Error(payload?.error||(result.status===401?"AUTH_REQUIRED":result.status===403?"ADMIN_REQUIRED":result.status===429?"RATE_LIMITED":"SERVICE_UNAVAILABLE"));
      showControl(payload);
    }catch(error){
      if(gen!==controlGeneration)return;
      controlEnabled=null;controlState.textContent="Status unavailable";controlState.className="rm-admin-history-state rm-admin-history-unknown";
      controlMetrics.replaceChildren();
      controlNotice.textContent=(messages[error.message]||"Could not verify the background scan setting.")+" Refresh status before trying again.";
    }finally{
      clearTimeout(timeout);
      if(gen===controlGeneration){controlBusy=false;controlController=null;updateControlButtons();}
    }
  }
  async function loadHistory(page=historyPage){
    if(panel.hidden||$("dashboard")?.hidden)return;
    const config=window.BAGVYR_SUPABASE,client=window.BAGVYR_ADMIN_CLIENT;
    if(!config?.url||!config?.publishableKey||!client){historyNotice.textContent="Admin session unavailable.";return;}
    const gen=++historyGeneration;
    historyController?.abort();
    const local=new AbortController();historyController=local;historyBusy=true;updateHistoryControls();
    const timeout=setTimeout(()=>local.abort(),20000);
    historyNotice.textContent="Loading scan history…";
    try{
      const {data,error}=await client.auth.getSession();
      if(gen!==historyGeneration)return;
      if(error||!data?.session?.access_token)throw new Error("AUTH_REQUIRED");
      historyOwner=data.session.user.id;
      const result=await fetch(config.url.replace(/\/$/,"")+"/functions/v1/ri-rugmemory-deep-scan",{
        method:"POST",headers:{apikey:config.publishableKey,Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({action:"history",page}),cache:"no-store",signal:local.signal
      });
      const payload=await result.json().catch(()=>null);
      if(gen!==historyGeneration)return;
      if(!result.ok||payload?.success!==true)throw new Error(payload?.error||(result.status===401?"AUTH_REQUIRED":result.status===403?"ADMIN_REQUIRED":result.status===429?"RATE_LIMITED":"SERVICE_UNAVAILABLE"));
      if(payload.page!==page||payload.page_size!==10||!Number.isSafeInteger(payload.total)||payload.total<0||!Array.isArray(payload.requests)||payload.requests.length>10)
        throw new Error("DATABASE_REQUEST_FAILED");
      const last=Math.max(1,Math.ceil(payload.total/10));
      if(page>last){historyTotal=payload.total;return await loadHistory(last);}
      historyPage=page;historyTotal=payload.total;
      renderHistory(payload.requests);
      historyNotice.textContent=historyTotal?"":"No deep scan requests saved yet.";
    }catch(error){
      if(gen!==historyGeneration)return;
      if(["AUTH_REQUIRED","ADMIN_REQUIRED"].includes(error.message)){
        historyList.replaceChildren();historyTotal=0;historyPage=1;historyOwner=null;
      }
      historyNotice.textContent=error.name==="AbortError"?"History request timed out. Use Refresh history.":messages[error.message]||"Could not load history. Try Refresh history.";
    }finally{
      clearTimeout(timeout);
      if(gen===historyGeneration){historyBusy=false;historyController=null;updateHistoryControls();}
    }
  }
  function renderScan(data) {
    scan.hidden=false;scan.replaceChildren();
    const head=el("div",undefined,"rm-admin-history-head");
    head.append(el("h3","Deep scan progress"));
    scan.append(head);
    if (!data.found) {scan.append(el("p","No deep scan request recorded for this wallet."));return;}
    const req=data.request||{}, job=data.job||{};
    const state=req.status==="complete"?"Completed":req.status==="active"?"In progress":req.status==="failed"?"Failed":"Status unavailable";
    head.append(el("span",state,"rm-admin-history-state rm-admin-history-"+(["active","complete","failed"].includes(req.status)?req.status:"unknown")));
    const providers=Array.isArray(data.providers)?data.providers:[];
    const legacy=req.collection_policy!=="primary_fallback";
    const source=req.collection_provider==="helius"?"helius":"alchemy";
    const requested=Number.isSafeInteger(req.requested_rows_per_provider)&&req.requested_rows_per_provider>0?req.requested_rows_per_provider:null;
    const relevant=legacy?["alchemy","helius"].map(name=>providers.find(p=>p.provider===name)):[providers.find(p=>p.provider===source)];
    const rowsFor=p=>p&&requested!==null&&Number.isSafeInteger(p.rows_scanned)&&Number.isSafeInteger(p.target_rows)
      ?Math.min(requested,Math.max(0,p.rows_scanned-Math.max(0,p.target_rows-requested))):null;
    const fractions=relevant.map(p=>p?.exhausted||p?.capped?1:rowsFor(p)===null?null:rowsFor(p)/requested);
    const known=fractions.every(v=>v!==null);
    const percent=req.status==="complete"?100:known?Math.min(100,Math.floor(Math.min(...fractions)*100)):null;
    const finished=relevant.every(p=>p?.exhausted||p?.capped);
    const coverage=req.status==="complete"&&relevant.every(p=>p?.exhausted)?"Available history scanned"
      :req.status==="complete"||finished?"Scan budget / coverage reached":req.status==="failed"?"Incomplete":"Collecting / verifying";
    const metrics=el("div",undefined,"rm-admin-metrics");
    metrics.append(summaryCard("Requested rows",requested===null?"—":requested+(legacy?" / source":"")),
      summaryCard(legacy?"Processing mode":"History source",legacy?"Legacy":source==="helius"?"Helius · backup":"Alchemy · primary"),
      summaryCard("Scan progress",percent===null?"—":percent+"%"));
    scan.append(metrics);
    const bar=el("progress",undefined,"rm-admin-progress");
    bar.setAttribute("max","100");bar.setAttribute("aria-label","History collection progress");
    if(percent!==null)bar.setAttribute("value",String(percent));
    scan.append(bar);
    const line=el("div",undefined,"rm-admin-progress-detail");
    line.append(el("strong",coverage),el("span",req.status==="active"?"Wallet job: "+(job.status||"unknown"):"", "muted"));
    scan.append(line);
    if(!legacy&&rowsFor(relevant[0])!==null)scan.append(el("p",rowsFor(relevant[0])+" / "+requested+" additional rows tracked by the selected source. Not a unique transaction count.","muted"));
    if(req.label) scan.append(el("p","Admin label (unverified): "+req.label,"muted"));
    scan.append(el("p","Started "+date(req.created_at)+" · Finished "+date(req.finished_at),"muted"));
    if(req.last_error||(req.status==="active"&&job.last_error))scan.append(el("p","Last error: "+(req.last_error||job.last_error),"muted"));
    scan.append(el("p",legacy?"Legacy request retained its original two-source limits; progress reflects the slower source, not a sum.":"Alchemy is preferred; Helius is used only when backup history is needed. A source change may lower the displayed progress while coverage is recovered.","muted"));
    scan.append(el("p","Historical coverage is limited. Completion does not prove complete lifetime coverage or a confirmed bundle.","muted"));
  }
  function renderReport(data) {
    report.hidden=false;report.replaceChildren(el("h3","Verified funding evidence"));
    if(!data.wallet_known){report.append(el("p","This address is not indexed yet."));return;}
    const s=data.summary||{}, cards=el("div",undefined,"rm-admin-metrics");
    cards.append(summaryCard("Funded wallets observed",s.funded_wallets_observed),summaryCard("Funding sources observed",s.funding_sources_observed),summaryCard("Sent SOL observed",exact(s.outgoing_sol_observed)),summaryCard("Received SOL observed",exact(s.incoming_sol_observed)));
    report.append(cards,el("p","Outgoing transfers: "+(s.outgoing_transfers??"—")+" · Incoming transfers: "+(s.incoming_transfers??"—")+" · Other recorded links: "+(s.other_link_count??"—"),"muted"));
    report.append(el("p","Observed range: "+date(s.first_observed_at)+" – "+date(s.last_observed_at)+" · Report: "+date(data.generated_at),"muted"));
    const rows=(Array.isArray(data.counterparties)?data.counterparties:[]).map(c=>{
      const proof=el("div",undefined,"rm-admin-proofs");
      for(const p of (Array.isArray(c.evidence_samples)?c.evidence_samples:[])){
        const line=el("div");line.append(el("span",(p.direction==="out"?"Sent ":"Received ")+exact(p.amount_sol)+" · "+date(p.observed_at)+" · "),addressLink(p.signature,true));proof.append(line);
      }
      return [addressLink(c.wallet),exact(c.outgoing_sol_observed),exact(c.incoming_sol_observed),proof];
    });
    if(rows.length)report.append(table(["Counterparty","Sent","Received","Transaction evidence"],rows));
    else report.append(el("p","No verified direct SOL transfer evidence recorded within available coverage."));
    if(s.has_more_counterparties)report.append(el("p","Showing the first "+s.listed_counterparties+" counterparties; summary includes all stored verified evidence.","muted"));
    report.append(el("p","Only stored, verified direct SOL transfers of at least 0.01 SOL. This is not a complete wallet balance or transaction history. Confirmed bundle count: unknown. A connection is not proof of common ownership or wrongdoing.","muted"));
  }
  function renderTwoHop(data) {
    report.hidden=false;report.replaceChildren(el("h3","Two-hop funding paths"));
    report.append(el("p","Uses only stored, verified SOL transfers. No new scan or provider request is started.","muted"));
    if(data.status==="root_budget_exceeded") {
      report.append(el("p","This address exceeds the safe report budget (200 links or 5,000 evidence rows). No two-hop paths were evaluated. Use the direct funding report for available evidence."));return;
    }
    if(data.status!=="sampled"||!Array.isArray(data.paths)||!Array.isArray(data.intermediates))throw new Error("INVALID_DATABASE_RESPONSE");
    const cards=el("div",undefined,"rm-admin-metrics");
    cards.append(summaryCard("Direct recipients observed",data.first_hop_wallets),summaryCard("Intermediates reviewed",data.expanded_intermediates+" / "+data.sampled_first_hop),summaryCard("Two-hop paths found",data.listed_paths),summaryCard("Unique destinations",data.unique_destinations));
    report.append(cards);
    if(data.skipped_intermediates>0)report.append(el("p",data.skipped_intermediates+" intermediary address(es) skipped due to coverage or report budget.","muted"));
    if(data.paths.length) {
      const rows=data.paths.slice(0,30).map((p,i)=>{
        const route=el("div",undefined,"rm-admin-proofs"); route.append(el("strong","Path "+(i+1)),addressLink(data.wallet),el("span","↓"),addressLink(p.intermediate),el("span","↓"),addressLink(p.destination));
        const proof=(t)=>{const box=el("div",undefined,"rm-admin-proofs"); box.append(el("strong",exact(t?.amount_sol)),el("span",date(t?.observed_at)),addressLink(t?.signature,true));return box;};
        const gap=typeof p.gap_seconds==="number"&&Number.isFinite(p.gap_seconds)&&p.gap_seconds>0?Math.round(p.gap_seconds).toLocaleString("en-US")+" s":"—";
        return [route,proof(p.first_transfer),proof(p.second_transfer),gap];
      });
      report.append(table(["Observed address path","First transfer","Later transfer","Time gap"],rows));
    } else report.append(el("p","No chronological two-hop paths found in the reviewed sample."));
    report.append(el("p","Coverage: up to 3 direct recipients by recorded outgoing SOL, 10 counterparties per eligible intermediary, and 3 saved transaction samples per pair. This is not exhaustive. Chronological transfers do not establish that the same funds moved, common ownership, wrongdoing, or a confirmed bundle.","muted"));
  }
  async function run(action,reveal=false) {
    if (busy || panel.hidden || $("dashboard")?.hidden) return;
    const value=wallet.value.trim();
    if(!b58.test(value)){notice.textContent="Enter a valid Solana address.";return;}
    const config=window.BAGVYR_SUPABASE,client=window.BAGVYR_ADMIN_CLIENT;
    if(!config?.url||!config?.publishableKey||!client){notice.textContent="Admin session unavailable.";return;}
    const myGen=++generation;
    busy=true;buttons.forEach(b=>b.disabled=true);
    controller=new AbortController();
    const local=controller;
    const timeout=setTimeout(()=>local.abort(),20000);
    notice.textContent=action==="request"?"Submitting priority scan…":"Loading stored evidence…";
    try{
      const {data,error}=await client.auth.getSession();
      if(error||!data?.session?.access_token)throw new Error("AUTH_REQUIRED");
      owner=data.session.user.id;
      if(generation!==myGen)return;
      const body={action,wallet:value};
      if(action==="request"){
        body.rows_per_provider=Number($("rmAdminRows").value);
        body.label=$("rmAdminLabel").value.trim()||null;
        body.profile_url=$("rmAdminProfile").value.trim()||null;
      }
      const result=await fetch(config.url.replace(/\/$/,"")+"/functions/v1/ri-rugmemory-deep-scan",{
        method:"POST",headers:{apikey:config.publishableKey,Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:local.signal
      });
      const payload=await result.json().catch(()=>null);
      if(generation!==myGen||wallet.value.trim()!==value)return;
      if(!result.ok||payload?.success!==true){
        throw new Error(payload?.error||(result.status===401?"AUTH_REQUIRED":result.status===403?"ADMIN_REQUIRED":result.status===429?"RATE_LIMITED":"SERVICE_UNAVAILABLE"));
      }
      if(action==="request"){
        notice.textContent=payload.already_active?"A deep scan is already active. Use Check progress.":payload.already_exhausted?"No additional available historical records. Review the funding report.":"Priority scan queued. Use Check progress to monitor it.";
        scan.replaceChildren();scan.hidden=true;
        void loadHistory(1);
      }else if(action==="status"){
        renderScan(payload);notice.textContent="Progress loaded.";
        if(reveal)scan.scrollIntoView({block:"start"});
        void loadHistory(historyPage);
      }
      else if(action==="two_hop"){renderTwoHop(payload);notice.textContent="Two-hop report loaded.";report.scrollIntoView({block:"start"});}
      else {renderReport(payload);notice.textContent="Funding evidence loaded.";if(reveal)report.scrollIntoView({block:"start"});}
    }catch(error){
      if(generation===myGen)notice.textContent=error.name==="AbortError"?"Request timed out. Check progress before trying again.":messages[error.message]||"Request failed. Please try again.";
    }finally{
      clearTimeout(timeout);
      if(generation===myGen){busy=false;controller=null;buttons.forEach(b=>b.disabled=false);}
    }
  }
  wallet.addEventListener("input",reset);
  form.addEventListener("submit",event=>{event.preventDefault();if(form.reportValidity())void run("request");});
  $("rmAdminStatus").addEventListener("click",()=>void run("status"));
  $("rmAdminFunding").addEventListener("click",()=>void run("report"));
  $("rmAdminTwoHop")?.addEventListener("click",()=>void run("two_hop"));
  controlToggle.addEventListener("click",()=>{if(controlEnabled!==null)void loadControl(!controlEnabled);});
  controlRefresh.addEventListener("click",()=>void loadControl());
  historyPrev.addEventListener("click",()=>void loadHistory(historyPage-1));
  historyNext.addEventListener("click",()=>void loadHistory(historyPage+1));
  historyRefresh.addEventListener("click",()=>void loadHistory(1));
  document.addEventListener("bagvyr:admin-section",event=>{
    if(event.detail?.section==="rug-memory"){void loadHistory(1);void loadControl();}
    else {reset();clearHistory();clearControl();}
  });
  function bindAuth(){
    const client=window.BAGVYR_ADMIN_CLIENT;
    if(!client||bound)return;bound=true;
    client.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT"||(owner&&session?.user?.id!==owner)||(historyOwner&&session?.user?.id!==historyOwner)||(controlOwner&&session?.user?.id!==controlOwner)){reset();clearHistory();clearControl();}
    });
  }
  window.addEventListener("bagvyr-admin-ready",bindAuth);bindAuth();updateHistoryControls();updateControlButtons();
})();

