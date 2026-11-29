/* 환수냥이 v0.5.3 — 브라우저 기반 공개 랭킹 검토용 수집기.
 * 참고: 공개된 JeongDae-stack 저장소의 Chrome/Puppeteer 접근 방식.
 * 구현은 환수냥이의 JSON 입력 형식에 맞게 독립 작성함.
 * 자동 게시/우회 없음, 수동 검토 후 로컬 적용. 접속 실패=공란 금지.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {BOARD,detailUrl:wantedUrl,sourceId,readNumber,discover,openDetail,atomicJson,runDirectory,wait:WAIT}=require('./collection-common');
const trim = s => String(s || '').replace(/\s+/g, ' ').trim();
const norm = s => trim(s).replace(/\s/g,'');
const HEAD = ['닉네임','Lv','공격력','방어력','순발력','내구력'];
const today = () => new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Seoul'});
const EMPTY = /^(?:데이터가 없습니다|등록된 랭킹이 없습니다)[.!]?$/;
const UNVERIFIED = {entries:[],kind:'unverified'};

function rowToEntry(vals) {
  if(vals.length < 6) return null;
  const nick=trim(vals[0]);
  const nums=vals.slice(1,6).map(readNumber);
  if(!nick || nick.length>89 || !nums.every(Number.isInteger) || nums[0]<1 || nums[0]>300 || nums.slice(1).some(x=>x<0 || x>=100000)) return null;
  return [nick,...nums];
}

function rankResult(entries,empty) {
  if(empty && entries.length) return UNVERIFIED;
  if(empty) return {entries:[],kind:'empty'};
  return entries.length?{entries:entries.slice(0,3),kind:'ranked'}:UNVERIFIED;
}

function parseGrid(tables) {
  let result=null;
  for(const rows of tables){
    for(let i=0;i<rows.length;i++){
      const head=rows[i].map(norm);
      const idx=HEAD.map(x=>head.indexOf(norm(x)));
      if(idx.some(x=>x<0))continue;
      if(result)return UNVERIFIED;
      const entries=[];
      let empty=false;
      for(const raw of rows.slice(i+1)){
        const row=raw.map(trim);
        const cells=row.filter(Boolean);
        if(!cells.length)continue;
        if(cells.length===1&&EMPTY.test(cells[0])){empty=true;continue}
        const entry=rowToEntry(idx.map(j=>row[j]));
        if(!entry)return UNVERIFIED;
        entries.push(entry);
      }
      result=rankResult(entries,empty);
    }
  }
  return result;
}

function parseText(bodyText){
  const lines=String(bodyText||'').split(/\n+/).map(trim).filter(Boolean);
  const start=lines.findIndex(s=>norm(s)===HEAD.map(norm).join(''));
  if(start<0)return UNVERIFIED;
  const entries=[];
  let empty=false;
  for(const line of lines.slice(start+1)){
    if(/^(관련자료|댓글|목록|작성일)(?:\s|$|:)/.test(line))break;
    if(EMPTY.test(line)){empty=true;continue}
    const match=line.match(/^(.+?)\s+(\d{1,3})\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)$/);
    const entry=match&&rowToEntry(match.slice(1));
    if(!entry)return UNVERIFIED;
    entries.push(entry);
  }
  return rankResult(entries,empty);
}

function parsePayload(payload){
  return parseGrid(payload.tables||[])||parseText(payload.text||'');
}
// The detail page publishes base attributes in the table: 初기치 / 성장률.
// Each row's four stats follow the displayed column order 공/방/순/체.
function parsePetStats(tables) {
  for (const rows of tables || []) {
    for (let i=0;i<rows.length;i++) {
      const h=rows[i].map(norm);
      const fields=['공격력','방어력','순발력','내구력'];
      const idx=fields.map(n=>h.findIndex(v=>v===norm(n)));
      if (idx.some(n=>n<0)) continue;
      let initial=null, growth=null;
      for (const row of rows.slice(i+1)) {
        const title=norm(row[0]||'');
        if (title!=='초기치' && title!=='성장률') continue;
        const vals=idx.map(j=>readNumber(row[j]));
        if (!vals.every(Number.isFinite) || vals.some(v=>v<0||v>100000))continue;
        if (title==='초기치' && vals.every(Number.isInteger)) initial=vals;
        if (title==='성장률' && vals.every(v=>v<=100)) growth=vals;
      }
      if(initial && growth)return {initial,growth};
    }
  }
  return null;
}
function selfTest(){
  const sample={tables:[[['초기치','공격력','방어력','순발력','내구력'],['성장률','2.415','1.646','1.442','11.415']],[HEAD,['척준경','150','375','257','224','1,773'],['longinus','150','375','255','223','1770']]],text:''};
  assert.deepEqual(parsePayload(sample),{entries:[['척준경',150,375,257,224,1773],['longinus',150,375,255,223,1770]],kind:'ranked'});
  assert.deepEqual(parsePayload({tables:[[HEAD,['데이터가 없습니다']]],text:''}),{entries:[],kind:'empty'});
  assert.equal(parsePayload({tables:[],text:'접속 제한'}).kind,'unverified');
  assert.deepEqual(parsePayload({tables:[],text:'닉네임 Lv 공격력 방어력 순발력 내구력\n척준경 150 375 257 224 1773\n관련자료'}).entries,[['척준경',150,375,257,224,1773]]);
  assert.deepEqual(parsePetStats([[['항목','공격력','방어력','순발력','내구력'],['초기치','12','8','7','60'],['성장률','2.415','1.646','1.442','11.415']]]),{initial:[12,8,7,60],growth:[2.415,1.646,1.442,11.415]});
  assert.equal(wantedUrl(`${BOARD}?bo_table=pets&wr_id=968`),`${BOARD}?bo_table=pets&wr_id=968`);
  assert.equal(wantedUrl('https://other.example/bbs/board.php?bo_table=pets&wr_id=2'),null);
  console.log('자체 테스트 통과: 능력치 표 구분 / 랭킹 0명 / 수집 실패 / 문자열 표 / URL 검증');
}
function argsParse(){
 const a=process.argv.slice(2), opt={pages:1,limit:15,delay:2000,test:false};
 for(let i=0;i<a.length;i++){
   if(a[i]==='--self-test'){opt.test=true;continue}
   if(['--pages','--limit','--delay'].includes(a[i])) { const key=a[i].slice(2);opt[key]=Number(a[++i]);continue}
   throw Error(`지원하지 않는 옵션: ${a[i]}`);
 }
 if(!Number.isInteger(opt.pages)||opt.pages<1||opt.pages>60)throw Error('--pages는 1~60');
 if(!Number.isInteger(opt.limit)||opt.limit<1||opt.limit>1000)throw Error('--limit는 1~1000');
 if(!Number.isInteger(opt.delay)||opt.delay<1500||opt.delay>60000)throw Error('--delay는 1500~60000 밀리초');
 return opt;
}
function browserPaths(){
 const base=process.env.PROGRAMFILES||'C:\\Program Files', x86=process.env['PROGRAMFILES(X86)']||'C:\\Program Files (x86)', local=process.env.LOCALAPPDATA||'';
 return [
   process.env.HWANSOO_BROWSER,
   path.join(base,'Microsoft','Edge','Application','msedge.exe'),
   path.join(x86,'Microsoft','Edge','Application','msedge.exe'),
   path.join(base,'Google','Chrome','Application','chrome.exe'),
   path.join(x86,'Google','Chrome','Application','chrome.exe'),
   path.join(local,'Google','Chrome','Application','chrome.exe')
 ].filter(Boolean);
}
async function payload(page){
  return page.evaluate(()=>{
    const content=document.querySelector('#bo_v_con, .bo_v_con, article');
    const scope=document.querySelector('#bo_v')||content;
    return {
     petName:(document.querySelector('#bo_v_title .bo_v_tit')||content?.querySelector('h1,h2,h3'))?.innerText?.trim(),
     tables:Array.from(scope?.querySelectorAll('table')||[]).map(t=>Array.from(t.rows).map(tr=>Array.from(tr.cells,c=>(c.innerText||c.textContent||'').trim()))),
     text:scope?.innerText||''
    };
  });
}

function saveExports(out,listing,results,errors,limit){
  const files=[];
  for(let j=0;j<results.length;j+=150){
    const file='rankings_'+String(j/150+1).padStart(3,'0')+'.json';
    atomicJson(path.join(out,file),results.slice(j,j+150));
    files.push(file);
  }
  const selected=Math.min(listing.found.size,limit);
  const allErrors=[...listing.errors,...errors];
  const report={
    generatedAt:new Date().toISOString(),listingEnd:listing.end,pagesRead:listing.pagesRead,
    declaredTotal:listing.declaredTotal,discovered:listing.found.size,selected,checked:results.length,
    completed:listing.end==='last-page'&&selected===listing.found.size&&results.length===selected&&!allErrors.length,
    ranked:results.filter(x=>x.status==='ranked').length,
    verifiedEmpty:results.filter(x=>x.status==='empty').length,errors:allErrors,files
  };
  atomicJson(path.join(out,'collection_report.json'),report);
  return report;
}

async function main(){
  const opt=argsParse();if(opt.test)return selfTest();
  const exe=browserPaths().find(p=>fs.existsSync(p));
  if(!exe)throw Error('Chrome/Edge 실행 파일이 없습니다. Windows에 Chrome 또는 Edge가 설치됐는지 확인하세요.');
  let puppeteer;
  try{puppeteer=require('puppeteer-core')}catch{throw Error('puppeteer-core가 없습니다. sync 폴더에서 npm install을 실행하세요.')}
  const out=runDirectory(path.join(__dirname,'collected_data'),'rankings');
  const results=[],errors=[];
  let listing={found:new Map(),errors:[],end:'not-started',pagesRead:0,declaredTotal:null};
  let browser;
  try{
    browser=await puppeteer.launch({executablePath:exe,headless:false,defaultViewport:{width:1280,height:900},args:['--no-first-run']});
    const page=await browser.newPage();page.setDefaultNavigationTimeout(45000);
    listing=await discover(page,opt);
    if(listing.end!=='access-denied'){
      for(const [url,name] of [...listing.found].slice(0,opt.limit)){
        const id=sourceId(url);
        try{
          await openDetail(page,url);
          const detail=await payload(page);
          if(detail.petName&&norm(detail.petName)!==norm(name))throw Error('목록과 상세의 페트 이름 불일치');
          const parsed=parsePayload(detail);
          if(parsed.kind==='unverified')throw Error('랭킹 표 또는 공란 문구를 검증하지 못함');
          const petStats=parsePetStats(detail.tables);
          results.push({name,url,sourceId:id,status:parsed.kind,checkedAt:today(),collectedAt:new Date().toISOString(),entries:parsed.entries,...(petStats?{petStats}:{})});
          console.log(name+' ['+id+']: '+parsed.entries.length+'명');
        }catch(error){
          errors.push({scope:'detail',name,url,sourceId:id,error:error.message});
          console.error(name+' ['+id+']: '+error.message);
          if(error.stopCollection)break;
        }
        await WAIT(opt.delay);
      }
    }
  }catch(error){errors.push({scope:'run',error:error.message})}
  finally{
    if(browser){try{await browser.close()}catch(error){errors.push({scope:'close',error:error.message})}}
  }
  const report=saveExports(out,listing,results,errors,opt.limit);
  console.log('Report: '+path.join(out,'collection_report.json'));
  if(!report.selected||report.errors.length||report.checked!==report.selected)process.exitCode=2;
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={parsePayload,parseText,parseGrid,parsePetStats,wantedUrl,rowToEntry,saveExports,payload};
