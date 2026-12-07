'use strict';
const fs=require('node:fs');
const {atomicJson,detailUrl,sourceId}=require('./collection-common');
const {mergeRankingSnapshot}=require('./ranking_snapshot');

function build(previous, report, at){
  const results=previous?.results;
  if(!Array.isArray(results)||!results.length)throw Error('Missing previous ranking snapshot');
  const lastGood={};
  for(const row of results){
    const url=detailUrl(row.url);
    if(!url)throw Error('Invalid baseline URL');
    const id=sourceId(url);
    if(lastGood[id]||!['ranked','empty'].includes(row.status))throw Error('Invalid baseline entry');
    lastGood[id]={...row,lastSuccessAt:row.lastSuccessAt||row.collectedAt||row.checkedAt};
  }
  if(report.inventoryVerified!==true)throw Error('Official listing was not verified; previous snapshot retained');
  const attempts=[...report.results,...report.errors.filter(x=>x.url).map(x=>({url:x.url,status:'failed'}))];
  const merged=mergeRankingSnapshot(lastGood,attempts,at);
  for(const row of report.results){
    const stored=merged[sourceId(detailUrl(row.url))];
    if(stored.lastAttempt!=='verified')throw Error('Invalid collected ranking');
    for(const field of ['name','checkedAt','collectedAt','petStats'])if(row[field]!==undefined)stored[field]=row[field];
    stored.lastSuccessAt=row.collectedAt||at;
  }
  const rows=Object.values(merged).filter(x=>x.lastSuccessAt);
  return {results:rows,catalogueIds:previous.catalogueIds||Object.keys(lastGood),patchId:report.patchId??previous.patchId,rankingTargets:report.rankingTargets??previous.rankingTargets,createdAt:at,complete:report.complete===true&&!report.error&&!report.errors.length,
    rankingCutoff:report.rankingCutoff??previous.rankingCutoff,
    discovered:report.discovered,retained:rows.filter(x=>x.attemptedAt!==at||x.lastAttempt!=='verified').length,
    failures:report.errors.length,sourceError:report.error||null,newPets:report.newPets||[]};
}
if(require.main===module){
  const [prior,report,out]=process.argv.slice(2);
  const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const next=build(read(prior),read(report),new Date().toISOString());
  atomicJson(out,next);
  console.log(JSON.stringify({records:next.results.length,retained:next.retained,failures:next.failures,complete:next.complete}));
}
module.exports={build};
