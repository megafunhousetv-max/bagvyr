const CA=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const n=x=>x!==null&&x!==undefined&&String(x).trim()!==''&&Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null;
export function marketBrief(pairs,candidates){
 const best=new Map();
 for(const p of Array.isArray(pairs)?pairs:[]){const ca=p.baseToken?.address,l=n(p.liquidity?.usd),v=n(p.volume?.h1),mc=n(p.marketCap),buy=n(p.txns?.h1?.buys),sell=n(p.txns?.h1?.sells);
  if(p.chainId!=='solana'||!CA.test(ca||'')||!candidates.has(ca)||l===null||l<1000||v===null||mc===null||buy===null||sell===null)continue;
  const symbol=String(p.baseToken?.symbol||'').replace(/[^a-zA-Z0-9._-]/g,'').slice(0,18)||ca.slice(0,6);
  const old=best.get(ca);
  if(!old||l>old.liquidity)best.set(ca,{ca,symbol,mc,liquidity:l,volume_1h:v,buys_1h:buy,sells_1h:sell,change_1h:p.priceChange?.h1!==null&&p.priceChange?.h1!==undefined&&String(p.priceChange.h1).trim()!==''&&Number.isFinite(Number(p.priceChange.h1))?Number(p.priceChange.h1):null, pair:CA.test(p.pairAddress||'')?p.pairAddress:null});
 }
 return [...best.values()].sort((a,b)=>(b.buys_1h+b.sells_1h)-(a.buys_1h+a.sells_1h)||b.volume_1h-a.volume_1h).slice(0,5);
}
