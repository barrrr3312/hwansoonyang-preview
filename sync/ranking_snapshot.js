'use strict';
const {detailUrl,sourceId}=require('./collection-common');
function mergeRankingSnapshot(previous, attempts, attemptedAt){
  const next={...previous};
  const seen=new Set();
  for(const attempt of attempts){
    const url=detailUrl(attempt.url);
    if(!url)throw Error('Invalid official pet URL');
    const id=sourceId(url);
    if(seen.has(id))throw Error('Duplicate official ID: '+id);
    seen.add(id);
    const rows=attempt.entries;
    const valid=Array.isArray(rows)&&rows.length<=3&&rows.every(row=>
      Array.isArray(row)&&row.length===6&&typeof row[0]==='string'&&row[0].trim()&&
      row[1]>=1&&row[1]<=300&&row.slice(1).every(n=>Number.isInteger(n)&&n>=0&&n<100000));
    const verified=valid&&attempt.status===(rows.length?'ranked':'empty');
    const prior=previous[id]||{};
    next[id]={...prior,url,sourceId:id,attemptedAt,lastAttempt:verified?'verified':'failed'};
    if(verified)Object.assign(next[id],{entries:rows.map(row=>row.slice()),status:attempt.status,lastSuccessAt:attemptedAt});
  }
  return next;
}
module.exports={mergeRankingSnapshot};
