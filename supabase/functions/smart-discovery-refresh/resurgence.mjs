const n=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
export function isResurgence(c,now=Date.now()){
 const age=Date.parse(c.created_at),m=c.market;
 if(!Number.isFinite(age)||age>now-7*864e5||m?.source!=="DEX Screener")return false;
 const v=n(m.volume_1h),day=n(m.volume),buys=n(m.buys_1h),sells=n(m.sells_1h);
 if([v,day,buys,sells].some(x=>x===null)||v<1000||day<2000||day<v||buys+sells<25)return false;
 const previousAverage=(day-v)/23;
 return v>=Math.max(1000,previousAverage*2.5);
}
export function candidatePool(ranked,now,limit=240){
 const old=ranked.filter(c=>c.sources.some(s=>s==="RugInspect older archive"||s==="RugInspect older catalog"));
 const choose=(list,n)=>{if(!list.length)return [];const offset=Math.floor(now/120000)*n%list.length;return [...list.slice(offset),...list.slice(0,offset)].slice(0,n);};
 const reserved=choose(old,40),reservedSet=new Set(reserved.map(c=>c.contract));
 const front=ranked.filter(c=>!reservedSet.has(c.contract)).slice(0,Math.max(0,limit-80));
 const picked=new Set([...front,...reserved].map(c=>c.contract));
 const remainder=ranked.filter(c=>!picked.has(c.contract));
 return [...front,...reserved,...choose(remainder,Math.max(0,limit-front.length-reserved.length))].slice(0,limit);
}

