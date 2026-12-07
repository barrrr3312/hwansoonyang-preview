'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {BOARD, listingEnd, runDirectory} = require('./collection-common');
const {extractStats, saveExports: savePets} = require('./collect_pets');
const {parsePayload, parsePetStats, saveExports: saveRanks} = require('./collect_browser');

const rankHeader = ['닉네임', 'Lv', '공격력', '방어력', '순발력', '내구력'];
const ranker = ['닉네임A', '150', '375', '257', '224', '1,773'];
const noRanks = ['데이터가 없습니다'];
const grid = (...rows) => ({tables: [[rankHeader, ...rows]]});
const detail = id => BOARD + '?bo_table=pets&wr_id=' + id;
const iso = '2026-11-26T11:00:00.000Z';

test('rank status distinguishes confirmed empty, valid short tables and malformed tables', () => {
  assert.equal(parsePayload(grid(noRanks)).kind, 'empty');
  assert.equal(parsePayload(grid()).kind, 'unverified');
  assert.equal(parsePayload(grid(ranker)).entries.length, 1);
  assert.equal(parsePayload(grid(ranker, [...ranker])).entries.length, 2);
  assert.equal(parsePayload(grid(ranker, ranker, ranker, ranker)).entries.length, 3);
  const missing = [...ranker];
  missing[2] = '';
  assert.equal(parsePayload(grid(ranker, missing)).kind, 'unverified');
  assert.equal(parsePayload(grid(ranker, noRanks)).kind, 'unverified');
  const mixedText = [rankHeader.join(' '), ranker.join(' '), noRanks[0]].join('\n');
  assert.equal(parsePayload({text:mixedText}).kind, 'unverified');
  const knownMalformed = grid(missing);
  knownMalformed.text = [rankHeader.join(' '), noRanks[0]].join('\n');
  assert.equal(parsePayload(knownMalformed).kind, 'unverified');
});

test('blank and malformed stats are not converted to zero', () => {
  for(const stat of ['', ' ','1,5','not a number']){
    const tables = [[['항목', ...rankHeader.slice(2)], ['초기치',stat,'7','8','9'], ['성장률','1','2','3','4']]];
    assert.equal(extractStats(tables), null);
    assert.equal(parsePetStats(tables), null);
  }
});

test('listing requires a verified last page and a non-repeated ID set', () => {
  const page = {listFound:true,pagerFound:true,activePage:2,hasLaterPage:false,hasNextControl:false};
  assert.equal(listingEnd(page,2,5),'last-page');
  assert.equal(listingEnd(page,2,0),'unverified-listing');
  assert.equal(listingEnd({...page,activePage:1},2,5),'unverified-pagination');
  assert.equal(listingEnd({...page,hasNextControl:true},2,5),'unverified-pagination');
  assert.equal(listingEnd({...page,hasNextControl:true,hasLaterPage:true},2,5),'continue');
  assert.equal(listingEnd({listFound:true,pagerFound:false,total:5},1,5),'last-page');
});

test('collectors keep same-name source IDs and preserve other runs', t => {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent,'hwansoonyang-fixtures-'));
  t.after(() => {
    const target = fs.realpathSync(root);
    assert.equal(path.dirname(target),parent);
    assert.match(path.basename(target),/^hwansoonyang-fixtures-/);
    fs.rmSync(target,{recursive:true,force:true});
  });
  const urls = ['1','2'].map(detail);
  const listing = {found:new Map(urls.map(url=>[url,'동명'])),errors:[],end:'last-page',pagesRead:1,declaredTotal:2};
  const state = {results:Object.fromEntries(urls.map((url,index)=>{
    const sourceId=String(index+1);
    return [sourceId,{row:['동명',index],provenance:{name:'동명',sourceId,url,checkedAt:iso}}];
  }))};
  const complete = runDirectory(root,'pets');
  const partial = runDirectory(root,'pets');
  assert.equal(savePets(complete,state,listing,{limit:5,pages:1},[]).completed,true);
  assert.equal(savePets(partial,state,{...listing,end:'page-limit'},{limit:1,pages:1},[]).completed,false);
  const first = JSON.parse(fs.readFileSync(path.join(complete,'pets_001.json'),'utf8'));
  assert.deepEqual(first.map(row=>row.sourceId),['1','2']);
  const missing = {...listing,found:new Map([[urls[0],'동명']])};
  const report = savePets(runDirectory(root,'pets'),state,missing,{limit:5,pages:1},[]);
  assert.equal(report.completed,false);
  assert.deepEqual(report.previousUndiscovered,['2']);
  const ranks = [1,2].map(n=>({sourceId:String(n),name:'동명',status:'empty',entries:[]}));
  const completeRanks = runDirectory(root,'rankings');
  const partialRanks = runDirectory(root,'rankings');
  assert.equal(saveRanks(completeRanks,listing,ranks,[],2).completed,true);
  assert.equal(saveRanks(partialRanks,listing,ranks.slice(0,1),[{error:'parse failed'}],2).completed,false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(completeRanks,'rankings_001.json'),'utf8')).length,2);
});


