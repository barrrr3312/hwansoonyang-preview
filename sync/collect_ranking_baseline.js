'use strict';

const path = require('node:path');
const {ORIGIN, BOARD, discover, openDetail, atomicJson, sourceId, wait} = require('./collection-common');
const {shouldScanCatalogue,storedRankingTargets,refreshRankingTargets,readPatchIndex}=require('./ranking_targets');
const {browserDetail, petRecord} = require('./collect_pets');
const {payload, parsePayload, parsePetStats} = require('./collect_browser');

const agent = 'HwansoonyangRanking/1.0';
const listing = BOARD + '?bo_table=pets&page=1';
const output = process.env.RUNNER_TEMP && path.join(process.env.RUNNER_TEMP, 'ranking-baseline.json');

async function checkPolicy(report) {
  const parse = require('robots-parser');
  const url = ORIGIN + '/robots.txt';
  const response = await fetch(url, {redirect:'manual', headers:{'User-Agent':agent}, signal:AbortSignal.timeout(12000)});
  report.robotsStatus = response.status;
  if (response.status === 404 || response.status === 410) {
    await response.body?.cancel();
    return {allows:()=>true, interval:4000};
  }
  if (response.status !== 200 || !/^text\/plain\b/i.test(response.headers.get('content-type')||'')) {
    await response.body?.cancel();
    throw Error('robots.txt access policy could not be verified');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>512000){
      await reader.cancel();
      throw Error('robots.txt exceeds the policy check size limit');
    }
    chunks.push(value);
  }
  const robots=parse(url,Buffer.concat(chunks).toString('utf8'));
  return {allows:target=>robots.isAllowed(target,agent)===true,interval:Math.max(4000,(robots.getCrawlDelay(agent)||0)*1000)};
}

