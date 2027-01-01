const B58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG=/^[1-9A-HJ-NP-Za-km-z]{64,100}$/;
const SOL="So11111111111111111111111111111111111111112";
const QUOTE=new Set([SOL,"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"]);
const PROGRAMS=new Set([
 "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
 "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",
 "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8",
 "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C",
 "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA",
 "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG",
 "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo"
]);
export function parseSwap(t,wallet,signature,now=Date.now(),lookbackMs=60*60e3){
 if(!B58.test(wallet)||!SIG.test(signature)||!t||t.meta?.err!==null||!Number.isInteger(t.blockTime)||t.blockTime*1000<now-lookbackMs||t.blockTime*1000>now+1000)return null;
 const msg=t.transaction?.message,keys=msg?.accountKeys;if(!Array.isArray(keys)||!Array.isArray(t.transaction?.signatures)||t.transaction.signatures[0]!==signature)return null;
 const wi=keys.findIndex(k=>k?.pubkey===wallet&&k.signer===true);if(wi<0)return null;
 // Only a supported DEX instruction plus an explicit swap/buy/sell log, never a simple transfer.
 const instructions=[...(msg.instructions||[]),...(t.meta.innerInstructions||[]).flatMap(x=>x.instructions||[])];
 const program=instructions.map(i=>i.programId).find(p=>PROGRAMS.has(p));
 const logs=t.meta.logMessages||[];
 if(!program||!logs.some(l=>/Program log: Instruction: (?:Buy(?:ExactQuoteIn|ExactSolIn)?|Sell|Swap(?:BaseIn|BaseOut|BaseInput|BaseOutput|V2|2)?|Route(?:WithTokenLedger)?|SharedAccountsRoute(?:WithTokenLedger)?|ExactOutRoute)\b/i.test(l)))return null;
 const delta=new Map();
 for(const [sign,rows] of [[-1,t.meta.preTokenBalances],[1,t.meta.postTokenBalances]]){
   if(!Array.isArray(rows))return null;
   for(const b of rows){if(b.owner!==wallet||!B58.test(b.mint||""))continue;const a=b.uiTokenAmount;if(!a||!/^[0-9]+$/.test(a.amount)||!Number.isInteger(a.decimals)||a.decimals<0||a.decimals>18)return null;const amount=Number(a.amount)/10**a.decimals;if(!Number.isFinite(amount))return null;delta.set(b.mint,(delta.get(b.mint)||0)+sign*amount);}
 }
 const nonquote=[...delta].filter(([m,d])=>!QUOTE.has(m)&&Math.abs(d)>1e-8);
 if(nonquote.length!==1)return null;
 const [mint,change]=nonquote[0];
 const side=change>0?"buy":"sell";
 let quote=[...delta].filter(([m,d])=>QUOTE.has(m)&&Math.abs(d)>1e-8&&Math.sign(d)===-Math.sign(change));
 // For native SOL, remove fee; allow a substantial SOL flow only, as rent may distort tiny swaps.
 const pre=t.meta.preBalances?.[wi],post=t.meta.postBalances?.[wi],fee=wi===0?t.meta.fee:0;
 if(!quote.length&&[pre,post,fee].every(Number.isFinite)){
   const d=(post-pre+fee)/1e9;if(Math.abs(d)>=.02&&Math.sign(d)===-Math.sign(change))quote=[[SOL,d]];
 }
 if(quote.length!==1||mint===SOL)return null;
 const [quote_mint,d]=quote[0];
 return {signature,wallet,mint,side,trade_at:new Date(t.blockTime*1000).toISOString(),token_amount:Math.abs(change),quote_mint,quote_amount:Math.abs(d),source:"Finalized Solana RPC swap",program_id:program};
}

