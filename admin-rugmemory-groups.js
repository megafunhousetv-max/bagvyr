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
  async function run(action){
    if(busy||panel.hidden||$("dashboard")?.hidden)return;
    const value=mint.value.trim();if(!valid(value)){notice.textContent="Enter a Solana token mint.";return}
    const config=window.BAGVYR_SUPABASE,client=window.BAGVYR_ADMIN_CLIENT;
    if(!config?.url||!config?.publishableKey||!client){notice.textContent="Admin session unavailable.";return}
    const n=++generation;control(true);controller=new AbortController();const local=controller;
    const timer=setTimeout(()=>local.abort(),65000);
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
      if(!res.ok||p?.success!==true){
        if(p?.error==="REFRESH_COOLDOWN"){notice.textContent="Refresh cooldown. Try after "+date(p.next_allowed_at)+".";return}
        if(p?.collection){notice.textContent="No new verified balances saved. Existing snapshot retained. "+(p.fallback_configured?"Backup available.":"Alchemy only; backup not configured for this pilot.");return}
        throw Error(p?.error||"SERVICE_UNAVAILABLE");
      }
      if(action==="report"){render(p);notice.textContent="Saved report loaded. No provider requests made.";}
      else if(p.status==="no_group_members")notice.textContent="No recorded group members to refresh.";
      else if(p.status==="refresh_saved")notice.textContent="Saved "+count(p.stored?.holdings_saved)+" wallet snapshots; "+count(p.stored?.holdings_skipped)+" retained. "+(p.fallback_configured?"Alchemy primary, Helius backup.":"Alchemy primary; backup not configured for this pilot.");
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
