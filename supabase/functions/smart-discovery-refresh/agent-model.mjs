import { socialVector, socialLabels } from "./project-signals.mjs";
export const MAX_MC=500000, MAX_BUNDLE=6, MAX_INSIDER=6, FEATURES=18;
const valid=(v)=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v));
const n=(v)=>valid(v)?Number(v):null;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export function hardGate(r){
 return n(r.market_cap_usd)!==null&&r.market_cap_usd>=10000&&r.market_cap_usd<=MAX_MC&&n(r.bundlers)!==null&&r.bundlers>=0&&r.bundlers<=MAX_BUNDLE&&["insiders","linked"].every(k=>n(r[k])!==null&&r[k]>=0&&r[k]<=MAX_INSIDER)&&n(r.score)!==null&&r.score>=80&&n(r.ath_drop)!==null&&r.ath_drop>=0&&r.ath_drop<=60;
}
export function researchFeatures(r,now=Date.now()){
 if(n(r.market_cap_usd)===null||r.market_cap_usd<10000||r.market_cap_usd>MAX_MC||!['score','top10','bundlers','insiders','linked','ath_drop','liquidity_usd','volume_24h_usd'].every(k=>n(r[k])!==null&&r[k]>=0)||!Number.isFinite(Date.parse(r.created_at))||!['migrated','bonding','migration_pending'].includes(r.launch?.status))return null;
 const mc=r.market_cap_usd, age=Math.max(0,(now-Date.parse(r.created_at))/864e5),a=r.activity, activityKnown=a&&['buys_1h','sells_1h','volume_1h_usd','price_change_1h'].every(k=>n(a[k])!==null);
 const buys=activityKnown?Number(a.buys_1h):0,sells=activityKnown?Number(a.sells_1h):0;
 return [r.score/100,r.top10/100,r.bundlers/100,r.insiders/100,r.linked/100,r.ath_drop/100,Math.log(mc/10000),Math.log1p(Math.min(100,r.liquidity_usd/mc)),Math.log1p(Math.min(100,r.volume_24h_usd/mc)),Math.log1p(Math.min(1000,age)),r.launch.status==='migrated'?1:r.launch.status==='bonding'?0:.5,
  activityKnown?1:0,activityKnown?Math.log1p(Math.min(100000,buys+sells)):0,activityKnown&&buys+sells>0?sells/(buys+sells):0,activityKnown?Math.log1p(Math.min(100,Number(a.volume_1h_usd)/mc)):0,activityKnown?clamp(Number(a.price_change_1h)/100,-1,5):0,r.category_evidence?1:0,r.category_evidence&&r.category==='Meme / Community'?1:0];
}
export function agentFeatures(r,now=Date.now()){return hardGate(r)?researchFeatures(r,now):null;}
const sigmoid=(z)=>1/(1+Math.exp(-clamp(z,-30,30)));
const validVector=x=>Array.isArray(x)&&x.length===FEATURES&&x.every(v=>typeof v==='number'&&Number.isFinite(v));
const baseLabels=['score','top10','bundler share','insider share','linked share','ATH drawdown','MC','liquidity/MC','volume/MC','age','launch status','activity coverage','1h swaps','1h sell share','1h volume/MC','1h price change','category coverage','meme category'];
const labels=[...baseLabels,...socialLabels],MODEL_FEATURES=labels.length;
function fit(train,val,mean,scale,key){
 const y=r=>key==='up'?Number(r.change>0):Number(r.change<-50), p=train.reduce((s,r)=>s+y(r),0),q=val.reduce((s,r)=>s+y(r),0);
 if(p<10||train.length-p<10||q<4||val.length-q<4)return null;
 const tx=x=>x.map((v,i)=>clamp((v-mean[i])/scale[i],-5,5)),rate=p/train.length,w=[Math.log(rate/(1-rate)),...Array(MODEL_FEATURES).fill(0)],data=train.map(r=>({x:tx(r.x),y:y(r)}));
 for(let step=0;step<220;step++){const g=Array(MODEL_FEATURES+1).fill(0);for(const r of data){const e=sigmoid(w[0]+r.x.reduce((s,v,i)=>s+w[i+1]*v,0))-r.y;g[0]+=e;for(let i=0;i<MODEL_FEATURES;i++)g[i+1]+=e*r.x[i];}for(let i=0;i<w.length;i++)w[i]-=.08*(g[i]/data.length+(i? .12*w[i]:0));}
 let brier=0,base=0;for(const r of val){const t=tx(r.x),p=sigmoid(w[0]+t.reduce((s,v,i)=>s+w[i+1]*v,0));brier+=(p-y(r))**2;base+=(rate-y(r))**2;}
 brier/=val.length;base/=val.length;
 return {weights:w,brier,baseline_brier:base,rate,validated:base-brier>=.005,associations:w.slice(1).map((w,i)=>({feature:labels[i],coefficient:w})).sort((a,b)=>Math.abs(b.coefficient)-Math.abs(a.coefficient)).slice(0,5)};
}
export function trainAgent(rows,now=Date.now()){
 const unique=new Map();
 for(const r of [...rows].sort((a,b)=>Number(b.validation_eligible!==false)-Number(a.validation_eligible!==false)||Date.parse(a.announced_at)-Date.parse(b.announced_at))){
  const t=Date.parse(r.announced_at),h=Date.parse(r.outcome_at),change=n(r.price_change_pct);
  if(unique.has(r.contract)||r.outcome_status!=='measured'||!validVector(r.features)||!Number.isFinite(t)||!Number.isFinite(h)||h>now||h-t<864e5||h-t>26*3600e3||change===null||change< -100)continue;
  unique.set(r.contract,{x:[...r.features,...socialVector(r.entry_snapshot?.project_signals)],change,t,h,eligible:r.validation_eligible!==false});
 }
 const examples=[...unique.values()].sort((a,b)=>a.t-b.t),eligible=examples.filter(r=>r.eligible),cut=Math.floor(eligible.length*.75),test=eligible.slice(cut),testStart=test[0]?.t??0;
 // Purge training samples whose horizon overlaps the validation entry period (no future leakage).
 const train=examples.filter(r=>r.t<testStart&&r.h<testStart);
 const base={version:3,status:'collecting',samples:examples.length,research_samples:examples.filter(r=>!r.eligible).length,eligible_samples:eligible.length,train_samples:train.length,validation_samples:test.length,target:'24h USD token price return and loss greater than 50%',trained_at:new Date(now).toISOString()};
 if(train.length<60||test.length<20||new Set(train.map(r=>new Date(r.t).toISOString().slice(0,10))).size<3)return base;
 const mean=Array.from({length:MODEL_FEATURES},(_,i)=>train.reduce((s,r)=>s+r.x[i],0)/train.length),scale=mean.map((v,i)=>Math.max(.0001,Math.sqrt(train.reduce((s,r)=>s+(r.x[i]-v)**2,0)/train.length)));
 const up=fit(train,test,mean,scale,'up'),severe=fit(train,test,mean,scale,'severe');
 if(!up||!severe)return {...base,status:'collecting_balanced_sample'};
 if(!up.validated||!severe.validated)return {...base,status:'validation_not_better',metrics:{up_brier:up.brier,up_baseline:up.baseline_brier,severe_brier:severe.brier,severe_baseline:severe.baseline_brier}};
 return {...base,status:'active',mean,scale,up,severe,metrics:{up_brier:up.brier,up_baseline:up.baseline_brier,severe_brier:severe.brier,severe_baseline:severe.baseline_brier}};
}
export function rankAgent(r,model,now=Date.now()){
 if(model?.status!=='active'||model.version!==3||!Array.isArray(model.mean)||model.mean.length!==MODEL_FEATURES||!Array.isArray(model.scale)||model.scale.length!==MODEL_FEATURES||!Array.isArray(model.up?.weights)||model.up.weights.length!==MODEL_FEATURES+1||!Array.isArray(model.severe?.weights)||model.severe.weights.length!==MODEL_FEATURES+1)return null;
 const basic=agentFeatures(r,now);if(!basic)return null;const x=[...basic,...socialVector(r.project_signals)];
 const p=weights=>sigmoid(x.reduce((s,v,i)=>s+weights[i+1]*clamp((v-model.mean[i])/Math.max(.0001,model.scale[i]),-5,5),weights[0]));
 const up=p(model.up.weights),loss=p(model.severe.weights);return Number.isFinite(up)&&Number.isFinite(loss)?Math.max(0,up*(1-loss)):null;
}

