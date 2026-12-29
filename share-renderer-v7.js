/* RugInspect report renderer v7. All numbers come from the supplied snapshot. */
(() => {
  "use strict";
  const API = "https://bagvyr-api.megafunhousetv.workers.dev";
  const W = 1585, H = 992;
  const C = { bg:"#111214", gold:"#eac084", white:"#faf4e9", muted:"#a8a6a4", line:"#3b3732", green:"#78dba5", amber:"#eac084", red:"#ff6868" };
  const n = v => typeof v === "number" || (typeof v === "string" && v.trim()) ? (Number.isFinite(Number(v)) && Number(v)>=0 ? Number(v):null):null;
  const pct = v => {const a=n(v);return a===null||a>100?"N/A":a.toFixed(2).replace(/\.?0+$/,"")+"%";};
  const money = v => { const a=n(v);if(a===null)return "N/A";for(const [d,s] of [[1e12,"T"],[1e9,"B"],[1e6,"M"],[1e3,"K"]]){if(a>=d)return "$"+(a/d).toFixed(2)+s;}return "$"+a.toFixed(2); };
  const clean = (v, fallback="N/A") => typeof v === "string" && v.trim()?v.replace(/\s+/g," ").trim().slice(0,200):fallback;
  function load(src) {return new Promise((resolve,reject)=>{const a=new Image();a.crossOrigin="anonymous";let done=false;const finish=(ok)=>{if(done)return;done=true;clearTimeout(t);a.onload=a.onerror=null;ok?resolve(a):reject(new Error("image unavailable"));};const t=setTimeout(()=>finish(false),7500);a.onload=()=>finish(a.naturalWidth>0);a.onerror=()=>finish(false);a.src=src;});}
  function logoUrl(raw) {
    if(typeof raw!=="string"||!raw.trim())return null;
    try {
      const value=raw.trim().replace(/^ipfs:\/\/(?:ipfs\/)?/i,"https://ipfs.io/ipfs/").replace(/^ar:\/\//i,"https://arweave.net/");
      const u=new URL(value);
      return u.protocol==="https:"&&!u.username&&!u.password&&!u.port?u.href:null;
    } catch {return null;}
  }
  async function getLogo(ca, urls) {
    const tried=new Set();
    function candidates(values) {
      const attempts=[];
      for(const raw of [...new Set(values.map(logoUrl).filter(Boolean))].slice(0,5)) {
        if(tried.has(raw))continue;
        tried.add(raw);
        const p=new URL("/api/share-logo",API);p.searchParams.set("url",raw);
        attempts.push(load(raw),load(p.href));
      }
      return Promise.any(attempts);
    }
    try{return await candidates(urls);}catch{}
    async function discover(fallback) {
      const u=new URL("/api/token-images",API);u.searchParams.set("ca",ca);
      if(fallback)u.searchParams.set("fallback",fallback);
      const response=await fetch(u,{signal:AbortSignal.timeout(8500)});
      if(!response.ok)throw new Error("Image source unavailable");
      const data=await response.json();
      if(data?.success!==true||data.contract!==ca||!Array.isArray(data.images))throw new Error("Image source mismatch");
      return candidates(data.images);
    }
    return Promise.any(["","jupiter","binance"].map(discover)).catch(()=>null);
  }
  function fillCover(ctx,img,x,y,w,h){const s=Math.max(w/img.naturalWidth,h/img.naturalHeight);ctx.drawImage(img,x+(w-img.naturalWidth*s)/2,y+(h-img.naturalHeight*s)/2,img.naturalWidth*s,img.naturalHeight*s);}
  async function render() {
    const p=window.RI_SHARE_PAYLOAD;
    if(!p||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.contract||""))throw new Error("invalid payload");
    const data=p.data||{}, t=data.token||{}, market=data.market||{}, h=data.holderAnalysis||{}, info=data.providerTokenInfo?.token_info||{}, report=data.reportIntel||{};
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("canvas unavailable");
    function txt(value,x,y,max,size=30,color=C.white,weight=700,align="left"){
      let s=String(value??"N/A"), z=size;ctx.textBaseline="alphabetic";ctx.textAlign=align;ctx.fillStyle=color;
      const font=()=>ctx.font=weight+" "+z+"px Arial, sans-serif";font();
      while(ctx.measureText(s).width>max&&z>19){z--;font();}
      if(ctx.measureText(s).width>max){while(s.length&&ctx.measureText(s+"…").width>max)s=s.slice(0,-1);s+="…";}
      ctx.fillText(s,x,y);
    }
    function box(x,y,w,h,r=17){ctx.beginPath();ctx.roundRect(x,y,w,h,r);const grad=ctx.createLinearGradient(x,y,x+w,y+h);grad.addColorStop(0,"#202022");grad.addColorStop(1,"#171819");ctx.fillStyle=grad;ctx.fill();ctx.strokeStyle=C.line;ctx.lineWidth=1.5;ctx.stroke();}
    function line(x1,y,x2){ctx.strokeStyle=C.line;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(x2,y);ctx.stroke();}
    const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#201b16");bg.addColorStop(.45,"#111214");bg.addColorStop(1,"#0d0e10");ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    // Real RugInspect mascot from our own site, not a generated substitute.
    const [avatar,logo]=await Promise.all([load("https://ruginspect.com/RUGI.png").catch(()=>null),getLogo(p.contract,[p.logoUrl,t.image,data.pumpfun?.image,...(Array.isArray(p.logoCandidates)?p.logoCandidates:[])])]);
    if(avatar){ctx.save();ctx.globalAlpha=.34;ctx.beginPath();ctx.roundRect(1330,8,232,232,24);ctx.clip();fillCover(ctx,avatar,1330,8,232,232);ctx.restore();}
    ctx.strokeStyle=C.gold;ctx.lineWidth=5;ctx.beginPath();ctx.arc(57,48,17,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(69,60);ctx.lineTo(83,74);ctx.stroke();
    txt("RugInspect",102,64,430,45,C.gold);txt("TOKEN INTELLIGENCE",1295,59,540,24,C.white,700,"right");
    line(38,92,W-38);
    const name=clean(t.name,"Unknown token"), symbol=clean(t.symbol,"").replace(/^\$/,"");
    ctx.save();ctx.beginPath();ctx.roundRect(44,110,88,88,16);ctx.clip();if(logo)fillCover(ctx,logo,44,110,88,88);else{ctx.fillStyle="#302820";ctx.fillRect(44,110,88,88);txt((symbol||name).slice(0,1).toUpperCase(),88,174,70,53,C.gold,700,"center");}ctx.restore();
    txt(name+(symbol?"  $"+symbol:""),151,157,790,42);let age=n(data.score?.breakdown?.find(i=>i.metric==="Age (days)")?.value);
    if(age===null&&t.createdTimestamp){let t0=Number(t.createdTimestamp);if(Number.isFinite(t0)&&t0<1e11)t0*=1000;if(!Number.isFinite(t0))t0=Date.parse(t.createdTimestamp);const end=Date.parse(data.timestamp);if(Number.isFinite(t0)&&Number.isFinite(end)&&end>=t0)age=(end-t0)/86400000;}
    txt(money(market.marketCapUsd??t.marketCapUsd)+" MC  ·  "+(age===null?"Age N/A":age<1?Math.floor(age*24)+"h old":Math.floor(age)+"d old"),151,194,810,27,C.muted,500);
    line(38,222,W-38);
    box(42,241,970,178);
    txt("PROJECT CHECK",65,280,400,24,C.gold);
    txt(clean(report.project?.label,"PROJECT UNASSESSED"),65,346,916,54,C.white);
    txt(clean(report.project?.test,"Public function check unavailable."),65,395,916,30,C.muted,500);
    box(42,435,970,170);
    const holderLabel=clean(report.holders?.label,"UNKNOWN"), holderColor=({"HIGH RISK":C.red,"REVIEW":C.amber,"LOWER DETECTED RISK":C.green,"UNKNOWN":C.muted})[holderLabel]||C.muted;
    txt("HOLDER CHECK",65,474,400,24,C.gold);txt(holderLabel,65,540,916,56,holderColor);txt(clean(report.holders?.detail,"Holder assessment unavailable."),65,587,916,29,C.white,500);
    const score=n(typeof data.score==="number"?data.score:data.score?.value??data.score?.score);
    const valid=score!==null&&score<=100&&data.dataCompleteness?.canScore!==false;
    const sc=valid?(score>=80?C.green:score>=60?C.amber:C.red):C.muted;
    const cx=1290,cy=430,r=167;
    ctx.lineWidth=19;ctx.lineCap="round";ctx.strokeStyle="#303032";ctx.beginPath();ctx.arc(cx,cy,r,Math.PI*.83,Math.PI*2.17);ctx.stroke();
    if(valid&&score>0){ctx.strokeStyle=sc;ctx.beginPath();ctx.arc(cx,cy,r,Math.PI*.83,Math.PI*(.83+1.34*score/100));ctx.stroke();}
    txt(valid?String(Math.round(score)):"N/A",cx,456,340,122,C.white,700,"center");
    txt(valid?"/ 100":"",cx,493,220,30,C.muted,500,"center");
    txt(valid?(score>=80?"LOWER DETECTED RISK":score>=60?"MODERATE RISK":score>=40?"ELEVATED RISK":"HIGHER DETECTED RISK"):"SCORE UNAVAILABLE",cx,557,445,29,sc,700,"center");
    txt("RUGINSPECT SCORE",cx,592,420,22,C.muted,500,"center");
    const top=h.adjusted?.top10Concentration??h.top10Concentration;const own=n(data.creator?.supplyOwned);
    const tiles=[
      ["TOP 10 HOLDINGS",pct(top),n(top)>=40?C.red:C.gold,""],
      ["BUNDLER HOLDINGS",pct(info.bundler_holding_percent),n(info.bundler_holding_percent)>2?C.amber:C.white,""],
      ["LINKED / INSIDER",pct(report.holders?.linkedPercent),n(report.holders?.linkedPercent)>2?C.amber:C.white,clean(report.holders?.linkedSource,"Not assessed")],
      ["DEV HOLDINGS",own===null||own>100?"Not found":pct(own),C.white,""]
    ];
    tiles.forEach(([label,value,color,sub],i)=>{const x=42+i*378;box(x,623,366,147);txt(value,x+18,690,330,49,color);txt(label,x+18,730,330,24,C.muted);if(sub)txt(sub,x+18,755,330,19,C.muted,500);});
    const reserve=data.curveReserve,sol=n(reserve?.sol),usd=n(reserve?.usd);
    const liquidity=usd!==null?money(usd):sol!==null?sol.toFixed(2)+" SOL":money(market.liquidityUsd??data.liquidity?.currentLiquidityUsd??data.liquidity?.totalLiquidityUsd);
    const count=n(h.holderCount??data.pumpfun?.holderCount??info.holders);
    const au=data.authorities||{};const auth=au.mintAuthorityDisabled===false||au.freezeAuthorityDisabled===false?"ACTIVE":au.mintAuthorityDisabled===true&&au.freezeAuthorityDisabled===true?"OFF":"N/A";
    const bottom=[["LIQUIDITY",liquidity,C.white],["24H VOL",money(market.volume24hUsd),C.white],["HOLDERS",count===null?"N/A":Math.floor(count).toLocaleString("en-US"),C.white],["MINT / FREEZE",auth,auth==="OFF"?C.green:auth==="ACTIVE"?C.red:C.muted]];
    line(42,793,W-42);bottom.forEach(([a,b,c],i)=>{const x=42+i*378;txt(a,x,827,350,21,C.muted,500);txt(b,x,870,350,34,c);});
    line(42,892,W-42);txt("Snapshot data · Risk signals, not guarantees",42,934,800,23,C.muted,500);
    txt("www.ruginspect.com ↗",W-42,944,690,38,C.gold,700,"right");
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.size<=4*1024*1024?resolve(b):reject(new Error("Render failed")),"image/png"));
    const out=document.createElement("img");out.id="riShareRenderedImage";out.width=W;out.height=H;out.alt="RugInspect token intelligence snapshot";out.style.cssText="display:block;width:1585px;height:992px;margin:0;max-width:none";out.onload=()=>out.dataset.ready="true";out.src=URL.createObjectURL(blob);document.body.replaceChildren(out);
  }
  render().catch(()=>{const p=document.createElement("p");p.textContent="Analysis image could not be rendered.";document.body.replaceChildren(p);});
})();
