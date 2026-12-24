// Project-isolation tests. Synthetic data only. Run: node projects.cjs [app.html]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const url=require('url').pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
const LABEL='0 Test Concession Road';

async function open(b,init){
 const c=await b.newContext();if(init)await c.addInitScript(init.fn,init.arg);
 const p=await c.newPage();p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(url);return p;
}
const value=(p,id)=>p.inputValue('#'+id);
const active=p=>value(p,'projectList');
const switchTo=(p,id)=>p.selectOption('#projectList',id);
const stored=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
const record=async(p,id)=>(await stored(p))['dfs-project:'+id];
async function newParcel(p,name,pin){
 await p.click('#newProject');await p.fill('#project',name);await p.fill('#address',LABEL);if(pin!==undefined)await p.fill('#pin',pin);return active(p);
}
async function transfer(p,date,amount,source){
 await p.evaluate(()=>{document.querySelector('#transfer').closest('details').open=true});
 await p.fill('#when',date);await p.fill('#amount',amount);await p.fill('#instrument',source);await p.click('#transfer button');
}
async function exportJson(p){const [d]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);return JSON.parse(fs.readFileSync(await d.path(),'utf8'))}
const importText=(p,text)=>p.evaluate(t=>importProject(new File([t],'t.json')),text);
const importJson=(p,o)=>importText(p,JSON.stringify(o));

