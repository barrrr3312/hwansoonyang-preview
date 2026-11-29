'use strict';
const {ORIGIN,BOARD,detailUrl,sourceId}=require('./collection-common');

function latestPatchId(links){
  let latest=0;
  for(const link of links){
    const u=new URL(link,ORIGIN);
    if(u.origin!==ORIGIN||u.pathname!=='/bbs/board.php'||u.searchParams.get('bo_table')!=='patchnote')continue;
    const raw=u.searchParams.get('wr_id')||'';
    if(!/^[1-9]\d*$/.test(raw))continue;
    const id=Number(raw);
    if(Number.isSafeInteger(id))latest=Math.max(latest,id);
  }
  if(!latest)throw Error('Official patch index contains no verified post links');
  return latest;
}
function shouldScanCatalogue(lastPatchId,currentPatchId){
  if(lastPatchId!==undefined&&(!Number.isSafeInteger(lastPatchId)||lastPatchId<1||currentPatchId<lastPatchId))
    throw Error('Invalid or older official patch index');
  return lastPatchId!==currentPatchId;
}
function storedRankingTargets(previous){
  const targets=new Map();
  for(const pet of previous.rankingTargets||previous.results){
    const url=detailUrl(pet.url);
    if(!url|| sourceId(url)!==String(pet.sourceId)||targets.has(url)||typeof pet.name!=='string'||!pet.name.trim()) throw Error('Invalid stored ranking target');
    targets.set(url,pet.name);
  }
  if(!targets.size)throw Error('Missing ranking targets');
  return targets;
}
async function readPatchIndex(page,permit){
  const url=BOARD+'?bo_table=patchnote';
  permit(url);
  const res=await page.goto(url,{waitUntil:'domcontentloaded'});
  if(!res?.ok()||res.url()!==url||page.url()!==url)throw Error('Official patch index not accessible: '+res?.status());
  return latestPatchId(await page.evaluate(()=>Array.from(document.querySelectorAll('a[href]'),a=>a.href)));
}
module.exports={latestPatchId,shouldScanCatalogue,storedRankingTargets,readPatchIndex};
