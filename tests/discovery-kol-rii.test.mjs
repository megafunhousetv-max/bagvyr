import assert from 'node:assert/strict';
import {balances,marketPairs,overlapSignals} from '../supabase/functions/ri-kol-intelligence/deep.mjs';
import {marketBrief} from '../supabase/functions/ri-rii-market-brief/market.mjs';
import {hardGate} from '../supabase/functions/smart-discovery-refresh/agent-model.mjs';
const a='A'.repeat(44),b='B'.repeat(44),c='C'.repeat(44),w='D'.repeat(44),p='E'.repeat(44),sig='A'.repeat(88),sig2='B'.repeat(88);
const now=Date.now(),time=new Date(now-3000).toISOString();
const entry=(mint,amount,decimals=2)=>({account:{data:{parsed:{info:{mint,tokenAmount:{amount:String(amount),decimals}}}}}});
const base={market_cap_usd:20000,bundlers:1,insiders:1,linked:1,score:85,ath_drop:20};
let checked=0;
for(let i=0;i<30;i++){
 const x={...base};const cases=[['market_cap_usd',9999],['market_cap_usd',500001],['bundlers',6.01],['insiders',6.01],['linked',6.01],['score',79],['ath_drop',60.01],['ath_drop',null],['bundlers',null],['linked',null]];
 if(i%3!==0){const [k,v]=cases[i%cases.length];x[k]=v}assert.equal(hardGate(x),i%3===0);checked++;
 const ag=balances([{value:[entry(a,i+1),entry(a,100)]},{value:[entry(b,0),entry(c,1000,3)]}]);assert.equal(ag.holdings.length,2);assert.equal(ag.holdings.find(x=>x.mint===a).raw,String(i+101));assert.equal(ag.holdings.find(x=>x.mint===c).amount,1);
 const own=[{wallet:w,mint:a,side:'buy',signature:sig,trade_at:time}];const peer=[{wallet:p,mint:a,side:i%3===0?'sell':'buy',signature:sig2,trade_at:new Date(now-3000-(i%2===0?100:301)*1000).toISOString()}];assert.equal(overlapSignals(own,peer,new Map([[p,'test']]),now).length,i%3!==0&&i%2===0?1:0);checked++;
 const good={chainId:'solana',baseToken:{address:a,symbol:'TOKEN'},pairAddress:b,marketCap:'15000',liquidity:{usd:2000},volume:{h1:2000},txns:{h1:{buys:20,sells:10}},priceUsd:'0.002'};
 const input={...good,chainId:i%3===0?'ethereum':'solana',marketCap:i%5===0?null:'15000'};
 const r=marketBrief([input],new Set([a])); assert.equal(r.length,i%3===0||i%5===0?0:1);
 assert.equal(marketPairs([good,{...good,priceUsd:'1',liquidity:{usd:100}}],new Set([a])).get(a).price,.002);checked++;
}
console.log(checked+' passed checks across 30 risk filter, 30 KOL balance/timing, 30 market data scenarios');
