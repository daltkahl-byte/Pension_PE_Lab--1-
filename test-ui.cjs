/* Runs the real UI code against a minimal DOM harness. No layout engine involved. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const M=require('./model.js'),html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),ids=new Map(),downloads=[],errors=[],storage=new Map();
class Element{
 constructor(id='',data={}){this.id=id;this.dataset=data;this.value='';this.type='';this.checked=false;this.hidden=false;this.clientWidth=650;this.events={};this.attrs={};this._html='';this.textContent='';this.classes=new Set();this.classList={toggle:(k,v)=>{if(v)this.classes.add(k);else this.classes.delete(k);}};}
 set innerHTML(v){this._html=v;register(v);}get innerHTML(){return this._html;}
 addEventListener(n,fn){this.events[n]=fn;}setAttribute(k,v){this.attrs[k]=v;}
 insertAdjacentHTML(_,v){this._html+=v;}
 closest(selector){if(selector==='button[data-target]')return this;return {querySelector:()=>({textContent:'Model chart'})};}
 click(){if(this.download)downloads.push({name:this.download,url:this.href});if(this.onclick)this.onclick({target:this});}
}
function register(s){for(const match of s.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)){const tag=match[0],id=match[1];if(ids.has(id))continue;const el=new Element(id);el.type=tag.match(/type="([^"]+)"/)?.[1]||'';el.value=tag.match(/value="([^"]+)"/)?.[1]||'';el.dataset.key=tag.match(/data-key="([^"]+)"/)?.[1];el.checked=tag.includes('checked');ids.set(id,el);}}
register(html);ids.get('heatMetric').value='funded';
const tabs=['overview','allocation','liquidity','evidence'].map(tab=>new Element('',{tab}));const tabsEl=new Element(),objects=new Map();let objectId=0;
const document={querySelector:s=>{if(s==='.tabs')return tabsEl;if(s.startsWith('#')){const el=ids.get(s.slice(1));if(!el)throw new Error('Missing DOM id '+s);return el;}throw new Error('Unsupported selector '+s);},querySelectorAll:s=>s==='.view'?tabs.map(t=>ids.get(t.dataset.tab)):s==='.tabs button'?tabs:[],createElement:()=>new Element()};
const ctx={document,console,performance,Blob,URL:{createObjectURL:blob=>{const key='blob:test'+(++objectId);objects.set(key,blob);return key;},revokeObjectURL:()=>{}},setTimeout,clearTimeout,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},window:{PELab:M,addEventListener:()=>{},alert:m=>errors.push(m)}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'app.js'),'utf8'),ctx,{filename:'app.js'});
const dash=ctx.window.PEDashboard,delay=()=>new Promise(r=>setTimeout(r,170));
(async()=>{
 assert.ok(ids.get('metrics').innerHTML.includes('Annualized plan return'));assert.ok(Number.isFinite(dash.results.stress.end.funded));
 for(const btn of tabs){tabsEl.onclick({target:btn});assert.equal(ids.get(btn.dataset.tab).hidden,false);}
 assert.ok(ids.get('sourceTable').innerHTML.includes('H1 26'));assert.ok(ids.get('heatmap').innerHTML.includes('data-target="20"'));assert.ok(!ids.get('heatmap').innerHTML.includes('NaN'));
 const range=ids.get('range-irr');range.value='15';ids.get('controls').events.input({target:range});await delay();assert.equal(dash.assumptions.irr,15);assert.equal(ids.get('num-irr').value,15);
 const number=ids.get('num-target');number.value='30';ids.get('controls').events.input({target:number});await delay();assert.equal(dash.assumptions.target,30);
 ids.get('preset').value='none';ids.get('preset').events.change({target:ids.get('preset')});await delay();assert.equal(dash.assumptions.shockIRR,0);assert.equal(dash.results.base.end.funded,dash.results.stress.end.funded);
 ids.get('heatmap').onclick({target:new Element('',{target:'40',irr:'20'})});await delay();assert.equal(dash.assumptions.target,40);assert.equal(dash.assumptions.irr,20);
 for(const value of ['return','liquidity','share','funded']){ids.get('heatMetric').value=value;ids.get('heatMetric').onchange();assert.ok(!ids.get('heatmap').innerHTML.includes('NaN'));}
 ids.get('exportScenario').onclick();const save=JSON.parse(await objects.get(downloads.at(-1).url).text());assert.equal(save.assumptions.irr,20);assert.equal(save.version,1);
 const invalid={version:1,assumptions:{...save.assumptions,irr:999}};assert.throws(()=>dash.validateScenario(invalid));
 ids.get('reset').onclick();await delay();assert.equal(dash.assumptions.irr,12);assert.deepEqual([...M.presets.reset],[dash.assumptions.shockIRR,dash.assumptions.shockEquity,dash.assumptions.shockBond,dash.assumptions.shockDist,dash.assumptions.shockStart,dash.assumptions.shockDuration]);
 const fileInput=ids.get('importScenario');fileInput.files=[{size:100,text:async()=>JSON.stringify(save)}];await fileInput.onchange({target:fileInput});assert.equal(dash.assumptions.irr,20);assert.equal(dash.assumptions.target,40);
 ids.get('exportCSV').onclick();const csv=await objects.get(downloads.at(-1).url).text();assert.equal(csv.trim().split('\n').length,1+3*(dash.assumptions.years+1));assert.ok(csv.includes('secondary_proceeds_bn'));assert.ok(!csv.includes('NaN'));
 // Sliders allow closed-plan edge cases; charts must not produce invalid SVG.
 for(const [key,value] of [['benefits','12'],['contributions','12'],['years','30']]){const el=ids.get('range-'+key);el.value=value;ids.get('controls').events.input({target:el});}await delay();
 for(const btn of tabs){tabsEl.onclick({target:btn});}
 for(const [id,el] of ids)if(id.endsWith('Chart'))assert.ok(!/NaN|Infinity/.test(el.innerHTML),id+' contains invalid SVG coordinates');
 assert.equal(errors.length,0);console.log('PASS UI: all tabs, source tables, sliders, exact values, presets, heatmap metrics/cells, scenario round trip, validation, CSV export and zero-liability edge case.');
})().catch(e=>{console.error(e);process.exitCode=1;});