const tests={
 async 'identical street labels stay isolated through save, switch, rename and reload'(b){
  const p=await open(b);
  const a=await newParcel(p,'Parcel A','SYN-A');await p.fill('#land','111000');await p.click('#save');await transfer(p,'2020-01-01','100','SYN A');
  const before=await record(p,a);
  const bId=await newParcel(p,'Parcel B');assert.notEqual(a,bId);
  assert.doesNotMatch(await p.textContent('#history'),/SYN A/);assert.equal(await value(p,'pin'),'');
  await p.fill('#land','222000');await p.click('#save');await transfer(p,'2021-01-01','200','SYN B');
  await p.click('[data-preset=optimistic]');await p.click('#clear');
  assert.equal(await record(p,a),before,'work on B changed A');
  await switchTo(p,a);
  assert.equal(await value(p,'land'),'111000');assert.equal(await value(p,'pin'),'SYN-A');
  assert.equal(await p.evaluate(()=>saved.base.land),111000);assert.match(await p.textContent('#history'),/SYN A/);
  await p.fill('#address','Lot 9, renamed');await p.fill('#municipality','Elsewhere, Ontario');
  assert.equal(await active(p),a);assert.equal(await p.evaluate(()=>saved.base.land),111000);
  assert.match(await p.textContent('#history'),/SYN A/);assert.match(await p.textContent('#history'),new RegExp(LABEL),'old label not shown');
  assert.match(await p.textContent('#comparison'),/\$/);
  await p.reload();
  assert.equal(await active(p),a);assert.equal(await value(p,'address'),'Lot 9, renamed');assert.match(await p.textContent('#history'),/SYN A/);
  await switchTo(p,bId);assert.equal(await value(p,'land'),'222000');assert.match(await p.textContent('#history'),/SYN B/);
  assert.deepEqual(p.errors,[]);
 },
 async 'JSON round trip keeps unknowns and never overwrites an existing project'(b){
  const p=await open(b);
  const a=await newParcel(p,'Parcel A','SYN-A');await p.fill('#sourceRef','synthetic note');await p.click('#save');await transfer(p,'2020-01-01','','');
  const file=await exportJson(p);
  assert.equal(file.project.id,a);assert.equal(file.project.pin,'SYN-A');assert.equal(file.transfers[0].amount,null);
  file.futureField={keep:null};file.inputs.futureInput=null;file.scenarios.base.note='keep';file.transfers[0].registry=null;file.project.lot=null;
  await p.fill('#land','5');const before=await record(p,a);
  await importJson(p,file);const copy=await active(p);
  assert.notEqual(copy,a);assert.equal(await record(p,a),before,'import changed the original');
  assert.match(await p.textContent('#history'),/unknown/i);
  await p.reload();const again=await exportJson(p);
  for(const k of ['futureField','inputs','scenarios','transfers'])assert.deepEqual(again[k],file[k],k);
  assert.deepEqual(again.project,{...file.project,id:copy});
  const other=await open(b);await importJson(other,file);assert.equal(await active(other),a,'free ID should be kept');
  assert.equal(await value(other,'pin'),'SYN-A');assert.deepEqual(p.errors,[]);
 },
 async 'older files and renamed transfers import'(b){
  const p=await open(b);await p.click('#save');const file=await exportJson(p);
  const old={schema:'development-studio/0.5',inputs:file.inputs,scenarios:file.scenarios,transfers:[{site:JSON.stringify([file.inputs.municipality,file.inputs.address]),date:'2020-01-01',amount:1,source:'SYN'}]};
  await importJson(p,old);assert.match(await p.textContent('#status'),/imported/);
 },
 async 'malformed imports change nothing'(b){
  const p=await open(b);await newParcel(p,'Parcel A','SYN-A');await p.click('#save');await transfer(p,'2020-01-01','1','SYN');
  const good=await exportJson(p),before=await stored(p),land=await value(p,'land'),id=await active(p);
  const bad=[x=>x.inputs.units=true,x=>x.scenarios.base.units=[24],x=>x.scenarios.extra=x.inputs,x=>x.transfers={},x=>x.transfers[0].amount='1',
   x=>x.transfers[0].date='2020-13-01',x=>x.project=[],x=>x.project.pin=5,x=>x.schema='other',x=>delete x.inputs];
  for(const change of bad){const x=structuredClone(good);change(x);await p.evaluate(()=>{document.querySelector('#status').textContent=''});await importJson(p,x);assert.match(await p.textContent('#status'),/Import failed/,change.toString())}
  for(const text of ['{','null','[]','"x"']){await p.evaluate(()=>{document.querySelector('#status').textContent=''});await importText(p,text);assert.match(await p.textContent('#status'),/Import failed/,text)}
  await importText(p,'x'.repeat(1024*1024+1));assert.match(await p.textContent('#status'),/1 MB/);
  assert.deepEqual(await stored(p),before);assert.equal(await active(p),id);assert.equal(await value(p,'land'),land);assert.deepEqual(p.errors,[]);
 },
 async 'old browser data migrates once, by parcel, and is left in place'(b){
  const app=await open(b);const base=await app.evaluate(()=>collect());
  const num=o=>({...o,units:24,price:650000,land:Number(o.land)});
  const old=JSON.stringify({base:{...num(base),land:1000},optimistic:{...num(base),address:'Synthetic lot 2',land:2000,note:null},conservative:{units:true}});
  // Seed then reload: reading file:// storage from a start-up script can lose it on reload in headless Chrome.
  const p=await open(b);await p.evaluate(v=>localStorage.setItem('development-studio-v05',v),old);await p.reload();
  assert.equal(await p.textContent('#surplus'),'-$73,000');assert.equal(await p.evaluate(()=>saved.base.land),1000);
  assert.equal(await p.evaluate(()=>saved.optimistic),undefined);
  assert.match(await p.textContent('#status'),/could not be moved/);
  const ids=await p.locator('#projectList option').evaluateAll(o=>o.map(x=>x.value));assert.equal(ids.length,2);
  await switchTo(p,ids.find(i=>i!=='example'));
  assert.equal(await value(p,'address'),'Synthetic lot 2');assert.equal(await p.evaluate(()=>saved.optimistic.land),2000);assert.equal(await p.evaluate(()=>saved.optimistic.note),null);
  await p.click('#clear');await p.reload();
  assert.equal(await p.locator('#projectList option').count(),2);assert.equal(await p.evaluate(()=>Object.keys(saved).length),0,'cleared data came back');
  assert.equal((await stored(p))['development-studio-v05'],old,'old data was modified');assert.deepEqual(p.errors,[]);
 },
 async 'unreadable records are left untouched'(b){
  const p=await open(b,{fn:()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('dfs-project:example','{broken');localStorage.setItem('development-studio-v05','{broken')}},arg:null});
  assert.equal(await p.textContent('#surplus'),'-$73,000');assert.match(await p.textContent('#status'),/could not be read/);
  await p.fill('#land','5');await p.click('#save');
  const s=await stored(p);assert.equal(s['dfs-project:example'],'{broken');assert.equal(s['development-studio-v05'],'{broken');assert.deepEqual(p.errors,[]);
 },
 async 'a stale tab cannot overwrite newer work'(b){
  const p=await open(b);await p.click('#save');const q=await p.context().newPage();await q.goto(url);
  await p.fill('#land','111');const before=await record(p,'example');
  await q.fill('#land','222');assert.equal(await record(q,'example'),before);assert.match(await q.textContent('#status'),/another tab/i);
 },
 async 'blocked storage keeps projects apart in memory and says so'(b){
  for(const fn of [()=>{Storage.prototype.setItem=()=>{throw Error('blocked')}},()=>{Object.defineProperty(window,'localStorage',{get(){throw Error('denied')}})}]){
   const p=await open(b,{fn,arg:null});assert.equal(await p.textContent('#surplus'),'-$73,000');
   const a=await newParcel(p,'Parcel A','SYN-A');await p.fill('#land','111');await p.click('#save');assert.match(await p.textContent('#status'),/unavailable/);
   await newParcel(p,'Parcel B');await p.fill('#land','222');await p.click('#save');
   await switchTo(p,a);assert.equal(await value(p,'land'),'111');assert.equal(await p.evaluate(()=>saved.base.land),111);assert.deepEqual(p.errors,[]);
  }
 },
 async 'default and stress losses; reset keeps the project identity'(b){
  const p=await open(b);assert.equal(await p.textContent('#surplus'),'-$73,000');
  await p.fill('#connections','100000');assert.equal(await p.textContent('#surplus'),'-$188,000');
  await newParcel(p,'Parcel A');await p.fill('#land','1');await p.click('#reset');
  assert.equal(await value(p,'land'),'1399000');assert.equal(await value(p,'address'),LABEL);assert.equal(await value(p,'project'),'Parcel A');
 },
};
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});let failed=0;
 for(const [name,test] of Object.entries(tests)){
  try{await test(b);console.log('ok   '+name)}catch(e){failed++;console.log('FAIL '+name+'\n     '+e.message.split('\n').slice(0,4).join('\n     '))}
  for(const c of b.contexts())await c.close();
 }
 await b.close();console.log(failed?failed+' failed':'PASS');process.exitCode=failed?1:0;
})();
