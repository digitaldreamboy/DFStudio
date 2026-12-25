const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage();const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.goto(require('url').pathToFileURL(path.resolve(process.argv[2]||'index.html')).href);
 const run=fn=>p.evaluate(fn);
 assert.deepEqual(errors,[]);
 assert.equal(await run(()=>compute(validate(collect()).data).surplus),-73000);
 assert.equal(await p.textContent('#ceiling'),'$1,326,000');
 assert.equal(await p.locator('#prospects tr').count(),20);
 assert.match(await p.locator('#prospects tr',{hasText:'1400 Monaghan Road'}).textContent(),/Residential · Ask \$2,149,000.*severance/);
 assert.match(await p.locator('#prospects tr',{hasText:'Davis Lake'}).textContent(),/Ask \$178,900.*PIN/);
 assert.equal(await run(()=>new Set([...document.querySelectorAll('#prospects a')].map(a=>a.href)).size),20);
 assert.match(await p.textContent('#bill'),/2650.00/);
 await p.fill('#connections','100000');assert.equal(await p.textContent('#surplus'),'-$188,000');
 await p.click('#save');await p.click('#transfer >> xpath=.. >> summary');
 await p.fill('#when','2020-01-01');await p.fill('#amount','123456');await p.fill('#instrument','TEST ONLY');await p.click('#transfer button');
 assert.match(await p.textContent('#history'),/123456/);
 async function download(){let [d]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);return JSON.parse(fs.readFileSync(await d.path(),'utf8'))}
 const a=await download();assert.equal(a.transfers.length,1);assert.equal(a.scenarios.base.connections,100000);
 await p.fill('#address','Another lot');assert.equal(await p.isVisible('#real-parcel'),false);assert.equal(await p.isVisible('#intel'),false);
 const renamed=await download();assert.equal(renamed.transfers.length,1);assert.equal(renamed.scenarios.base.connections,100000);
 await p.click('#newProject');const other=await download();assert.equal(other.transfers.length,0);assert.deepEqual(other.scenarios,{});
 await p.selectOption('#projectList','example');await p.fill('#address',a.inputs.address);
 await p.reload();assert.equal(await run(()=>saved.base.connections),100000);
 await p.evaluate(async a=>importProject(new File([JSON.stringify(a)],'test.json')),a);
 assert.match(await p.textContent('#history'),/123456/);
 assert.equal(await p.inputValue('#connections'),'100000');
 await p.reload();
 await p.evaluate(async a=>{a.schema='development-studio/0.2';delete a.inputs.connections;delete a.scenarios.base.connections;delete a.transfers;await importProject(new File([JSON.stringify(a)],'old.json'))},a);
 assert.equal(await run(()=>saved.base.connections),0);
 assert.equal(await run(()=>[true,[24],0,-2,0.5].every(units=>!validate({...collect(),units}).valid)),true);
 await p.setViewportSize({width:390,height:840});assert.equal(await run(()=>document.documentElement.scrollWidth),390);
 await p.click('#pipeline summary');await p.locator('#prospects select').first().selectOption('Shortlisted');await p.reload();
 assert.equal(await p.locator('#prospects select').first().inputValue(),'Shortlisted');
 await p.evaluate(()=>{water.value='0';power.value='0';estimate()});assert.match(await p.textContent('#bill'),/1439.68/);
 await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('blocked')};saveCurrent()});assert.match(await p.textContent('#status'),/unavailable/);
 await p.evaluate(async a=>{a.inputs.units=true;await importProject(new File([JSON.stringify(a)],'corrupt.json'))},a);
 assert.match(await p.textContent('#status'),/Import failed/);assert.equal(await p.inputValue('#units'),'24');
 assert.deepEqual(errors,[]);console.log('PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})