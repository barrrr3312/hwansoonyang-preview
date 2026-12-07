'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {detailUrl,sourceId,atomicJson}=require('./collection-common');
const {storedRankingTargets}=require('./ranking_targets');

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

function publicationRows(file,approvedFile){
  const current=publicRows(file);
  if(approvedFile&&approvedFile!==file){
    for(const [id,row] of publicRows(approvedFile)){
      if(!current.has(id))current.set(id,row);
    }
  }
  return current;
}

function seed(file,approvedFile,inventory){
  const rows=publicationRows(file,approvedFile);
  const state={catalogueIds:[...rows.keys()],results:[...rows.values()].map(row=>({
    ...row,status:row.entries.length?'ranked':'empty',
  }))};
  if(inventory){
    const targets=storedRankingTargets(inventory);
    for(const row of rows.values())targets.set(row.url,row.name);
    Object.assign(state,{
      patchId:inventory.patchId,
      rankingCutoff:inventory.rankingCutoff,
      rankingTargets:[...targets].map(([url,name])=>({url,name,sourceId:sourceId(url)})),
    });
  }
  return state;
}

function exportRankings(state,file,approvedFile){
  const current=publicationRows(file,approvedFile);
  const reviewed=new Map(state.results.map(row=>[row.sourceId,row]));
  if(state.rankingCutoff){
    for(const target of state.rankingTargets||[]){
      const id=target.sourceId;
      const row=reviewed.get(id);
      if(!current.has(id)&&row?.lastSuccessAt&&row.url===target.url&&Number(id)>state.rankingCutoff){
        current.set(id,{name:row.name,url:row.url,sourceId:id,checkedAt:row.checkedAt,entries:row.entries});
      }
    }
  }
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
  // Reuse newer published rows and add any newly approved IDs from main.
  const approvedFile=process.env.HWANSOO_COLLECTION_MODE==='rankings'
    ?path.join(__dirname,'..','ranking-data.js')
    :undefined;
  if(action==='seed')atomicJson(output,seed(input,approvedFile,stateFile&&JSON.parse(fs.readFileSync(stateFile,'utf8'))));
  else if(action==='export')fs.writeFileSync(output,exportRankings(JSON.parse(fs.readFileSync(stateFile,'utf8')),input,approvedFile));
  else if(action==='json')fs.writeFileSync(output,exportRankings(JSON.parse(fs.readFileSync(stateFile,'utf8')),input,approvedFile).slice('const OFFICIAL_RANK_SEED_051='.length,-2)+'\n');
  else if(action==='targets'){
    const {patchId,rankingCutoff,rankingTargets}=JSON.parse(fs.readFileSync(input,'utf8'));
    atomicJson(output,{patchId,rankingCutoff,rankingTargets});
  }else throw Error('Expected seed, export, json or targets');
}
module.exports={seed,exportRankings};
