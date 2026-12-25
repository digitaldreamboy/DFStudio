// Work list, site overview and subcontractor quotes. Synthetic data only. Run: node business.cjs [app.html]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const url=require('url').pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
async function open(b){const p=await(await b.newContext()).newPage();p.setDefaultTimeout(4000);p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);return p}
async function site(p,name){await p.click('#newProject');await p.fill('#project',name);await p.fill('#address','0 Test Road');return p.inputValue('#projectList')}
async function task(p,text,due='',who=''){await p.fill('#taskText',text);await p.fill('#taskDue',due);await p.fill('#taskWho',who);await p.click('#taskForm button[type=submit]')}
async function quote(p,q){for(const [k,v] of Object.entries(q)){const l=p.locator('#'+k);(await l.evaluate(e=>e.tagName))==='SELECT'?await l.selectOption(v):await l.fill(v)}await p.click('#quoteForm button[type=submit]')}
const text=(p,id)=>p.textContent('#'+id);
async function exportJson(p){const [d]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);return JSON.parse(fs.readFileSync(await d.path(),'utf8'))}
const importJson=(p,o)=>p.evaluate(t=>importProject(new File([t],'t.json')),JSON.stringify(o));

const tests={
 async 'work list combines every site, soonest first, and survives reload'(b){
  const p=await open(b);await site(p,'Site A');await task(p,'Undated job');await task(p,'Late job',day(-1),'Test Excavating');
  await site(p,'Site B');await task(p,'Soon job',day(2));
  await p.reload();const items=await p.locator('#workList li').allTextContents();
  assert.equal(items.length,3);assert.match(items[0],/Late job/);assert.match(items[0],/Overdue/);assert.match(items[0],/Site A/);assert.match(items[0],/Test Excavating/);
  assert.match(items[1],/Soon job.*Site B/s);assert.match(items[2],/Undated job/);assert.deepEqual(p.errors,[]);
 },
 async 'finishing a job on another site changes only that site'(b){
  const p=await open(b);const a=await site(p,'Site A');await task(p,'Job A');const c=await site(p,'Site B');await task(p,'Job B');
  const raw=id=>p.evaluate(i=>localStorage.getItem('dfs-project:'+i),id),before=await raw(c);
  await p.locator('#workList li',{hasText:'Job A'}).locator('input').click();
  assert.equal(await raw(c),before);assert.equal(await p.inputValue('#projectList'),c);assert.equal(JSON.parse(await raw(a)).tasks[0].done,true);
  await p.reload();assert.doesNotMatch(await text(p,'workList'),/Job A/);assert.match(await text(p,'doneList'),/Job A/);
 },
 async 'only accepted quotes count against the budget, and the model is unchanged'(b){
  const p=await open(b);
  await quote(p,{qTrade:'Site servicing',qName:'Synthetic Civil',qLine:'infra',qStatus:'Received',qAmount:'900000'});
  assert.match(await text(p,'budget-infra'),/\$1,600,000.*\$0.*\$1,600,000/s);
  await quote(p,{qTrade:'Site servicing',qName:'Other Civil',qLine:'infra',qStatus:'Accepted',qAmount:'1700000'});
  assert.match(await text(p,'budget-infra'),/\$1,700,000.*-\$100,000.*Over budget/s);
  assert.equal(await text(p,'surplus'),'-$73,000');
  await p.fill('#infra','2000000');assert.match(await text(p,'budget-infra'),/\$300,000/);assert.doesNotMatch(await text(p,'budget-infra'),/Over budget/);
 },
 async 'a quote can start without a price and be updated later'(b){
  const p=await open(b);await quote(p,{qTrade:'Framing',qName:'Synthetic Framing',qLine:'hard',qStatus:'Requested',qReply:day(1)});
  assert.match(await text(p,'quoteRows'),/No price yet/);assert.match(await text(p,'workList'),/Follow up.*Synthetic Framing/s);
  await p.click('#quoteRows >> text=Edit');assert.equal(await p.inputValue('#qTrade'),'Framing');
  await quote(p,{qStatus:'Received',qAmount:'50000',qValid:day(5)});
  assert.equal(await p.locator('#quoteRows tr').count(),1);assert.match(await text(p,'quoteRows'),/\$50,000/);
  assert.match(await text(p,'workList'),/expires.*Synthetic Framing/si);
 },
 async 'an accepted quote needs a price'(b){
  const p=await open(b);await quote(p,{qTrade:'Framing',qName:'Synthetic Framing',qStatus:'Accepted'});
  assert.match(await text(p,'quoteMsg'),/price/i);assert.doesNotMatch(await text(p,'quoteRows'),/Synthetic/);
 },
 async 'site overview shows stage and opens a site; closed sites leave the work list'(b){
  const p=await open(b);const a=await site(p,'Site A');await task(p,'Job A',day(1));await p.selectOption('#stage','Due diligence');
  assert.match(await p.locator('#siteRows tr',{hasText:'Site A'}).textContent(),/Due diligence/);
  await p.locator('#siteRows tr',{hasText:'Fleming'}).locator('button').click();assert.equal(await p.inputValue('#projectList'),'example');
  await p.locator('#siteRows tr',{hasText:'Site A'}).locator('button').click();assert.equal(await p.inputValue('#projectList'),a);
  await p.selectOption('#stage','Passed');assert.doesNotMatch(await text(p,'workList'),/Job A/);
  await p.reload();assert.equal(await p.inputValue('#stage'),'Passed');
 },
 async 'jobs and quotes stay with their site and round-trip through JSON'(b){
  const p=await open(b);await site(p,'Site A');await task(p,'Job A');await quote(p,{qTrade:'Septic',qName:'Synthetic Septic',qContact:'555-0100'});
  const file=await exportJson(p);assert.equal(file.schema,'development-studio/0.7');assert.equal(file.quotes[0].amount,null);
  await site(p,'Site B');assert.doesNotMatch(await text(p,'quoteRows'),/Synthetic Septic/);
  file.quotes[0].future=null;await importJson(p,file);assert.match(await text(p,'quoteRows'),/Synthetic Septic/);
  const again=await exportJson(p);assert.deepEqual(again.quotes,file.quotes);assert.deepEqual(again.tasks,file.tasks);
  for(const bad of [x=>x.quotes={},x=>x.quotes[0].amount='5',x=>x.quotes[0].line='other',x=>x.tasks[0].due='soon',x=>x.tasks=[null]]){const x=structuredClone(file);bad(x);const n=await p.locator('#projectList option').count();await importJson(p,x);assert.match(await text(p,'status'),/Import failed/,bad.toString());assert.equal(await p.locator('#projectList option').count(),n)}
 },
 async 'v0.6 files and saved v0.6 projects still open'(b){
  const p=await open(b);await p.click('#save');const file=await exportJson(p);
  file.schema='development-studio/0.6';delete file.tasks;delete file.quotes;delete file.project.stage;await importJson(p,file);assert.match(await text(p,'status'),/imported/);
  await p.evaluate(()=>{const k='dfs-project:example',r=JSON.parse(localStorage.getItem(k));delete r.tasks;delete r.quotes;delete r.meta.stage;localStorage.setItem(k,JSON.stringify(r));localStorage.setItem('dfs-active','example')});
  await p.reload();assert.equal(await p.inputValue('#projectList'),'example');assert.equal(await p.evaluate(()=>saved.base.land),1399000);await task(p,'New job');assert.match(await text(p,'workList'),/New job/);assert.deepEqual(p.errors,[]);
 },
 async 'work comes first on screen, fits a phone, and stays out of the printed report'(b){
  const p=await open(b);await task(p,'Private job');await quote(p,{qTrade:'Framing',qName:'Private Framing',qStatus:'Received',qAmount:'1'});
  assert.equal(await p.evaluate(()=>['work','model','quotes','report','intel'].map(i=>document.getElementById(i).getBoundingClientRect().top).every((y,i,a)=>!i||y>a[i-1])),true);
  await p.setViewportSize({width:390,height:840});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await p.emulateMedia({media:'print'});assert.equal(await p.isVisible('#work'),false);assert.equal(await p.isVisible('#quotes'),false);assert.equal(await p.isVisible('#report'),true);
 },
};
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});let failed=0;
 for(const [name,test] of Object.entries(tests)){try{await test(b);console.log('ok   '+name)}catch(e){failed++;console.log('FAIL '+name+'\n     '+e.message.split('\n').slice(0,4).join('\n     '))}for(const c of b.contexts())await c.close()}
 await b.close();console.log(failed?failed+' failed':'PASS');process.exitCode=failed?1:0})();
