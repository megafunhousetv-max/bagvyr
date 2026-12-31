/* RugInspect wallet map — renders existing report data only. */
(() => {
  "use strict";
  const valid = a => typeof a === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
  const finite = n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;
  const short = a => a.slice(0, 5) + "…" + a.slice(-5);
  const list = a => Array.isArray(a) ? a : [];
  const palette = ["#e8b66f", "#84bce8", "#c79eea", "#e79a8f", "#a9c5a1", "#bdaee8"];
  const W = 1000;
  // Colors describe supply ranges, never a confidence or shared-ownership claim.
  const bands = [
    {id:"large", label:"1%+", color:"#f2c487", min:1},
    {id:"upper", label:"0.5–<1%", color:"#eda778", min:.5},
    {id:"medium", label:"0.2–<0.5%", color:"#82bbf5", min:.2},
    {id:"mid", label:"0.1–<0.2%", color:"#ba9bf8", min:.1},
    {id:"small", label:"0.05–<0.1%", color:"#67d7cf", min:.05},
    {id:"tiny", label:"<0.05%", color:"#e89db5", min:0},
    {id:"unknown", label:"Unknown", color:"#89929f", min:null}
  ];
  const supplyBand = n => finite(n) ? bands.find(b=>b.min!==null&&n>=b.min) : bands[bands.length-1];
  const pct = n => finite(n) ? (n > 0 && n < 0.01 ? "<0.01%" : n.toLocaleString("en-US", {maximumFractionDigits: 2}) + "%") : "Holding unavailable";

  function model(config) {
    const byId = new Map();
    const provider = config.mode === "bundler";
    const put = n => {
      if (!valid(n?.address) || byId.has(n.address)) return;
      byId.set(n.address, {
        address: n.address, role: String(n.role || (provider ? "Reported bundler" : "Observed wallet")),
        percentage: finite(n.percentage) ? n.percentage : null,
        holding: typeof n.holding === "string" ? n.holding : pct(n.percentage),
        checkedAt: typeof n.checkedAt === "string" ? n.checkedAt : "",
        groups: [], edges: [], provider
      });
    };
    list(config.nodes).forEach(put);
    const edges = [], keys = new Set();
    if (!provider || config.evidenceState === "available") {
      for (const e of list(config.edges)) {
        if (!valid(e?.a) || !valid(e?.b) || e.a === e.b) continue;
        // The bundler overlay may only include wallets from its reported list.
        if (provider && (!byId.has(e.a) || !byId.has(e.b))) continue;
        const type = typeof e.type === "string" ? e.type : "recorded";
        const key = [e.a, e.b].sort().join(":") + ":" + type;
        if (keys.has(key)) continue;
        keys.add(key);
        for (const address of [e.a, e.b]) put({address, role: "Linked wallet"});
        const kind = type === "direct_transfer" ? "transfer" : type.includes("funder") ? "funding" : /co_buy|repeated/.test(type) ? "cobuy" : "other";
        const edge = {a: e.a, b: e.b, kind, label: kind === "transfer" ? "Direct transfer" : kind === "funding" ? "Shared funder" : kind === "cobuy" ? "Repeated co-buy" : "Recorded relationship"};
        edges.push(edge);
        byId.get(e.a).edges.push(edge);
        byId.get(e.b).edges.push(edge);
      }
      if (!provider) list(config.groups).forEach((g, i) => {
        const members = [...new Set(list(g?.wallets).filter(valid))];
        if (members.length < 2) return;
        const label = g.bundle_confirmed === true ? "Confirmed bundle" :
          g.group_type === "shared_funder" ? "Shared-funding group" :
          g.group_type === "same_slot_buy" ? "Same-slot purchase group" : "Recorded group";
        members.forEach(address => {
          put({address, role: "Group member"});
          byId.get(address).groups.push(label + " " + (i + 1));
        });
      });
    }
    const nodes = [...byId.values()];
    // Connected components use actual recorded edges only. Group membership alone
    // never creates a pairwise connection.
    const seen = new Set(), components = [];
    for (const node of nodes) {
      if (seen.has(node.address)) continue;
      const component = [], queue = [node];
      seen.add(node.address);
      for (let i=0; i<queue.length; i++) {
        const n = queue[i]; component.push(n);
        for (const e of n.edges) {
          const other = byId.get(e.a === n.address ? e.b : e.a);
          if (!seen.has(other.address)) { seen.add(other.address); queue.push(other); }
        }
      }
      components.push(component);
    }
    components.sort((a,b) => b.length-a.length);
    let cluster = 0;
    for (const group of components) {
      const color = group.length > 1 ? palette[cluster++ % palette.length] : null;
      group.forEach(n => {
        n.band = supplyBand(n.percentage);
        n.color = provider ? n.band.color : color || (n.groups.length ? "#c79eea" : "#89909c");
        n.connected = !!(n.edges.length || n.groups.length);
      });
    }
    const ranked = [...nodes].sort((a,b)=>(b.percentage??-1)-(a.percentage??-1));
    ranked.forEach((n,i)=>n.rank=i+1);
    const sum = nodes.reduce((v,n)=>v+(n.percentage??0),0);
    const listedSupply = nodes.length && nodes.every(n=>n.percentage!==null) && sum<=100.000001 ? Math.min(100,sum) : null;
    return {nodes, edges, components, byId, clusters: cluster, provider, listedSupply};
  }

  // Compact circle packing: proximity is purely a visual layout choice.
  // Linked components are packed separately; provider rows have no inferred links.
  function pack(items, gap) {
    const placed = [];
    for (const item of items) {
      let x = 0, y = 0;
      if (placed.length) {
        const step = Math.max(5, Math.min(12, item.r * 0.3));
        const bound = Math.max(...placed.map(p => Math.hypot(p.x,p.y) + p.r)) + item.r + gap + step;
        let found = false;
        // Test a deterministic sequence of rings, placing in the first free spot.
        // Offset every ring so we do not produce rows or spokes.
        for (let radius=step; radius<=bound+step && !found; radius+=step) {
          const samples=Math.max(12,Math.ceil(2*Math.PI*radius/step));
          const offset=(radius/step)*2.399963;
          for(let k=0;k<samples;k++) {
            const angle=offset+k*2*Math.PI/samples;
            const px=Math.cos(angle)*radius*1.10, py=Math.sin(angle)*radius*.95;
            if(placed.every(p=>(px-p.x)**2+(py-p.y)**2 >= (item.r+p.r+gap)**2)) {
              x=px; y=py; found=true; break;
            }
          }
        }
        // Guaranteed non-overlap even in a pathological distribution.
        if(!found) x=bound+item.r+gap;
      }
      item.x=x;item.y=y;placed.push(item);
    }
    if (!placed.length) return 0;
    const minX=Math.min(...placed.map(p=>p.x-p.r)),maxX=Math.max(...placed.map(p=>p.x+p.r));
    const minY=Math.min(...placed.map(p=>p.y-p.r)),maxY=Math.max(...placed.map(p=>p.y+p.r));
    const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
    for(const p of placed){p.x-=cx;p.y-=cy;}
    return Math.max(...placed.map(p=>Math.hypot(p.x,p.y)+p.r));
  }

  function layout(m) {
    const nodes = m.components.flat(), count = nodes.length;
    const max = nodes.reduce((v,n)=>Math.max(v,n.percentage??0),0.01);
    const radiusCap = count<=8 ? 58 : count<=30 ? 45 : count<=100 ? 36 : 28;
    const minRadius = m.provider && count<=8 ? 25 : count<=8 ? 21 : count<=100 ? 15 : 12;
    nodes.forEach(n => {
      n.r = n.percentage === null ? minRadius : minRadius + (radiusCap-minRadius)*Math.sqrt(n.percentage/max);
    });
    let groups;
    if(count<=140) {
      // The order of provider bubbles is just supply order, not common ownership.
      if(m.provider && !m.edges.length) {
        pack([...nodes].sort((a,b)=>b.r-a.r), 11);
      } else {
        groups=m.components.map(group=>{
          // Start with most connected wallet to keep the visual center meaningful.
          const ordered=[...group].sort((a,b)=>b.edges.length-a.edges.length||b.r-a.r);
          const radius=pack(ordered,12);
          return {r:radius,x:0,y:0,nodes:ordered};
        }).sort((a,b)=>b.r-a.r);
        pack(groups, m.provider ? 14 : 23);
        for(const g of groups) for(const n of g.nodes){n.x+=g.x;n.y+=g.y;}
      }
    } else {
      // Bounded-cost compact grid for very large data sets, preserving every wallet.
      const cols=Math.ceil(Math.sqrt(count*1.6)),spacing=radiusCap*2+14;
      nodes.forEach((n,i)=>{n.x=(i%cols)*spacing+(Math.floor(i/cols)%2)*spacing*.25;n.y=Math.floor(i/cols)*spacing*.91;});
    }
    if(!count){m.width=560;return 340;}
    // Fit the tight bounding box instead of the previous fixed, sparse 1000px grid.
    const bounds=()=>({
      minX:Math.min(...nodes.map(n=>n.x-n.r)),maxX:Math.max(...nodes.map(n=>n.x+n.r)),
      minY:Math.min(...nodes.map(n=>n.y-n.r)),maxY:Math.max(...nodes.map(n=>n.y+n.r))
    });
    let {minX,maxX,minY,maxY}=bounds();
    if(count>1&&maxY-minY>maxX-minX){
      for(const n of nodes){const x=n.x;n.x=n.y;n.y=-x;}
      ({minX,maxX,minY,maxY}=bounds());
    }
    const pad=m.provider?25:count<=8?38:34;
    const width=Math.max(m.provider&&count<=8?270:count<=8?350:440,Math.ceil(maxX-minX+pad*2));
    const height=Math.max(m.provider&&count<=8?220:count<=8?280:340,Math.ceil(maxY-minY+pad*2));
    const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
    for(const n of nodes){n.x=n.x-cx+width/2;n.y=n.y-cy+height/2;n.fx=n.x;n.fy=n.y;}
    m.width=width;
    return height;
  }

  const el = (tag, cls, value) => {
    const n=document.createElement(tag); if(cls) n.className=cls;
    if(value != null) n.textContent=value; return n;
  };
  const button = (label, cls, action) => {
    const b=el("button",cls,label); b.type="button"; b.onclick=action; return b;
  };
  function mount(host, config={}) {
    if (!host) return;
    if(typeof host.__riMapStop==="function") host.__riMapStop();
    const m=model(config), H=layout(m), width=m.width || W;
    host.replaceChildren();
    const card=el("section","ri-map-card"+(m.provider?" ri-map-bundler-card":""));
    const header=el("div","ri-map-header");
    const heading=el("div");
    heading.append(el("h4","ri-map-title",m.provider?"Bundler map":"Wallet map"),
      el("p","ri-map-sub",m.provider?"Provider-reported wallets · size follows supply held":"Recorded wallet relationships · size follows known supply held"));
    const totals=el("div","ri-map-totals");
    totals.append(el("span","ri-map-count",m.nodes.length+" wallets"));
    if(m.provider&&m.nodes.length) totals.append(el("span","ri-map-count","Listed supply "+pct(m.listedSupply)));
    if(!m.provider) totals.append(el("span","ri-map-count",m.edges.length+" links"),el("span","ri-map-count",m.clusters+" linked clusters"));
    header.append(heading,totals); card.append(header); host.append(card);
    if(!m.nodes.length) {
      card.append(el("p","ri-map-empty",m.provider?"No bundler wallets returned. This is not proof of zero bundling.":"No wallet data available for this report."));
      return;
    }

    const stage=el("div","ri-map-stage"), world=el("div","ri-map-world");
    stage.style.setProperty("--ri-map-height", (m.provider?(m.nodes.length<=8?350:m.nodes.length<=30?410:480):m.nodes.length<=8?350:m.nodes.length<=30?440:520)+"px");
    stage.classList.add("ri-map-paused");
    if(m.provider) stage.classList.add("ri-map-provider");
    world.style.aspectRatio=width+" / "+H;
    world.style.maxWidth="calc("+(m.provider?86:100)+"cqh * "+(width/H)+")";
    world.setAttribute("role","group"); world.setAttribute("aria-label","Wallet network. Select a bubble to see wallet details.");
    const edgeEls=[];
    function placeEdge(e,line) {
      const a=m.byId.get(e.a),b=m.byId.get(e.b);
      const dx=b.fx-a.fx,dy=b.fy-a.fy;
      const distance=Math.hypot(dx,dy),trim=Math.min(distance/2,a.r),end=Math.min(distance/2,b.r);
      const ux=distance?dx/distance:0,uy=distance?dy/distance:0;
      line.style.left=(a.fx+ux*trim)/width*100+"%";
      line.style.top=(a.fy+uy*trim)/H*100+"%";
      line.style.width=Math.max(0,distance-trim-end)/width*100+"%";
      line.style.transform="rotate("+Math.atan2(dy,dx)*180/Math.PI+"deg)";
    }
    for(const [i,e] of m.edges.entries()) {
      const line=el("div","ri-map-edge ri-map-edge-"+e.kind);
      line.style.setProperty("--ri-map-delay",-(i%11)*.29+"s");
      placeEdge(e,line);
      line.setAttribute("aria-hidden","true");world.append(line);edgeEls.push([e,line]);
    }
    const detail=el("div","ri-map-detail"), nodeEls=new Map();
    const filters = el("div","ri-map-filters"), filterButtons=new Map();
    let activeBand=config.band||"all", selectedAddress=null;
    function filter(id){
      activeBand=id;
      for(const [key,b] of filterButtons)b.setAttribute("aria-pressed",String(key===id));
      for(const [address,b] of nodeEls)b.classList.toggle("ri-map-muted-node",id!=="all"&&m.byId.get(address).band.id!==id);
      for(const [e,line] of edgeEls)line.classList.toggle("ri-map-muted-edge",id!=="all"&&m.byId.get(e.a).band.id!==id&&m.byId.get(e.b).band.id!==id);
    }
    if(m.provider){
      for(const band of [{id:"all",label:"All",color:"#ecc18c"},...bands]){
        const count=band.id==="all"?m.nodes.length:m.nodes.filter(n=>n.band.id===band.id).length;
        if(!count)continue;
        const b=button(band.label+" · "+count,"ri-map-filter",()=>filter(band.id));
        b.style.setProperty("--band-color",band.color);
        b.title=band.id==="all"?"Show all reported wallets":"Highlight supply range "+band.label;
        filterButtons.set(band.id,b);filters.append(b);
      }
    }
    function select(n) {
      selectedAddress=n.address;
      for(const [address,b] of nodeEls) {
        const selected=address===n.address;
        b.classList.toggle("ri-map-selected",selected);
        b.classList.toggle("ri-map-neighbor-node",!selected&&n.edges.some(e=>e.a===address||e.b===address));
        b.setAttribute("aria-pressed",String(selected));
      }
      for(const [e,line] of edgeEls) line.classList.toggle("ri-map-edge-selected",e.a===n.address||e.b===n.address);
      detail.replaceChildren();
      const info=el("div","ri-map-detail-info");
      if(m.provider){
        const label=el("span","ri-map-detail-role","Selected wallet · #"+n.rank);
        label.style.setProperty("--band-color",n.color);
        info.append(label,el("span","ri-map-detail-holding",n.holding),el("span","ri-map-detail-caption","Reported supply held"),el("strong","ri-map-detail-address",n.address));
      }else info.append(el("span","ri-map-detail-role",n.role),el("strong","ri-map-detail-address",n.address),el("span","ri-map-detail-holding",n.holding));
      if(n.checkedAt) info.append(el("span","ri-map-sub","Snapshot: "+n.checkedAt));
      const note=m.provider?(n.edges.length?n.edges.length+" recorded connection"+(n.edges.length===1?"":"s"):
        config.evidenceState==="available"?"No links recorded for this wallet in the saved sample.":"Provider-reported wallet; bundle IDs unavailable."):n.edges.length||n.groups.length?
        [n.edges.length?n.edges.length+" recorded connection"+(n.edges.length!==1?"s":""):"",...n.groups].filter(Boolean).join(" · "):
        "No relationship recorded in this sample.";
      info.append(el("span","ri-map-sub",note));
      if(n.edges.length) {
        const proof=el("div","ri-map-relations");
        for(const e of n.edges) {
          const addr=e.a===n.address?e.b:e.a;
          proof.append(button(e.label+" · "+short(addr),"ri-map-neighbor",()=>select(m.byId.get(addr))));
        }
        info.append(proof);
      }
      const actions=el("div","ri-map-detail-actions");
      if(m.provider){
        const copy=button("Copy address","ri-map-action",async()=>{
          try{await navigator.clipboard.writeText(n.address);copy.textContent="Copied";}
          catch{copy.textContent="Copy failed";}
        });actions.append(copy);
      }
      const explorer=el("a","ri-map-action","Solscan ↗"); explorer.href="https://solscan.io/account/"+n.address;explorer.target="_blank";explorer.rel="noopener noreferrer";actions.append(explorer);
      if(typeof config.onInspect==="function") actions.append(button("View wallet evidence","ri-map-action",()=>config.onInspect(n.address)));
      detail.append(info,actions);
    }
    m.nodes.forEach((n,i)=>{
      const b=button("","ri-map-node"+(n.percentage===null?" ri-map-unknown":"")+(n.connected||m.provider?" ri-map-signal":""),()=>select(n));
      b.style.left=n.x/width*100+"%";b.style.top=n.y/H*100+"%";b.style.width=n.r*2/width*100+"%";
      b.style.setProperty("--ri-map-color",n.color); b.style.setProperty("--ri-map-delay",-(i%9)*0.28+"s");
      b.title=short(n.address)+" · "+n.holding+" · "+n.role;
      b.setAttribute("aria-label",n.role+" "+n.address+", "+n.holding);
      b.setAttribute("aria-pressed","false");
      b.addEventListener("pointerenter",()=>{n.hovered=true;});
      b.addEventListener("pointerleave",()=>{n.hovered=false;});
      b.addEventListener("focus",()=>{n.focused=true;});
      b.addEventListener("blur",()=>{n.focused=false;});
      if(n.percentage!==null && n.r>=21 && (m.provider||n.percentage>=0.01)) b.append(el("span","ri-map-node-label",pct(n.percentage)));
      world.append(b);nodeEls.set(n.address,b);
    });
    stage.append(world);
    const controls=el("div","ri-map-controls");
    let scale=1, tx=0, ty=0, drag=null;
    const apply=()=> {
      const capX=stage.clientWidth*(scale+0.4)/2,capY=stage.clientHeight*(scale+0.4)/2;
      tx=Math.min(capX,Math.max(-capX,tx));ty=Math.min(capY,Math.max(-capY,ty));
      world.style.transform="translate(calc(-50% + "+tx+"px),calc(-50% + "+ty+"px)) scale("+scale+")";
    };
    const zoom=f=>{scale=Math.max(0.75,Math.min(3,scale*f));apply();};
    const minus=button("−","ri-map-control",()=>zoom(1/1.3)), plus=button("+","ri-map-control",()=>zoom(1.3)), reset=button("Reset","ri-map-control",()=>{scale=1;tx=ty=0;apply();});
    minus.setAttribute("aria-label","Zoom out");plus.setAttribute("aria-label","Zoom in");
    const motion=button("Ⅱ","ri-map-control ri-map-motion",()=>{manualPause=!manualPause;refreshMotion();});
    motion.setAttribute("aria-label","Pause or resume map animations");
    controls.append(minus,plus,reset,motion);stage.append(controls);
    if(m.provider){
      stage.append(el("div","ri-map-stage-label","SUPPLY MAP"));
      stage.append(el("div","ri-map-stage-hint","Select a wallet · Drag to explore"));
    }

    // One animation clock keeps actual line endpoints synchronized with drifting
    // bubbles. Stop the clock off-screen and on disposal. No network activity.
    const reduced=typeof window!=="undefined"&&window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const canMove=typeof requestAnimationFrame==="function"&&m.nodes.length<=140&&m.edges.length<=360;
    let manualPause=!!config.paused,visible=false,raf=0,last=0,observer=null,disposed=false;
    let linkRequest=null;
    const moveNodes=t=>{
      for(const [i,n] of m.nodes.entries()){
        if(n.hovered||n.focused||n.address===selectedAddress)continue;
        const phase=i*2.399963,amp=m.provider?2.7:n.r>26?3.5:2.7;
        n.fx=n.x+Math.sin(t*.92+phase)*amp+Math.cos(t*1.31+phase)*1.3;
        n.fy=n.y+Math.cos(t*.74+phase)*amp+Math.sin(t*1.14+phase)*1.3;
        const b=nodeEls.get(n.address);
        b.style.left=n.fx/width*100+"%";b.style.top=n.fy/H*100+"%";
      }
      for(const [e,line] of edgeEls)placeEdge(e,line);
    };
    const stopMotion=()=>{
      if(raf&&typeof cancelAnimationFrame==="function")cancelAnimationFrame(raf);
      raf=0;stage.classList.add("ri-map-paused");
    };
    function dispose(){
      disposed=true;stopMotion();observer?.disconnect();linkRequest?.abort();
      reduced?.removeEventListener?.("change",refreshMotion);
      if(host.__riMapStop===dispose)delete host.__riMapStop;
    }
    function frame(ms){
      raf=0;
      if(!stage.isConnected){dispose();return;}
      if(disposed||manualPause||reduced?.matches||!visible)return;
      if(ms-last>=33){moveNodes(ms/1000);last=ms;}
      raf=requestAnimationFrame(frame);
    }
    function refreshMotion(){
      stopMotion();
      const paused=manualPause||!!reduced?.matches;
      motion.textContent=paused?"▶":"Ⅱ";
      motion.setAttribute("aria-pressed",String(paused));
      motion.title=reduced?.matches?"Motion reduced by device settings":paused?"Resume animations":"Pause animations";
      if(disposed||paused||!visible)return;
      stage.classList.remove("ri-map-paused");
      if(canMove)raf=requestAnimationFrame(frame);
    }
    host.__riMapStop=dispose;
    if(typeof IntersectionObserver==="function"){
      observer=new IntersectionObserver(entries=>{
        if(!stage.isConnected){dispose();return;}
        visible=!!entries[0]?.isIntersecting;refreshMotion();
      },{threshold:.01});
      observer.observe(stage);
    }else{
      visible=true;refreshMotion();
    }
    reduced?.addEventListener?.("change",refreshMotion);
    refreshMotion();
    stage.addEventListener("pointerdown",e=>{
      if(e.button!==0||e.target.closest("button"))return;
      drag={x:e.clientX-tx,y:e.clientY-ty,id:e.pointerId};
      stage.setPointerCapture(e.pointerId);stage.classList.add("ri-map-dragging");
    });
    stage.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId){tx=e.clientX-drag.x;ty=e.clientY-drag.y;apply();}});
    const stop=()=>{drag=null;stage.classList.remove("ri-map-dragging");};
    stage.addEventListener("pointerup",stop);stage.addEventListener("pointercancel",stop);stage.addEventListener("lostpointercapture",stop);

    const legend=el("div","ri-map-legend");
    function entry(cls, label){const item=el("span","ri-map-legend-item"); item.append(el("i","ri-map-legend-mark "+cls),document.createTextNode(label));legend.append(item);}
    if(!m.provider) {
      entry("ri-map-mark-holding","Linked / group wallet");
      entry("ri-map-mark-isolated","No recorded link");
      if(m.edges.some(e=>e.kind==="transfer")) entry("ri-map-mark-transfer","Direct transfer");
      if(m.edges.some(e=>e.kind==="funding")) entry("ri-map-mark-funding","Shared funder");
      if(m.edges.some(e=>e.kind==="cobuy")) entry("ri-map-mark-cobuy","Repeated co-buy");
      if(m.edges.some(e=>e.kind==="other")) entry("ri-map-mark-other","Other recorded link");
    }
    if(m.provider){
      if(m.edges.some(e=>e.kind==="transfer")) entry("ri-map-mark-transfer","Direct transfer");
      if(m.edges.some(e=>e.kind==="funding")) entry("ri-map-mark-funding","Shared funder");
      if(m.edges.some(e=>e.kind==="cobuy")) entry("ri-map-mark-cobuy","Repeated co-buy");
      if(m.edges.some(e=>e.kind==="other")) entry("ri-map-mark-other","Other recorded link");
      const toolbar=el("div","ri-map-toolbar");
      toolbar.append(el("span","ri-map-filter-caption","Supply bands"),filters);
      const body=el("div","ri-map-body");
      body.append(stage,detail);
      const status=el("div","ri-map-link-status");
      const statusText=el("span","",config.evidenceState==="available"?m.edges.length+" recorded links in saved sample":typeof config.loadLinks==="function"&&m.nodes.length>1?"Checking saved wallet links…":"Recorded links unavailable");
      status.append(statusText);
      const loadButton=button("Check links","ri-map-action",()=>void loadLinks());
      async function loadLinks(){
        if(disposed||linkRequest||typeof config.loadLinks!=="function")return;
        const request=new AbortController();linkRequest=request;
        loadButton.disabled=true;statusText.textContent="Checking saved wallet links…";
        try{
          const links=await config.loadLinks(request.signal);
          if(disposed||request.signal.aborted||host.__riMapStop!==dispose)return;
          if(!Array.isArray(links))throw new Error("No saved report");
          // Only endpoints in this provider sample will be drawn by model().
          if(!m.edges.length&&!links.some(e=>e.a!==e.b&&m.byId.has(e.a)&&m.byId.has(e.b))){
            config={...config,evidenceState:"available"};
            statusText.textContent="0 recorded links in saved sample";
            loadButton.textContent="Recheck links";select(m.byId.get(selectedAddress));return;
          }
          mount(host,{...config,focus:selectedAddress,band:activeBand,paused:manualPause,edges:links,evidenceState:"available"});
        }catch{
          if(!disposed&&!request.signal.aborted){statusText.textContent="Saved wallet links unavailable";loadButton.textContent="Retry links";}
        }finally{if(linkRequest===request){linkRequest=null;loadButton.disabled=false;}}
      }
      if(typeof config.loadLinks==="function"&&m.nodes.length>1){
        status.append(loadButton);
        if(config.evidenceState!=="available")void loadLinks();
      }
      card.append(toolbar,body,status);if(m.edges.length)card.append(legend);card.append(el("p","ri-map-foot","Bubble size and color follow reported supply. Lines show recorded relationships, not live transfers or proof of common ownership."));
    }else{
      if(m.nodes.some(n=>n.percentage===null)) entry("ri-map-mark-unknown","Holding unavailable");
      card.append(stage,legend,detail,el("p","ri-map-foot","Sampled records only. Animated links depict recorded relationships, not live transfers. Colors and links do not prove common ownership or bundle membership."));
    }
    const focused=m.byId.get(config.focus) || m.nodes.find(n=>n.connected) || [...m.nodes].sort((a,b)=>(b.percentage??-1)-(a.percentage??-1))[0];
    select(focused); if(m.provider)filter(activeBand); apply();
  }
  const api={mount,model,layout};
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  if(typeof window!=="undefined") window.RI_WALLET_MAP=api;
})();
