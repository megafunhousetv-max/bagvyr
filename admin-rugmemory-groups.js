(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const root=$("rmGroupHoldings"),panel=$("rugMemoryAdminSection");
  if(!root||!panel)return;
  const mint=$("rmGroupMint"),notice=$("rmGroupNotice"),output=$("rmGroupResult");
  const read=$("rmGroupRead"),refresh=$("rmGroupRefresh");
  let generation=0,controller=null,busy=false,bound=false,owner=null;
  const valid=s=>typeof s==="string"&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
  function node(tag,text,cls){
    const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e;
  }
  function count(v){return Number.isSafeInteger(v)&&v>=0?String(v):"—";}
  function pct(v){return typeof v==="string"&&/^\d{1,3}(?:\.\d{1,8})?$/.test(v)&&Number(v)<=100?"≥ "+v+"%":"Unavailable";}
  function date(v){const d=new Date(v);return v&&Number.isFinite(d.getTime())?d.toLocaleString():"—";}
  function control(v){busy=v;read.disabled=v;refresh.disabled=v;}
  function reset(clear=false){
    generation++;controller?.abort();controller=null;owner=null;control(false);
    notice.textContent="";output.replaceChildren();output.hidden=true;if(clear)mint.value="";
  }
  function metric(label,val){const e=node("div",undefined,"rm-admin-metric");e.append(node("span",label),node("strong",val));return e;}
  function walletLink(w){
    if(!valid(w))return node("span","Unavailable");
    const a=node("a",w);a.href="https://solscan.io/account/"+w;a.target="_blank";a.rel="noopener noreferrer";return a;
  }
  function render(r){
    if(r?.success!==true||!Array.isArray(r.groups))throw Error("INVALID_REPORT");
    output.replaceChildren();output.hidden=false;
    const h=r.unique_group_holding||{};
    const cards=node("div",undefined,"rm-admin-metrics");
    cards.append(metric("Observed wallets",count(r.observed_wallets)),metric("Funding groups",count(r.funding_group_count)),metric("Same-slot groups",count(r.same_slot_group_count)),metric("Confirmed bundles",r.confirmed_bundle_count===null?"Unknown":count(r.confirmed_bundle_count)),
      metric("Unique group wallets",count(r.unique_group_wallets)),metric("Verified minimum supply",pct(h.minimum_supply_pct)));
    output.append(cards,node("p",count(h.covered_wallets)+" / "+count(h.wallet_count)+" unique group wallets covered at one saved slot. Snapshot: "+date(h.checked_at)+".", "muted"));
    if(!r.groups.length)output.append(node("p","No groups found in the reviewed sample."));
    for(const g of r.groups.slice(0,24)){
      const hold=g.holding||{},card=node("div",undefined,"rm-admin-output");
      const title=g.group_type==="shared_funder"?"Shared funding":g.group_type==="same_slot_buy"?"Same-slot purchases":"Observed group";
      card.append(node("h4","Group "+count(g.group_number)+" · "+title),
        node("p",count(g.wallet_count)+" wallets · "+pct(hold.minimum_supply_pct)+" supply"),
        node("p",count(hold.covered_wallets)+" / "+count(hold.wallet_count)+" covered in the same snapshot · "+date(hold.checked_at),"muted"));
      const details=node("details"),sum=node("summary","Wallet holdings");details.append(sum);
      const wrap=node("div",undefined,"rm-admin-scroll"),t=node("table"),head=node("thead"),tr=node("tr");
      for(const lab of ["Wallet","Verified minimum","Included in group total"])tr.append(node("th",lab));head.append(tr);t.append(head);
      const body=node("tbody");
      for(const m of (Array.isArray(hold.members)?hold.members:[]).slice(0,50)){
        const row=node("tr"),cell=node("td");cell.append(walletLink(m.wallet));
        row.append(cell,node("td",pct(m.minimum_supply_pct)),node("td",m.included_in_total===true?"Yes":"No"));body.append(row);
      }
      t.append(body);wrap.append(t);details.append(wrap);card.append(details);output.append(card);
    }
    output.append(node("p","Sampled data. Percentages are lower bounds from verified token accounts at the saved slot, not necessarily full balances. Shared funding and same-slot buying do not prove bundling or common ownership.","muted"));
  }
  function renderCollection(p){
    const c=p.collection;
    if(!c||typeof c!=="object"||Array.isArray(c))return;
    const source=v=>v==="alchemy"?"Alchemy":v==="helius"?"Helius":"Unavailable";
    const diagnostic=node("div",undefined,"rm-admin-output");
    diagnostic.id="rmGroupCollectionDiagnostics";
    diagnostic.append(node("h4","Latest manual refresh · diagnostics"));
    const summary=node("div",undefined,"rm-admin-metrics");
    summary.append(metric("Wallets selected",count(c.requested_wallets)+" / "+count(p.observed_group_wallets)),
      metric("Discovery failed",count(c.discovery_failed)),
      metric("No positive candidates",count(c.discovery_empty)),
      metric("Wallets capped at 2 accounts",count(c.discovery_limited)),
      metric("Accounts selected",count(c.requested_accounts)),
      metric("Accounts omitted at final read",count(c.omitted_accounts)),
      metric("Wallets verified this refresh",count(c.covered_wallets)),
      metric("Final snapshot source",source(c.source)));
    diagnostic.append(summary);
    const rateLimited=Array.isArray(c.rate_limited_providers)
      ? ["alchemy","helius"].filter(v=>c.rate_limited_providers.includes(v)).map(source).join(", ")||"None reported"
      : "Unavailable";
    diagnostic.append(node("p","Provider calls: Alchemy "+count(c.calls?.alchemy)+" · Helius "+count(c.calls?.helius)+". Rate-limited: "+rateLimited+".","muted"),
      node("p",p.fallback_configured===true?"Alchemy primary; Helius fallback configured.":p.fallback_configured===false?"Alchemy primary; Helius fallback not configured for this pilot.":"Provider configuration unavailable.","muted"));
    const explanation={
      no_verified_candidates:"Discovery produced no usable positive candidates in this attempt. Failed or empty discovery is not proof of zero holdings.",
      final_snapshot_unavailable:"Candidates were found, but a coherent finalized snapshot could not be verified.",
      no_verified_holdings:"The finalized read did not return any eligible positive balances. This does not establish zero holdings.",
      verified_lower_bound:"Verified positive balances are lower bounds from selected accounts at one finalized slot; not necessarily complete balances."
    };
    diagnostic.append(node("p",Object.hasOwn(explanation,c.status)?explanation[c.status]:"Collection outcome unavailable.","muted"),
      node("p","Counts describe this refresh, not the previously saved group snapshot below. Missing values are not zero.","muted"));
    // A previous attempt must never be shown as the latest one.
    if(!p.report||p.report.success!==true)output.replaceChildren();
    output.prepend(diagnostic);output.hidden=false;
  }
  async function run(action){
    if(busy||panel.hidden||$("dashboard")?.hidden)return;
    const value=mint.value.trim();if(!valid(value)){notice.textContent="Enter a Solana token mint.";return}
    const config=window.BAGVYR_SUPABASE,client=window.BAGVYR_ADMIN_CLIENT;
    if(!config?.url||!config?.publishableKey||!client){notice.textContent="Admin session unavailable.";return}
    const n=++generation;control(true);controller=new AbortController();const local=controller;
    const timer=setTimeout(()=>local.abort(),65000);
    $("rmGroupCollectionDiagnostics")?.remove();
    notice.textContent=action==="refresh"?"Verifying balances in one finalized snapshot…":"Loading saved group report…";
    try{
      const {data,error}=await client.auth.getSession();
      if(error||!data?.session?.access_token)throw Error("AUTH_REQUIRED");
      if(n!==generation)return;
      owner=data.session.user.id;
      const res=await fetch(config.url.replace(/\/$/,"")+"/functions/v1/ri-rugmemory-group-holdings",{method:"POST",
        headers:{apikey:config.publishableKey,Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({action,mint:value}),cache:"no-store",signal:local.signal});
      const p=await res.json().catch(()=>null);
      if(n!==generation||mint.value.trim()!==value)return;
      if(p?.report?.success===true)render(p.report);
      if(action==="refresh"&&p?.collection)renderCollection(p);
      if(!res.ok||p?.success!==true){
        if(p?.error==="REFRESH_COOLDOWN"){notice.textContent="Refresh cooldown. Try after "+date(p.next_allowed_at)+".";return}
        if(action==="refresh"&&p?.collection){
          const outcomes={no_verified_candidates:"No usable positive candidates found.",final_snapshot_unavailable:"Finalized snapshot unavailable.",no_verified_holdings:"No eligible positive balances verified."};
          const outcome=Object.hasOwn(outcomes,p.collection.status)?outcomes[p.collection.status]:"No new verified balances saved.";
          notice.textContent=outcome+" Previously saved balances were not replaced by this attempt.";return;
        }
        throw Error(p?.error||"SERVICE_UNAVAILABLE");
      }
      if(action==="report"){render(p);notice.textContent="Saved report loaded. No provider requests made.";}
      else if(p.status==="no_group_members")notice.textContent="No recorded group members to refresh.";
      else if(p.status==="refresh_saved")notice.textContent="Saved "+count(p.stored?.holdings_saved)+" wallet snapshots; "+count(p.stored?.holdings_skipped)+" skipped by storage checks. See refresh diagnostics below.";
      else throw Error("SERVICE_UNAVAILABLE");
    }catch(e){
      if(n===generation){
        const messages={AUTH_REQUIRED:"Sign in again.",ADMIN_REQUIRED:"Administrator access is required.",ALCHEMY_NOT_CONFIGURED:"Primary RPC is not configured for this pilot.",INVALID_REPORT:"The stored report is unavailable."};
        notice.textContent=e.name==="AbortError"?"Request timed out. View saved groups before retrying.":messages[e.message]||"Request did not complete. View saved groups before retrying.";
        if(e.message==="AUTH_REQUIRED"||e.message==="ADMIN_REQUIRED"){output.replaceChildren();output.hidden=true;}
      }
    }finally{clearTimeout(timer);if(n===generation){controller=null;control(false)}}
  }
  function bind(){
    const client=window.BAGVYR_ADMIN_CLIENT;if(!client||bound)return;bound=true;
    client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||(owner&&session?.user?.id!==owner))reset(true);});
  }
  mint.addEventListener("input",()=>reset());
  read.addEventListener("click",()=>void run("report"));refresh.addEventListener("click",()=>void run("refresh"));
  document.addEventListener("bagvyr:admin-section",event=>{if(event.detail?.section!=="rug-memory")reset(true)});
  window.addEventListener("bagvyr-admin-ready",bind);bind();
})();
