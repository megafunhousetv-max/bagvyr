(() => {
  "use strict";
  let client, panel, minutes, button, status, countdown, busy = false, trial = null;
  let deadline = 0, version = 0, pollAt = 0, workerReady = false;
  const section = document.getElementById("premiumSection");
  if (!section) return;
  const css = document.createElement("style");
  css.textContent = `
  #riPremiumTrial {border:1px solid #aa8155;border-radius:13px;background:linear-gradient(115deg,#34291f,#17181a 62%);padding:16px 18px;margin:0 0 20px;display:grid;grid-template-columns:1fr auto;gap:12px 20px;align-items:center;color:#fff4e8}
  #riPremiumTrial[hidden] {display:none!important}
  #riPremiumTrial h4 {margin:0 0 5px!important;color:#f0d1a1!important;font-size:19px!important}
  #riPremiumTrial p {margin:3px 0!important;font-size:13px;color:#c2b9ae!important}
  #riPremiumTrial .ri-trial-controls {display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  #riPremiumTrial label {display:flex;flex-direction:column;gap:4px;font-size:12px;color:#ead6bc;max-width:118px}
  #riPremiumTrial input {width:112px!important;border:1px solid #806649!important;background:#161616!important;color:#fff!important;padding:9px!important;border-radius:8px;min-height:38px;box-sizing:border-box}
  #riPremiumTrial button {border:none!important;background:linear-gradient(110deg,#fbd7a3,#d6a165)!important;color:#20170f!important;font-weight:700!important;min-height:40px!important;padding:10px 16px!important;white-space:nowrap;margin-top:17px}
  #riPremiumTrial[data-active="true"] {border-color:#61cba0}
  #riPremiumTrial[data-active="true"] button {background:#302322!important;border:1px solid #aa7465!important;color:#ffcfbf!important}
  #riPremiumTrial .ri-trial-state {color:#b6b0a7!important;font-weight:650}
  #riPremiumTrial[data-active="true"] .ri-trial-state {color:#81e7ba!important}
  #riPremiumTrial .ri-trial-clock {font-variant-numeric:tabular-nums;font-weight:700;color:#f2d3a9!important}
  @media(max-width:700px){#riPremiumTrial{grid-template-columns:1fr}#riPremiumTrial .ri-trial-controls{justify-content:flex-start}}
  `;
  document.head.append(css);
  function mount(){
    if (panel) return;
    const master=section.querySelector("#rpMaster");
    if(!master) return;
    panel=document.createElement("article");
    panel.id="riPremiumTrial";
    panel.hidden=true;
    panel.innerHTML=`<div><h4>Free Premium Event</h4><p>Website + Premium Telegram · No token or code required.</p><p><span class="ri-trial-state" role="status">Loading…</span> <span class="ri-trial-clock"></span></p></div><form class="ri-trial-controls"><label>Duration (minutes)<input type="number" min="1" max="43200" step="1" value="120" required></label><button type="submit" disabled>Enable free Premium</button></form>`;
    master.prepend(panel);
    minutes=panel.querySelector("input");
    button=panel.querySelector("button");
    status=panel.querySelector(".ri-trial-state");
    countdown=panel.querySelector(".ri-trial-clock");
    panel.querySelector("form").addEventListener("submit",apply);
    init();
  }
  function show(){
    if(!panel||!trial)return;
    const active=trial.active&&deadline>Date.now();
    const sec=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    panel.dataset.active=String(active);
    minutes.disabled=busy||active;
    button.disabled=busy||(!active&&(trial.active||!workerReady));
    button.textContent=active?"Stop free Premium":"Enable free Premium";
    status.textContent=active?"ACTIVE · Ends automatically":trial.active?"Expired · Checking status…":workerReady?"OFF · Normal Premium rules":"OFF · Waiting for server deployment";
    const p=n=>String(n).padStart(2,"0");
    countdown.textContent=active? p(Math.floor(sec/3600))+":"+p(Math.floor(sec/60)%60)+":"+p(sec%60):"";
    if(!active&&trial.active&&!busy&&Date.now()>=pollAt){void load();}
  }
  function accept(data){
    if(typeof data?.active!=="boolean"||!Number.isFinite(Number(data.remaining_seconds)))throw Error("Invalid trial status");
    trial=data;
    const left=Date.parse(data.expires_at)-Date.parse(data.server_now);
    deadline=Date.now()+(Number.isFinite(left)?Math.max(0,left):Math.max(0,Number(data.remaining_seconds))*1000);
    panel.hidden=false;
    pollAt=Date.now()+10000;
    show();
  }
  async function load(){
    if(!client||!panel||busy)return;
    const n=++version;
    busy=true;
    button.disabled=true;
    try{
      const [{data,error},api]=await Promise.all([client.rpc("ri_admin_premium_trial",{}),fetch("https://bagvyr-api.megafunhousetv.workers.dev/api/premium/status",{cache:"no-store"}).then(r=>r.ok?r.json():null).catch(()=>null)]);
      workerReady=api?.promo_guest_ready===true;
      if(n!==version)return;
      if(error)throw error;
      accept(data);
    }catch(error){
      if(n!==version)return;
      trial=null;panel.hidden=false;status.textContent="Status unavailable — no change made.";countdown.textContent="";button.disabled=true;pollAt=Date.now()+10000;
    }finally{if(n===version){busy=false;show();}}
  }
  async function apply(event){
    event.preventDefault();
    if(busy||!trial||button.disabled)return;
    const active=trial.active&&deadline>Date.now();
    const number=Number(minutes.value);
    if(!active&&(!Number.isInteger(number)||number<1||number>43200)){minutes.reportValidity();return;}
    busy=true;button.disabled=true;minutes.disabled=true;
    const n=++version;
    try{
      const {data,error}=await client.rpc("ri_admin_premium_trial",active?{p_stop:true}:{p_minutes:number});
      if(n!==version)return;
      if(error)throw error;
      accept(data);
    }catch(error){
      if(n===version){trial=null;status.textContent="Could not confirm change. Reloading status…";countdown.textContent="";pollAt=0;}
    }finally{
      if(n===version){busy=false;show();if(!trial)void load();}
    }
  }
  function init(){
    if(client||!panel||!window.BAGVYR_ADMIN_CLIENT)return;
    client=window.BAGVYR_ADMIN_CLIENT;
    client.auth.onAuthStateChange((_event,session)=>{
      version++;busy=false;trial=null;panel.hidden=true;
      if(session)setTimeout(load,0);
    });
    void load();
  }
  window.addEventListener("bagvyr-admin-ready",()=>{mount();init();});
  document.addEventListener("bagvyr:admin-section",event=>{if(event.detail?.section==="premium"){mount();init();void load();}});
  const observer=new MutationObserver(()=>{mount();init();});
  observer.observe(section,{childList:true,subtree:true});
  mount();init();
  setInterval(()=>{if(!document.hidden&&!section.hidden&&panel){show();if(!busy&&Date.now()>=pollAt)void load();}},1000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!section.hidden)void load();});
})();