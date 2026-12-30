/* RugInspect wallet map — renders existing report data only. */
(() => {
  "use strict";
  const valid = a => typeof a === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
  const finite = n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;
  const short = a => a.slice(0, 5) + "…" + a.slice(-5);
  const list = a => Array.isArray(a) ? a : [];
  const palette = ["#e8b66f", "#84bce8", "#c79eea", "#e79a8f", "#a9c5a1", "#bdaee8"];
  const W = 1000;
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
    if (!provider) {
      for (const e of list(config.edges)) {
        if (!valid(e?.a) || !valid(e?.b) || e.a === e.b) continue;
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
      list(config.groups).forEach((g, i) => {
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
        n.color = provider ? palette[0] : color || (n.groups.length ? "#c79eea" : "#89909c");
        n.connected = !!(n.edges.length || n.groups.length);
      });
    }
    return {nodes, edges, components, byId, clusters: cluster, provider};
  }

  function layout(m) {
    const nodes = m.components.flat(), count = nodes.length;
    const H = Math.max(480, Math.ceil(count / 11) * 86 + 60);
    const cols = Math.max(3, Math.min(12, Math.ceil(Math.sqrt(count * W / H))));
    const rows = Math.max(1, Math.ceil(count / cols));
    const dx = (W - 100) / cols, dy = (H - 84) / rows;
    const max = Math.max(0.01, ...nodes.map(n => n.percentage ?? 0));
    const radiusCap = Math.max(15, Math.min(43, dx * 0.43, dy * 0.43));
    nodes.forEach((n, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const xcol = row % 2 ? cols - 1 - col : col;
      n.r = n.percentage === null ? 13 : 13 + (radiusCap - 13) * Math.sqrt(n.percentage / max);
      n.x = 50 + dx * (xcol + 0.5) + Math.sin(i * 2.4) * Math.min(12, dx * 0.1);
      n.y = 42 + dy * (row + 0.5) + Math.cos(i * 2.4) * Math.min(12, dy * 0.1);
    });
    if (count === 1) { nodes[0].x = W / 2; nodes[0].y = H / 2; }
    // A small bounded relaxation keeps neighbors together without overlapping.
    // Avoid quadratic work on exceptionally large provider lists.
    if (count <= 220) for(let iter=0; iter<85; iter++) {
      for (const e of m.edges) {
        const a = m.byId.get(e.a), b = m.byId.get(e.b);
        const vx=b.x-a.x, vy=b.y-a.y, d=Math.hypot(vx,vy)||1;
        const ideal=a.r+b.r+48;
        const shift=Math.min(9, Math.max(-3, (d-ideal)*0.065));
        a.x+=vx/d*shift; a.y+=vy/d*shift; b.x-=vx/d*shift; b.y-=vy/d*shift;
      }
      for(let i=0;i<count;i++) for(let j=i+1;j<count;j++) {
        const a=nodes[i], b=nodes[j];
        const vx=b.x-a.x, vy=b.y-a.y, d=Math.hypot(vx,vy)||0.001;
        const min=a.r+b.r+17;
        if(d<min) { const push=(min-d)*0.49; a.x-=vx/d*push; a.y-=vy/d*push; b.x+=vx/d*push; b.y+=vy/d*push; }
      }
      for(const n of nodes) {
        n.x=Math.max(n.r+12,Math.min(W-n.r-12,n.x));
        n.y=Math.max(n.r+12,Math.min(H-n.r-12,n.y));
      }
    }
    return H;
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
    const m=model(config), H=layout(m);
    host.replaceChildren();
    const card=el("section","ri-map-card");
    const header=el("div","ri-map-header");
    const heading=el("div");
    heading.append(el("h4","ri-map-title",m.provider?"Bundler map":"Wallet map"),
      el("p","ri-map-sub",m.provider?"Provider-reported wallets · size follows supply held":"Recorded wallet relationships · size follows known supply held"));
    const totals=el("div","ri-map-totals");
    totals.append(el("span","ri-map-count",m.nodes.length+" wallets"));
    if(!m.provider) totals.append(el("span","ri-map-count",m.edges.length+" links"),el("span","ri-map-count",m.clusters+" linked clusters"));
    header.append(heading,totals); card.append(header); host.append(card);
    if(!m.nodes.length) {
      card.append(el("p","ri-map-empty",m.provider?"No bundler wallets returned. This is not proof of zero bundling.":"No wallet data available for this report."));
      return;
    }

    const stage=el("div","ri-map-stage"), world=el("div","ri-map-world");
    stage.style.setProperty("--ri-map-aspect", W+" / "+H);
    world.style.aspectRatio=W+" / "+H;
    world.style.maxWidth="calc(100cqh * "+(W/H)+")";
    world.setAttribute("role","group"); world.setAttribute("aria-label","Wallet network. Select a bubble to see wallet details.");
    const edgeEls=[];
    for(const e of m.edges) {
      const a=m.byId.get(e.a), b=m.byId.get(e.b), line=el("div","ri-map-edge ri-map-edge-"+e.kind);
      const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
      line.style.left=a.x/W*100+"%"; line.style.top=a.y/H*100+"%";
      line.style.width=Math.hypot(b.x-a.x,b.y-a.y)/W*100+"%";
      line.style.transform="rotate("+angle+"deg)";
      line.setAttribute("aria-hidden","true"); world.append(line); edgeEls.push([e,line]);
    }
    const detail=el("div","ri-map-detail"), nodeEls=new Map();
    function select(n) {
      for(const [address,b] of nodeEls) {
        const selected=address===n.address;
        b.classList.toggle("ri-map-selected",selected);
        b.setAttribute("aria-pressed",String(selected));
      }
      for(const [e,line] of edgeEls) line.classList.toggle("ri-map-edge-selected",e.a===n.address||e.b===n.address);
      detail.replaceChildren();
      const info=el("div","ri-map-detail-info");
      info.append(el("span","ri-map-detail-role",n.role),el("strong","ri-map-detail-address",n.address),el("span","ri-map-detail-holding",n.holding));
      if(n.checkedAt) info.append(el("span","ri-map-sub","Snapshot: "+n.checkedAt));
      const note=m.provider?"Provider-reported; individual bundle IDs unavailable.":n.edges.length||n.groups.length?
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
      const explorer=el("a","ri-map-action","Solscan ↗"); explorer.href="https://solscan.io/account/"+n.address;explorer.target="_blank";explorer.rel="noopener noreferrer";actions.append(explorer);
      if(typeof config.onInspect==="function") actions.append(button("View wallet evidence","ri-map-action",()=>config.onInspect(n.address)));
      detail.append(info,actions);
    }
    m.nodes.forEach((n,i)=>{
      const b=button("","ri-map-node"+(n.percentage===null?" ri-map-unknown":"")+(n.connected||m.provider?" ri-map-signal":""),()=>select(n));
      b.style.left=n.x/W*100+"%";b.style.top=n.y/H*100+"%";b.style.width=n.r*2/W*100+"%";
      b.style.setProperty("--ri-map-color",n.color); b.style.setProperty("--ri-map-delay",i%9*0.28+"s");
      b.title=short(n.address)+" · "+n.holding+" · "+n.role;
      b.setAttribute("aria-label",n.role+" "+n.address+", "+n.holding);
      b.setAttribute("aria-pressed","false");
      if(n.percentage!==null && n.r>=26 && n.percentage>=0.01) b.append(el("span","ri-map-node-label",pct(n.percentage)));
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
    controls.append(minus,plus,reset);stage.append(controls);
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
    if(m.provider) entry("ri-map-mark-provider","Reported bundler");
    else {
      entry("ri-map-mark-holding","Linked / group wallet");
      entry("ri-map-mark-isolated","No recorded link");
      if(m.edges.some(e=>e.kind==="transfer")) entry("ri-map-mark-transfer","Direct transfer");
      if(m.edges.some(e=>e.kind==="funding")) entry("ri-map-mark-funding","Shared funder");
      if(m.edges.some(e=>e.kind==="cobuy")) entry("ri-map-mark-cobuy","Repeated co-buy");
      if(m.edges.some(e=>e.kind==="other")) entry("ri-map-mark-other","Other recorded link");
    }
    if(m.nodes.some(n=>n.percentage===null)) entry("ri-map-mark-unknown","Holding unavailable");
    card.append(stage,legend,detail,el("p","ri-map-foot",m.provider?
      "No lines are drawn without relationship evidence. Bubble size compares supplied percentages, not wallet ownership.":
      "Sampled records only. Group colors and links do not prove common ownership or bundle membership. Holding snapshots may differ in time."));
    const focused=m.byId.get(config.focus) || m.nodes.find(n=>n.connected) || [...m.nodes].sort((a,b)=>(b.percentage??-1)-(a.percentage??-1))[0];
    select(focused); apply();
  }
  const api={mount,model,layout};
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  if(typeof window!=="undefined") window.RI_WALLET_MAP=api;
})();