async function main() {
  const initial=process.env.GITHUB_REF==='refs/heads/codex/ranking-refresh';
  const mainBranch=process.env.GITHUB_REF==='refs/heads/main';
  const rankingOnly=mainBranch&&process.env.GITHUB_REPOSITORY==='barrrr3312/hwansoonyang-preview'&&process.env.HWANSOO_COLLECTION_MODE==='rankings';
  const catalogueOnly=mainBranch&&process.env.GITHUB_REPOSITORY==='barrrr3312/hwansoonyang'&&process.env.HWANSOO_COLLECTION_MODE==='catalogue';
  const recurring=rankingOnly||catalogueOnly;
  if(process.env.GITHUB_ACTIONS!=='true'||!output||(!initial&&!recurring))throw Error('Collection is not enabled here');
  const report={commit:process.env.GITHUB_SHA,createdAt:new Date().toISOString(),results:[],newPets:[],errors:[]};
  let browser;
  try {
    const {launch}=require('puppeteer-core');
    browser=await launch({executablePath:process.env.HWANSOO_BROWSER,headless:true});
    report.browser=await browser.version();
    const page=await browser.newPage();
    page.setDefaultNavigationTimeout(15000);
    await page.setUserAgent(agent);
    await page.setJavaScriptEnabled(false);
    const policy=await checkPolicy(report);
    if(!policy.allows(listing))throw Error('robots.txt disallows the pet listing');
    if(policy.interval>15000)throw Error('The advertised crawl delay exceeds the pilot time budget');
    let permitted=null;
    const permit=url=>{if(!policy.allows(url))throw Error('robots policy denies '+url);permitted=url};
    await page.setRequestInterception(true);
    page.on('request',r=>{
      const ok=r.isNavigationRequest()&&r.frame()===page.mainFrame()&&r.url()===permitted;
      if(ok)permitted=null;
      (ok?r.continue():r.abort()).catch(()=>{});
    });
    const fs=require('node:fs');
    const read=file=>JSON.parse(fs.readFileSync(path.join(process.env.RUNNER_TEMP,file),'utf8'));
    const state=recurring?read('prior/ranking-state.json'):null;
    let known;
    if(recurring){
      const prior=state;
      const ids=prior.catalogueIds||prior.results.map(row=>row.sourceId);
      known=new Set(ids);
      if(!known.size||known.size!==ids.length||ids.some(id=>typeof id!=='string'||!/^\d+$/.test(id)))throw Error('Invalid catalogue ID baseline');
    }else{
      const prior=read('catalogue/collection-report.json');
      known=new Set(prior.missing.map(x=>x.sourceId));
      for(const file of prior.files)for(const row of read('catalogue/'+file))known.add(row.sourceId);
      if(known.size!==prior.list.discovered)throw Error('Incomplete catalogue ID baseline');
    }
    let patchId;
    let scan=false;
    try{
      if(recurring){
        patchId=await readPatchIndex(page,permit);
        scan=shouldScanCatalogue(state.patchId,patchId);
      }
    }catch(error){
      if(!rankingOnly||error.stopCollection)throw error;
      console.warn('Patch index check failed:',error.message);
    }
    report.catalogueScanned=!recurring||(catalogueOnly&&scan);
    let targets;
    if(rankingOnly){
      targets=storedRankingTargets(state);
      if(scan){
        await wait(policy.interval);
        const inventory=await discover(page,{pages:60,delay:policy.interval,beforeListing:permit});
        if(inventory.end==='access-denied')throw Error('Official listing access denied');
        if(inventory.end==='last-page'&&!inventory.errors.length){
          const refreshed=refreshRankingTargets(state,inventory.found);
          targets=refreshed.targets;
          report.rankingCutoff=refreshed.cutoff;
          report.patchId=patchId;
        }else console.warn('Patch inventory was incomplete. Retrying the scan next run.');
      }
    }else if(report.catalogueScanned){
      if(recurring)await wait(policy.interval);
      const inventory=await discover(page,{pages:60,delay:policy.interval,beforeListing:permit});
      if(inventory.end!=='last-page'||inventory.errors.length)throw Error('Incomplete official listing');
      targets=inventory.found;
    }else targets=storedRankingTargets(state);
    if(catalogueOnly&&!report.catalogueScanned){
      Object.assign(report,{patchId,catalogueScanned:false,inventoryVerified:true,complete:true});
      return;
    }
    const previousCandidates=new Map((state?.newPets||[]).map(p=>[p.sourceId,p]));
    report.inventoryVerified=true;
    if(!rankingOnly)report.patchId=patchId;
    report.discovered=targets.size;
    report.rankingTargets=[...targets].map(([url,name])=>({sourceId:sourceId(url),url,name}));
    report.newPets=(rankingOnly?[]:report.rankingTargets.filter(x=>!known.has(x.sourceId))).map(x=>({...previousCandidates.get(x.sourceId),...x}));
    const candidates=new Map(report.newPets.map(x=>[x.url,x]));
    const detailTargets=catalogueOnly?new Map(report.newPets.map(pet=>[pet.url,pet.name])):targets;
    for(const [url,name] of detailTargets){
      await wait(policy.interval);
      permit(url);
      try{await openDetail(page,url)}catch(error){
        report.errors.push({url,error:error.message});
        if(error.stopCollection||!/HTTP 404/.test(error.message))throw error;
        continue;
      }
      if(catalogueOnly){
        const candidate=candidates.get(url);
        const pet=petRecord(await browserDetail(page),name,url);
        Object.assign(candidate,pet.error?{error:pet.error}:{row:pet.row,checkedAt:pet.provenance.checkedAt});
        if(pet.error)report.errors.push({url,error:pet.error});
        continue;
      }
      const data=await payload(page);
      const parsed=parsePayload(data);
      if(parsed.kind==='unverified')report.errors.push({url,error:'unverified rank table'});
      else{
        const now=new Date();
        const petStats=parsePetStats(data.tables);
        report.results.push({name,url,sourceId:sourceId(url),checkedAt:now.toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'}),collectedAt:now.toISOString(),status:parsed.kind,entries:parsed.entries,...(petStats?{petStats}:{})});
      }
      const candidate=candidates.get(url);
      if(candidate&&!candidate.row){const pet=petRecord(await browserDetail(page),name,url);Object.assign(candidate,pet.error?{error:pet.error}:{row:pet.row,checkedAt:pet.provenance.checkedAt})}
      if((report.results.length+report.errors.length)%25===0){atomicJson(output,report);console.log('Verified',report.results.length,'errors',report.errors.length)}
    }
    report.complete=catalogueOnly?report.newPets.every(pet=>pet.row):report.results.length===report.discovered;
    if(!report.complete)process.exitCode=2;
  }catch(error){report.error=error.message;process.exitCode=2}
  finally{try{await browser?.close()}finally{atomicJson(output,report);console.log(JSON.stringify({discovered:report.discovered,verified:report.results.length,newPets:report.newPets.length,errors:report.errors.length,error:report.error}))}}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
