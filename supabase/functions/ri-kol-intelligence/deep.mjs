const B58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG=/^[1-9A-HJ-NP-Za-km-z]{64,100}$/;
const SOL="So11111111111111111111111111111111111111112";
const validNum=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
export function balances(results){
 const out=new Map();let malformed=0;
 for(const response of results){if(!Array.isArray(response?.value))continue;
 for(const entry of response.value){const x=entry?.account?.data?.parsed?.info,a=x?.tokenAmount;
  if(!B58.test(x?.mint||'')||!/^\d+$/.test(a?.amount||'')||!Number.isInteger(a?.decimals)||a.decimals<0||a.decimals>18){malformed++;continue;}
  const old=out.get(x.mint);if(old&&old.decimals!==a.decimals){malformed++;continue;}
  out.set(x.mint,{raw:(old?.raw??0n)+BigInt(a.amount),decimals:a.decimals});
 }}
 return {holdings:[...out].filter(([mint,x])=>x.raw>0n&&mint!==SOL).map(([mint,x])=>({mint,amount:Number(x.raw)/10**x.decimals,raw:x.raw.toString(),decimals:x.decimals})),malformed};
}
export function marketPairs(pairs,mints){
 const best=new Map();
 for(const p of Array.isArray(pairs)?pairs:[]){const mint=p.baseToken?.address,l=validNum(p.liquidity?.usd),price=validNum(p.priceUsd);
  if(p.chainId!=='solana'||!mints.has(mint)||l===null||price===null||price<=0)continue;
  if(!best.has(mint)||l>best.get(mint).liquidity)best.set(mint,{symbol:String(p.baseToken.symbol||'').slice(0,30),name:String(p.baseToken.name||'').slice(0,75),price,liquidity:l});
 }return best;
}
export function overlapSignals(own,peers,allowed,now=Date.now()){
 const recent=t=>t?.side==='buy'&&B58.test(t.mint||'')&&SIG.test(t.signature||'')&&Number.isFinite(Date.parse(t.trade_at))&&Date.parse(t.trade_at)<=now&&Date.parse(t.trade_at)>=now-864e5;
 const signals=new Map();
 for(const a of own.filter(recent)){for(const b of peers.filter(recent)){if(a.wallet===b.wallet||a.mint!==b.mint||!allowed.has(b.wallet)||a.signature===b.signature)continue;
 const seconds=Math.abs(Date.parse(a.trade_at)-Date.parse(b.trade_at))/1000;if(seconds>300)continue;
 const key=a.mint+':'+b.wallet,old=signals.get(key);if(!old||seconds<old.seconds)signals.set(key,{mint:a.mint,peer_wallet:b.wallet,peer_handle:allowed.get(b.wallet),own_signature:a.signature,peer_signature:b.signature,own_at:a.trade_at,peer_at:b.trade_at,seconds});
 }}return [...signals.values()].sort((a,b)=>a.seconds-b.seconds).slice(0,12);
}
