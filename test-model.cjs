'use strict';
const assert=require('node:assert/strict'),M=require('./model.js');
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
let count=0;const test=(label,fn)=>{fn();count++;console.log('PASS',label);};
test('calibration delivers lifetime fund IRR across regimes, targets and call rates',()=>{
 for(const regime of [0,50,100])for(const irr of [-10,0,12,30])for(const callRate of [10,29,60]){const p={...M.defaults,regime,irr,callRate},g=M.calibrate(p);close(M.npv(M.fullFund(p,g),irr/100),0,1e-7);close(M.irr(M.fullFund(p,g)),irr/100,1e-7);}
});
test('identical overlays produce identical deterministic and stochastic paths',()=>{const p={...M.defaults,shockIRR:0,shockEquity:0,shockBond:0,shockDist:100};assert.deepEqual(M.simulate(p),M.simulate(p,true));assert.deepEqual(M.monteCarlo(p),M.monteCarlo(p,false));});
test('NAV, liquid assets, commitment balances and investment gains reconcile',()=>{
 for(const cfg of [{},{shockDist:0,shockIRR:-15},{years:30,pace:100,target:60},{assets:10,peNAV:65,unfunded:30,contributions:0,benefits:8,pause:0}]){
 const p={...M.defaults,...cfg},s=M.simulate(p,true).series;
 for(let t=1;t<s.length;t++){const a=s[t-1],b=s[t];if(b.stopped)continue;
 close(b.assets,b.liquid+b.nav);close(b.unfunded,a.unfunded+b.commit-b.calls);
 close(b.nav,a.nav+b.gainPE+b.calls-b.distributions-b.soldNAV);
 close(b.liquid,a.liquid+b.publicGain+b.distributions-b.calls+b.contributions-b.benefits+b.saleProceeds+b.unpaid);
 close(b.assets,a.assets+b.publicGain+b.gainPE-b.haircutLoss+b.contributions-b.benefits+b.unpaid);
 close(b.liability,Math.max(0,a.liability*(1+p.liabilityGrowth/100)-b.benefits));
 assert.ok(b.assets>=-1e-8&&b.nav>=-1e-8&&b.unfunded>=-1e-8&&b.liquid>=-1e-8);
 }
 }
});
test('commitments fully called by age six, distributions fully liquidate age fifteen',()=>{const p=M.defaults;let v={age:0,n:0,u:1},calls=0;for(let y=1;y<=15;y++){v=M.nextFund(v,M.calibrate(p),p);calls+=v.call;if(y===6)close(v.u,0);}close(calls,1);close(v.n,0);});
test('zero PE has no PE flows and exactly matches liquid weighted return without shocks',()=>{const p={...M.defaults,peNAV:0,unfunded:0,target:0},s=M.simulate(p);close(s.annualReturn,(p.equity*p.equityReturn+(100-p.equity)*p.bondReturn)/10000);close(s.cumC,0);close(s.cumD,0);assert.equal(s.peIRR,null);});
test('no net benefit drain reports liquidity cover as N/A',()=>{assert.equal(M.simulate({...M.defaults,contributions:8}).minCover,null);});
test('cash failure stops activity and preserves remaining unfunded obligations',()=>{const p={...M.defaults,years:30,peNAV:70,unfunded:35,benefits:12,contributions:0,haircut:70,pause:0,shockDist:0,shockEquity:-60,shockIRR:-30};const s=M.simulate(p,true);assert.ok(s.insolvent&&s.unpaid>0);close(s.end.assets,0);close(s.annualReturn,-1);let failed=false;for(const row of s.series){if(failed){assert.ok(row.stopped);close(row.calls,0);close(row.contributions,0);}if(row.unpaid>0)failed=true;}});
test('same seed is reproducible; different seed changes Monte Carlo',()=>{const p={...M.defaults,paths:100};assert.deepEqual(M.monteCarlo(p),M.monteCarlo(p));assert.notDeepEqual(M.monteCarlo(p).bands,M.monteCarlo({...p,seed:43}).bands);});
test('risk is zero with all random volatility and shock overlays disabled for zero PE',()=>{const p={...M.defaults,peNAV:0,unfunded:0,target:0,equityVol:0,bondVol:0,peVol:0,paths:100,shockIRR:0,shockEquity:0,shockBond:0,shockDist:100};const mc=M.monteCarlo(p);close(mc.bands.at(-1).p05,mc.bands.at(-1).p95);});
console.log(`${count} model checks passed.`);
