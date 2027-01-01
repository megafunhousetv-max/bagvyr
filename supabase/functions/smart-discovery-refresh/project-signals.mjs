const parse=v=>{try {const u=new URL(String(v));return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}};
const isX=u=>u&&["x.com","www.x.com","twitter.com","www.twitter.com"].includes(u.hostname.toLowerCase());
const domain=u=>{if(!u)return null;const host=u.hostname.toLowerCase().replace(/^www\./,"");return /^[a-z0-9](?:[a-z0-9.-]{0,250}[a-z0-9])?$/.test(host)&&host.includes(".")&&!/^\d+\.\d+\.\d+\.\d+$/.test(host)?host:null;};
const postTime=(p,now)=>{const explicit=Date.parse(p?.created_at);if(Number.isFinite(explicit)&&explicit<=now)return explicit;const u=parse(p?.url),id=isX(u)&&u.pathname.match(/\/status\/(\d{15,20})(?:\/|$)/)?.[1];if(!id)return null;try{const t=Number((BigInt(id)>>22n)+1288834974657n);return t>1288834974657&&t<=now+60000?t:null;}catch{return null;}};
export function projectSignals(info,ctx,now=Date.now()){
 const recent=ctx&&Date.parse(ctx.updated_at)<=now&&now-Date.parse(ctx.updated_at)<=3*3600e3;
 const p=recent?ctx.payload:null,v=p?.project_verification,xc=recent?ctx.evidence?.x_context:null;
 const webs=Array.isArray(info?.websites)?info.websites:null,social=Array.isArray(info?.socials)?info.socials:null;
 const ws=webs?.map(x=>parse(x?.url)).find(u=>u&&!isX(u))??null;
 const certified=parse(v?.website), linkedSite=parse(p?.links?.find(x=>x.type==="website")?.href);
 const listed=certified??linkedSite??ws;const website=domain(listed);
 const xListed=!!(v?.x?.listedProfile||v?.x?.listedPost||p?.links?.some(x=>isX(parse(x.href)))||social?.some(x=>isX(parse(x.url))||["twitter","x"].includes(x.type)));
 const status=v?.x?.status??null,webStatus=v?.website_status??null,claim=v?.claim?.kind??null;
 const recentTimes=xc?.recent_status==="sampled"&&Array.isArray(xc.posts)?[...new Set(xc.posts.filter(x=>x.kind==="recent_post").map(p=>postTime(p,now)).filter(t=>t!==null&&t>=now-7*864e5&&t<=now))]:null;
 const activeDays=recentTimes===null?null:new Set(recentTimes.map(t=>new Date(t).toISOString().slice(0,10))).size;
 return {website_listed:website?true:webs!==null||claim==="no_site"?false:null,x_listed:xListed?true:social!==null||status==="no_link"?false:null,
 x_ca_match:["bio","pinned","recent"].includes(status)?true:status==="not_found"?false:null,x_check_status:status,
 x_recent_sample_count:recentTimes?.length??null,x_recent_active_days:activeDays,
 web_status:webStatus,web_content:webStatus==="content"?true:null,web_tools_detected:claim==="website_tools"?true:null,web_report_verified:claim==="report"&&v?.claim?.scannerResult===true?true:null,
 claim_kind:claim,domain:website,domain_tld:website?.split(".").at(-1)??null,domain_age_days:null,domain_registration_status:null,
 context_checked_at:recent?ctx.updated_at:null,metadata_source:info?"DEX Screener listings":null};
}
// Domain price is never inferred; registration date from a fixed public RDAP endpoint only.
export async function domainFacts(db,projects,now=Date.now()){
 const hosts=[...new Set(projects.map(p=>p?.domain).filter(Boolean))].slice(0,120),map=new Map();if(!hosts.length)return map;
 const {data,error}=await db.from("ri_sd_domain_facts").select("domain,registered_at,checked_at,status").in("domain",hosts);
 if(error)return map;
 for(const d of data||[])map.set(d.domain,d);
 const due=hosts.filter(h=>/^[a-z0-9-]+\.(com|net)$/.test(h)&&(!map.has(h)||now-Date.parse(map.get(h).checked_at)>(map.get(h).status==="found"?7:1)*864e5)).slice(0,3);
 await Promise.all(due.map(async host=>{
   let row={domain:host,registered_at:null,checked_at:new Date().toISOString(),status:"unavailable"};
   try{
    // Use public Verisign registry endpoints for .com/.net root domains; no arbitrary website fetches or redirects.
    const m=host.match(/^([a-z0-9-]+)\.(com|net)$/);if(m){
     const res=await fetch("https://rdap.verisign.com/"+m[2]+"/v1/domain/"+encodeURIComponent(host),{headers:{accept:"application/rdap+json"},redirect:"error",signal:AbortSignal.timeout(4000)});
     if(res.ok){const x=await res.json(),reg=x.events?.find(e=>e.eventAction==="registration")?.eventDate,t=Date.parse(reg);if(String(x.ldhName||"").toLowerCase()===host&&Number.isFinite(t)&&t<=now){row={...row,registered_at:new Date(t).toISOString(),status:"found"};}}
    }
   }catch{}
   const {error}=await db.from("ri_sd_domain_facts").upsert(row);if(!error)map.set(host,row);
 }));
 return map;
}
export function attachDomain(p,f,now=Date.now()){
 if(!p||!f)return p;
 const t=Date.parse(f.registered_at);return {...p,domain_registration_status:f.status,domain_age_days:f.status==="found"&&Number.isFinite(t)&&t<=now?Math.floor((now-t)/864e5):null};
}
export function socialVector(p){
 p=p||{};const binary=v=>v===true?[1,1]:v===false?[1,0]:[0,0],num=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 return [...binary(p.x_listed),...binary(p.x_ca_match),num(p.x_recent_sample_count)?1:0,num(p.x_recent_sample_count)?Math.min(1,p.x_recent_sample_count/5):0,num(p.x_recent_active_days)?Math.min(1,p.x_recent_active_days/5):0,...binary(p.website_listed),...binary(p.web_content),...binary(p.web_tools_detected),...binary(p.web_report_verified),num(p.domain_age_days)?1:0,num(p.domain_age_days)?Math.log1p(Math.min(10000,p.domain_age_days)/30):0];
}
export const socialLabels=["X listing coverage","X listed","X CA coverage","X CA found","X sampled activity coverage","X recent sampled post count","X active days in sample","Website listing coverage","Website listed","Web content coverage","Web content found","Website tools coverage","Website tools detected","Live report coverage","Live report verified","Domain age coverage","Domain registration age"];

