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
  const buttons = Array.from(form.querySelectorAll("button"));
  let generation = 0, owner = null, controller = null, busy = false, bound = false;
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
  function renderScan(data) {
    scan.hidden=false;scan.replaceChildren(el("h3","Deep scan progress"));
    if (!data.found) {scan.append(el("p","No deep scan request recorded for this wallet."));return;}
    const req=data.request||{}, job=data.job||{};
    const state=req.status==="complete"?"Scan request complete":req.status==="active"?"In progress":req.status==="failed"?"Scan failed":"Status unavailable";
    scan.append(el("p",state+" · Wallet job: "+(job.status||"unknown")));
    if(req.label) scan.append(el("p","Admin label (unverified): "+req.label,"muted"));
    scan.append(el("p","Requested "+(req.requested_rows_per_provider??"—")+" additional rows per provider · Started "+date(req.created_at)+" · Finished "+date(req.finished_at),"muted"));
    const providers=Array.isArray(data.providers)?data.providers:[];
    scan.append(table(["Provider","Rows tracked","Target","Coverage"],providers.map(p=>[p.provider,p.rows_scanned,p.target_rows,p.exhausted?"Available history scanned":p.capped?"Budget reached":"In progress"])));
    if(req.last_error||job.last_error)scan.append(el("p","Last error: "+(req.last_error||job.last_error),"muted"));
    scan.append(el("p","Rows are provider observations and can overlap. Completion does not prove complete lifetime coverage or a confirmed bundle.","muted"));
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
  async function run(action) {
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
        notice.textContent=payload.already_active?"A deep scan is already active. Use Check progress.":payload.already_exhausted?"Both providers have exhausted their available historical records. Review the funding report.":"Priority scan queued. Use Check progress to monitor it.";
        scan.replaceChildren();scan.hidden=true;
      }else if(action==="status"){renderScan(payload);notice.textContent="Progress loaded.";}
      else {renderReport(payload);notice.textContent="Funding evidence loaded.";}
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
  document.addEventListener("bagvyr:admin-section",event=>{if(event.detail?.section!=="rug-memory")reset();});
  function bindAuth(){
    const client=window.BAGVYR_ADMIN_CLIENT;
    if(!client||bound)return;bound=true;
    client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||(owner&&session?.user?.id!==owner))reset();});
  }
  window.addEventListener("bagvyr-admin-ready",bindAuth);bindAuth();
})();