test('ranking refresh adds newly approved IDs without replacing newer published rows', t => {
  const {seed, exportRankings}=require('./ranking_publication');
  const {storedRankingTargets}=require('./ranking_targets');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hwansoonyang-ranking-'));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  const live=path.join(temp,'live.json');
  const approved=path.join(temp,'ranking-data.js');
  const old={name:'기존 페트',sourceId:'1',url:detail('1'),checkedAt:'2026-11-29',entries:[]};
  const latest={...old,checkedAt:'2026-11-30',entries:[['랭커',150,375,257,224,1773]]};
  const added={...old,name:'신규 페트',sourceId:'2',url:detail('2')};
  fs.writeFileSync(live,JSON.stringify([latest]));
  fs.writeFileSync(approved,'const OFFICIAL_RANK_SEED_051='+JSON.stringify([old,added])+';');

  const state=seed(live,approved);
  assert.deepEqual([...storedRankingTargets(state).keys()],[latest.url,added.url]);
  assert.deepEqual(state.results[0].entries,latest.entries);
  state.results[1]={...state.results[1],checkedAt:'2026-12-01',entries:latest.entries,status:'ranked'};
  const published=JSON.parse(exportRankings(state,live,approved).slice('const OFFICIAL_RANK_SEED_051='.length,-2));
  assert.deepEqual(published,[latest,{...added,checkedAt:'2026-12-01',entries:latest.entries}]);
});

test('patch discovery retains new ranking targets across runs, including retryable failures', t => {
  const {seed, exportRankings}=require('./ranking_publication');
  const {storedRankingTargets, refreshRankingTargets}=require('./ranking_targets');
  const {build}=require('./build_recurring_ranking');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hwansoonyang-patch-'));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  const filename=path.join(temp,'ranking.json');
  const previousPet={name:'기존',sourceId:'992',url:detail('992'),checkedAt:'2026-12-07',entries:[]};
  fs.writeFileSync(filename,JSON.stringify([previousPet]));

  const prior=seed(filename);
  const inventory=new Map([[detail('991'),'이전 미수집'],[detail('992'),'기존'],[detail('993'),'신규'],[detail('994'),'신규']]);
  const {targets,cutoff}=refreshRankingTargets(prior,inventory);
  assert.equal(cutoff,992);
  assert.deepEqual([...targets.keys()],[detail('992'),detail('993'),detail('994')]);
  const rankingTargets=[...targets].map(([url,name])=>({url,name,sourceId:new URL(url).searchParams.get('wr_id')}));
  const result={...rankingTargets[1],checkedAt:'2026-12-08',status:'empty',entries:[]};
  const merged=build(prior,{
    inventoryVerified:true,patchId:40,rankingCutoff:cutoff,rankingTargets,
    results:[result],errors:[{url:detail('994')}],complete:false,
  },'2026-12-08T02:00:00Z');

  const published=JSON.parse(exportRankings(merged,filename).slice('const OFFICIAL_RANK_SEED_051='.length,-2));
  assert.deepEqual(published.map(row=>row.sourceId),['992','993']);
  fs.writeFileSync(filename,JSON.stringify(published));
  const next=seed(filename,undefined,merged);
  assert.equal(next.patchId,40);
  assert.deepEqual([...storedRankingTargets(next).keys()],[detail('992'),detail('993'),detail('994')]);
});
