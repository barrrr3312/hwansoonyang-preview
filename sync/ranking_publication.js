'use strict';
const fs=require('node:fs');
const {detailUrl,sourceId,atomicJson}=require('./collection-common');

function publicRows(file){
  const content=fs.readFileSync(file,'utf8').trim();
  const match=/^const OFFICIAL_RANK_SEED_051=(\[[\s\S]*\]);$/.exec(content);
  const rows=JSON.parse(match?match[1]:content);
  if(!Array.isArray(rows))throw Error('Invalid public ranking seed format');
  const byId=new Map();
  for(const row of rows){
    const id=sourceId(detailUrl(row.url));
    if(!id||row.sourceId!==id||byId.has(id)||typeof row.name!=='string'||!row.name.trim()||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.checkedAt)||!Array.isArray(row.entries)||row.entries.length>3)throw Error('Invalid public ranking seed');
    byId.set(id,row);
  }
  if(!byId.size)throw Error('Empty public ranking seed');
  return byId;
}

function seed(file){
  const rows=publicRows(file);
  return {catalogueIds:[...rows.keys()],results:[...rows.values()].map(row=>({
    ...row,status:row.entries.length?'ranked':'empty',
  }))};
}

function exportRankings(state,file){
  const current=publicRows(file);
  const reviewed=new Map(state.results.map(row=>[row.sourceId,row]));
  const records=[...current].map(([id,old])=>{
    const row=reviewed.get(id);
    if(!row||row.status!==(row.entries?.length?'ranked':'empty')||!Array.isArray(row.entries)||row.entries.length>3||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.checkedAt)||row.checkedAt<old.checkedAt||
      (old.lastSuccessAt&&(!row.lastSuccessAt||row.lastSuccessAt<old.lastSuccessAt)))return old;
    const out={...old,checkedAt:row.checkedAt,entries:row.entries};
    if(old.status!==undefined)out.status=row.status;
    if(row.collectedAt)out.collectedAt=row.collectedAt;
    if(row.petStats)out.petStats=row.petStats;
    if(row.lastSuccessAt)out.lastSuccessAt=row.lastSuccessAt;
    return out;
  });
  return 'const OFFICIAL_RANK_SEED_051='+JSON.stringify(records).replace(/</g,'\\u003c')+';\n';
}

if(require.main===module){
  const [action,input,output,stateFile]=process.argv.slice(2);
  if(action==='seed')atomicJson(output,seed(input));
  else if(action==='export')fs.writeFileSync(output,exportRankings(JSON.parse(fs.readFileSync(stateFile,'utf8')),input));
  else if(action==='json')fs.writeFileSync(output,exportRankings(JSON.parse(fs.readFileSync(stateFile,'utf8')),input).slice('const OFFICIAL_RANK_SEED_051='.length,-2)+'\n');
  else throw Error('Expected seed, export or json');
}
module.exports={seed,exportRankings};
