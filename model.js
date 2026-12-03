/* Pension PE Lab — all amounts in USD billions; annual, end-of-year flows. */
(function(root){
'use strict';
const HIST=[4.2,8.3,11.3,16.1,20.8,24.4,24.4,24.8,30.5,34.3];
const RECENT=[3.8,5.2,5.4,6.9,9.4,12.9,15.7,18.3,19.1,22.5];
const defaults={assets:25,funded:72,years:10,benefits:6,contributions:3.5,benefitGrowth:2,contributionGrowth:2,liabilityGrowth:4,peNAV:12,unfunded:4,target:20,pace:50,irr:12,regime:100,callRate:29,equity:60,equityReturn:7,bondReturn:4.5,equityVol:16,peBeta:.5,peVol:6,bondVol:5,reserve:3,haircut:25,pause:1,shockIRR:-6,shockEquity:-10,shockBond:-5,shockDist:65,shockStart:1,shockDuration:3,seed:42,paths:400};
const presets={none:[0,0,0,100,1,2],drought:[-2,0,0,50,1,5],recession:[-12,-30,-3,40,1,2],reset:[-6,-10,-5,65,1,3],rebound:[3,8,0,140,1,3]};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rate(age,regime){const k=clamp(age-1,0,9);return (HIST[k]*(1-regime/100)+RECENT[k]*regime/100)/100;}
function nextFund(v,g,p,m=1){
 const age=v.age+1;
 // All remaining uncalled capital is called in year six; no silent cancellation.
 const call=age>=6?v.u:v.u*p.callRate/100;
 // Stylized J-curve: early-fund net returns lag mature-fund returns.
 const drag=[.08,.06,.04,.02][age-1]||0;
 const before=Math.max(0,v.n*(1+Math.max(-.99,g-drag))+call);
 const dist=age>=15?before:Math.min(before,v.n*rate(age,p.regime)*m);
 return {age,n:before-dist,u:Math.max(0,v.u-call),call,dist,gain:before-v.n-call};
}
function fullFund(p,g){let v={age:0,n:0,u:1};const flows=[0];for(let y=1;y<=15;y++){v=nextFund(v,g,p);flows.push(v.dist-v.call);}return flows;}
function npv(flows,r){return flows.reduce((s,c,t)=>s+c/Math.pow(1+r,t),0);}
const growthCache=new Map();
function calibrate(p,target=p.irr){const key=[target,p.regime,p.callRate].join('|');if(growthCache.has(key))return growthCache.get(key);
 let lo=-.95,hi=2;for(let i=0;i<65;i++){const g=(lo+hi)/2;if(npv(fullFund(p,g),target/100)>0)hi=g;else lo=g;}
 const g=(lo+hi)/2;growthCache.set(key,g);return g;}
function irr(flows){
 if(!flows.some(v=>v<0)||!flows.some(v=>v>0))return null;
 // Scan log(1+r) to detect multiple roots rather than quietly select one.
 const roots=[];let a=-9,fa=npv(flows,Math.exp(a)-1);
 for(let j=1;j<=250;j++){let b=-9+12*j/250,fb=npv(flows,Math.exp(b)-1);
 if(fa*fb<0){let l=a,h=b;for(let k=0;k<60;k++){const m=(l+h)/2,fm=npv(flows,Math.exp(m)-1);if(npv(flows,Math.exp(l)-1)*fm<=0)h=m;else l=m;}const r=Math.exp((l+h)/2)-1;if(!roots.some(x=>Math.abs(x-r)<1e-6))roots.push(r);}
 a=b;fa=fb;}return roots.length===1?roots[0]:null;
}
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
function normal(r){return Math.sqrt(-2*Math.log(Math.max(1e-12,r())))*Math.cos(2*Math.PI*r());}
function simulate(p,stress=false,draws=null,details=true){
 const initialNAV=p.assets*p.peNAV/100,initialU=p.assets*p.unfunded/100;
 let funds=[2,4,6,8].map((age,i)=>({age,n:initialNAV*[.1,.25,.35,.30][i],u:initialU*[.6,.4,0,0][i]}));
 let liquid=p.assets-initialNAV,liability=p.assets/(p.funded/100),assets=p.assets,wealth=1,cumD=0,cumC=0,minCover=Infinity,peak=p.peNAV/100,breach=false,insolvent=false,unpaid=0,totalSales=0,totalLoss=0;
 const g0=calibrate(p),gs=calibrate(p,clamp(p.irr+p.shockIRR,-50,40));
 const series=[{year:0,assets,liability,liquid,nav:initialNAV,unfunded:initialU,funded:assets/liability,share:initialNAV/assets,commit:0,calls:0,distributions:0,netPE:0,benefits:0,contributions:0,return:0,soldNAV:0,saleProceeds:0,haircutLoss:0,unpaid:0,cover:null}],peFlows=[-initialNAV];
 for(let t=1;t<=p.years;t++){
 if(insolvent){
  const last=series.at(-1),scheduledBenefit=p.assets*p.benefits/100*Math.pow(1+p.benefitGrowth/100,t-1);
  liability=Math.max(0,liability*(1+p.liabilityGrowth/100)-scheduledBenefit);
  series.push({...last,year:t,assets:0,liquid:0,nav:0,liability,funded:0,share:0,commit:0,calls:0,distributions:0,netPE:0,benefits:0,contributions:0,return:0,soldNAV:0,saleProceeds:0,haircutLoss:0,unpaid:0,cover:0,publicGain:0,gainPE:0,stopped:true});
  peFlows.push(0);continue;
 }
 const opening=assets,on=stress&&t>=p.shockStart&&t<p.shockStart+p.shockDuration;
 const z=draws?draws[t-1]:[0,0,0,0];
 const e=clamp(p.equityReturn/100+p.equityVol/100*z[0]+(on?p.shockEquity/100:0),-.99,3);
 const b=clamp(p.bondReturn/100+p.bondVol/100*z[1]+(on?p.shockBond/100:0),-.99,2);
 const g=clamp((on?gs:g0)+p.peBeta*p.equityVol/100*z[0]+p.peVol/100*z[2],-.99,3);
 const dm=clamp((on?p.shockDist/100:1)*Math.exp(.25*z[0]+.10*z[3]-(draws?.03625:0)),0,3);
 const benefit=p.assets*p.benefits/100*Math.pow(1+p.benefitGrowth/100,t-1);
 const contribution=p.assets*p.contributions/100*Math.pow(1+p.contributionGrowth/100,t-1);
 const netOut=Math.max(0,benefit-contribution);
 const nav0=funds.reduce((s,v)=>s+v.n,0),u0=funds.reduce((s,v)=>s+v.u,0);
 const paused=p.pause&&liquid<p.reserve*netOut;
 const commit=insolvent||paused?0:Math.max(0,(p.target/100*assets-nav0-u0)*p.pace/100);
 if(commit>0)funds.push({age:0,n:0,u:commit});
 let calls=0,distributions=0,gainPE=0;
 funds=funds.map(v=>{const w=nextFund(v,g,p,dm);calls+=w.call;distributions+=w.dist;gainPE+=w.gain;return w;});
 let nav=funds.reduce((s,v)=>s+v.n,0),unfunded=funds.reduce((s,v)=>s+v.u,0);
 const publicGain=liquid*(p.equity/100*e+(1-p.equity/100)*b);
 liquid+=publicGain+distributions-calls+contribution-benefit;
 let soldNAV=0,saleProceeds=0,haircutLoss=0,shortfall=0;
 // Liquidate at a haircut only when cash is exhausted, not at the warning floor.
 if(liquid<0){soldNAV=Math.min(nav,-liquid/(1-p.haircut/100));saleProceeds=soldNAV*(1-p.haircut/100);haircutLoss=soldNAV-saleProceeds;
 const fraction=nav>0?1-soldNAV/nav:0;funds.forEach(v=>v.n*=fraction);nav-=soldNAV;liquid+=saleProceeds;
 if(liquid< -1e-9){shortfall=-liquid;unpaid+=shortfall;liquid=0;insolvent=true;}}
 // Report unpaid cash obligations separately. Sold NAV leaves unfunded obligations intact.
 liability=Math.max(0,liability*(1+p.liabilityGrowth/100)-benefit);
 assets=liquid+nav;
 const ret=opening>1e-10?(publicGain+gainPE-haircutLoss)/opening:0;
 wealth*=Math.max(0,1+ret);if(insolvent)wealth=0;cumC+=calls;cumD+=distributions;totalSales+=soldNAV;totalLoss+=haircutLoss;
 const cover=netOut>0?liquid/netOut:null;
 if(cover!==null)minCover=Math.min(minCover,cover);
 if(cover!==null&&cover<p.reserve)breach=true;
 const share=assets>1e-10?nav/assets:0;peak=Math.max(peak,share);
 peFlows.push(distributions-calls+saleProceeds);
 series.push({year:t,assets,liability,liquid,nav,unfunded,funded:liability>0?assets/liability:Infinity,share,commit,calls,distributions,netPE:distributions-calls,benefits:benefit,contributions:contribution,return:ret,soldNAV,saleProceeds,haircutLoss,unpaid:shortfall,cover,paused:!!paused,publicGain,gainPE});
 }
 peFlows[peFlows.length-1]+=series.at(-1).nav;
 return {series,annualReturn:Math.pow(wealth,1/p.years)-1,peIRR:details?irr(peFlows):null,cumD,cumC,minCover:Number.isFinite(minCover)?minCover:null,peak,breach,insolvent,unpaid,totalSales,totalLoss,end:series.at(-1),calibratedGrowth:g0,peFlows};
}
function quantile(values,q){const a=[...values].sort((a,b)=>a-b),i=(a.length-1)*q,l=Math.floor(i);if(i===l||a[l]===a[Math.ceil(i)])return a[l];return a[Math.ceil(i)]===Infinity?Infinity:a[l]+(a[Math.ceil(i)]-a[l])*(i-l);}
function monteCarlo(p,stress=true){const r=rng(p.seed),paths=[];for(let k=0;k<p.paths;k++){const d=Array.from({length:p.years},()=>Array.from({length:4},()=>normal(r)));paths.push(simulate(p,stress,d,false));}
 const bands=Array.from({length:p.years+1},(_,t)=>({year:t,p05:quantile(paths.map(x=>x.series[t].funded),.05),p25:quantile(paths.map(x=>x.series[t].funded),.25),p50:quantile(paths.map(x=>x.series[t].funded),.5),p75:quantile(paths.map(x=>x.series[t].funded),.75),p95:quantile(paths.map(x=>x.series[t].funded),.95)}));
 return {bands,belowStart:paths.filter(x=>x.end.funded<p.funded/100).length/p.paths,belowFull:paths.filter(x=>x.end.funded<1).length/p.paths,breach:paths.filter(x=>x.breach).length/p.paths,insolvent:paths.filter(x=>x.insolvent).length/p.paths,returns:paths.map(x=>x.annualReturn)};
}
const api={HIST,RECENT,defaults,presets,rate,nextFund,fullFund,calibrate,npv,irr,simulate,monteCarlo,quantile};root.PELab=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
