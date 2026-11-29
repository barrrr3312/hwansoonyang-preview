/* HWANSOONYANG v0.5.6: browser-based public pet record collector.
   Collects only valid, visible pet stats. Never treats errors as deleted records.
   Output: source ID envelopes carrying the existing 17-column PETS rows.
   Requires human review before importing. No automated publishing. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {BOARD:BASE,detailUrl:canonical,sourceId,readNumber,discover,openDetail,atomicJson,runDirectory,wait:delay}=require('./collection-common');
const FIELDS=['공격력','방어력','순발력','내구력'];
const norm=s=>String(s??'').replace(/\s+/g,'').trim();
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
function extractStats(tables){
 for(const rows of tables||[]){
  for(let i=0;i<rows.length;i++){
   const h=rows[i].map(norm);const indices=FIELDS.map(x=>h.indexOf(x));
   if(indices.some(x=>x<0))continue;
   let initial=null,growth=null,total=null,ride=null,grade=null;
   for(const r of rows.slice(i+1)){
    const title=norm(r[0]);
    if(title==='초기치'||title==='성장률'){
     const nums=indices.map(j=>readNumber(r[j]));
     if(nums.length===4&&nums.every(x=>Number.isFinite(x)&&x>=0&&x<100000)){
      if(title==='초기치'&&nums.every(Number.isInteger))initial=nums;
      if(title==='성장률'&&nums.every(x=>x<=100))growth=nums;
     }
    }
    const row=r.map(clean);
    for(let j=0;j<row.length;j++){
     if(norm(row[j])==='총성장률'&&j+1<row.length){const v=readNumber(row[j+1]);if(Number.isFinite(v)&&v>=0&&v<=100)total=v}
     if(norm(row[j])==='탑승여부'&&j+1<row.length)ride=row[j+1];
     if(norm(row[j])==='판매등급'&&j+1<row.length)grade=row[j+1];
    }
   }
   if(initial&&growth)return {initial,growth,total,ride,grade};
  }
 }
 return null;
}
function normalizeGrade(raw){const s=clean(raw).replace(/\s+/g,'');if(/^일반/.test(s))return '일반등급';if(/^2등급|^2급/.test(s))return '2등급';if(/^1등급|^1급/.test(s))return '1등급';return null}
function normalizeRide(raw){const s=clean(raw);if(/탑승가능/.test(s))return '탑승가능';if(/탑승불가/.test(s))return '탑승불가';return null}
function parseTextMeta(text){
 const all=String(text||'');
 const start=all.indexOf('획득방법');
 const obtain=start>=0?(all.slice(start,start+220).match(/획득방법\s*[:：]\s*([^\r\n]+)/)||[])[1]:'';
 const segment=all.slice(Math.max(0,start),Math.max(0,start)+550).split('초기치')[0];
 const elem={지:0,수:0,화:0,풍:0};
 for(const match of segment.matchAll(/([지수화풍])\s*\(\s*Lv\.?\s*(\d{1,2})\s*\)/g))elem[match[1]]=Number(match[2]);
 return {obtain:clean(obtain),elements:elem};
}
function petRecord(detail,expectedName,url){
 const stats=extractStats(detail.tables);if(!stats)return {error:'초기치 또는 성장률 표를 찾지 못함'};
 const title=clean(detail.petName||expectedName);
 if(detail.petName&&norm(title)!==norm(expectedName))return {error:'목록과 상세의 페트 이름 불일치'};
 if(!title||title.length>110)return {error:'페트 이름을 확인하지 못함'};
 const m=parseTextMeta(detail.text);
 const sum=stats.total??Number((stats.growth[0]+stats.growth[1]+stats.growth[2]).toFixed(3));
 const ride=normalizeRide(stats.ride),grade=normalizeGrade(stats.grade);
 if(!ride||!grade||!m.obtain)return {error:'탑승여부·판매등급·획득처 중 일부를 확인하지 못함'};
 if(Object.values(m.elements).some(x=>x>10)||Object.values(m.elements).reduce((a,b)=>a+b,0)<1)return {error:'속성 레벨을 확인하지 못함'};
 const row=[title,...stats.initial,...stats.growth,sum,m.elements.지,m.elements.수,m.elements.화,m.elements.풍,ride,grade,m.obtain];
 if(row.length!==17)return {error:'17열 데이터 형식 오류'};
 return {row,provenance:{name:title,url,sourceId:sourceId(url),imageUrl:detail.imageUrl||null,checkedAt:new Date().toISOString()}};
}
function selfTest(){
 const t=[[['항목','공격력','방어력','순발력','내구력'],['초기치','14','7','10','62'],['성장률','2.306','1.238','1.578','9.810'],['탑승여부','탑승불가','총성장률','5.122'],['판매등급','일반 등급']]];
 const p=petRecord({tables:t,petName:'로제로스',text:'로제로스\n획득방법 : 후원 보상\n속성\n풍 (Lv.1)\n화 (Lv.9)\n초기치'},'로제로스',`${BASE}?bo_table=pets&wr_id=1`);
 assert.equal(p.error,undefined);assert.deepEqual(p.row,['로제로스',14,7,10,62,2.306,1.238,1.578,9.81,5.122,0,0,9,1,'탑승불가','일반등급','후원 보상']);
 assert.equal(petRecord({tables:[],text:'연결 실패'},'실패',`${BASE}?bo_table=pets&wr_id=2`).error,'초기치 또는 성장률 표를 찾지 못함');
 assert.equal(canonical(`${BASE}?bo_table=pets&wr_id=968`),`${BASE}?bo_table=pets&wr_id=968`);
 assert.equal(canonical('https://example.com/bbs/board.php?bo_table=pets&wr_id=1'),null);
 assert.equal(normalizeGrade('일단'),null); // Source typo is not silently corrected
 console.log('PASS pet parser / missing data safety / URL validation');
}
function options(){let opt={pages:1,limit:15,delay:2500,test:false,resume:false};const args=process.argv.slice(2);for(let i=0;i<args.length;i++){if(args[i]==='--self-test'){opt.test=true;continue}if(args[i]==='--resume'){opt.resume=true;continue}if(['--pages','--limit','--delay'].includes(args[i])){opt[args[i].slice(2)]=Number(args[++i]);continue}throw Error('Unknown argument: '+args[i])}if(!Number.isInteger(opt.pages)||opt.pages<1||opt.pages>60)throw Error('pages range 1~60');if(!Number.isInteger(opt.limit)||opt.limit<1||opt.limit>1000)throw Error('limit range 1~1000');if(!Number.isInteger(opt.delay)||opt.delay<1800||opt.delay>60000)throw Error('delay range 1800~60000');return opt}
function browserPaths(){const pf=process.env.PROGRAMFILES||'C:\\Program Files',x86=process.env['PROGRAMFILES(X86)']||'C:\\Program Files (x86)',local=process.env.LOCALAPPDATA||'';return [process.env.HWANSOO_BROWSER,path.join(pf,'Microsoft','Edge','Application','msedge.exe'),path.join(x86,'Microsoft','Edge','Application','msedge.exe'),path.join(pf,'Google','Chrome','Application','chrome.exe'),path.join(x86,'Google','Chrome','Application','chrome.exe'),path.join(local,'Google','Chrome','Application','chrome.exe')].filter(Boolean)}
async function browserDetail(page){return page.evaluate(()=>{
 const content=document.querySelector('#bo_v_con')||document.querySelector('.bo_v_con')||document.querySelector('article');
 const scope=document.querySelector('#bo_v')||content;
 const tables=Array.from(scope?.querySelectorAll('table')||[]).map(t=>Array.from(t.rows).map(tr=>Array.from(tr.cells,c=>(c.innerText||c.textContent||'').trim())));
 const h=document.querySelector('#bo_v_title .bo_v_tit');
 let petName=h?.innerText?.trim()||'';
 if(!petName||/본문|페트정보/.test(petName))petName='';
 const images=Array.from(content?.querySelectorAll('img[src]')||[]);
 let imageUrl=null;
 for(const img of images){try{const u=new URL(img.currentSrc||img.src,location.href);if(u.origin===location.origin&&/\.(png|jpg|jpeg|webp)(?:$|\?)/i.test(u.href)&&img.naturalWidth>=100){imageUrl=u.href;break}}catch{}}
 return {tables,text:scope?.innerText||'',petName,imageUrl};
})}
function checkpointLoad(filename){
 if(!fs.existsSync(filename))return {version:2,results:{},failures:{},updatedAt:null};
 const data=JSON.parse(fs.readFileSync(filename,'utf8'));
 if(data.version!==2||!data.results||!data.failures)throw Error('Invalid checkpoint. Back up and inspect '+filename);
 return data;
}

function saveExports(output,state,listing,opts,errors,inProgress=false){
 const urls=[...listing.found.keys()].slice(0,opts.limit);
 const valid=urls.map(url=>state.results[sourceId(url)]).filter(Boolean);
 const previousUndiscovered=Object.values(state.results)
  .filter(item=>!listing.found.has(item.provenance.url)).map(item=>item.provenance.sourceId);
 const byName=new Map();
 for(const {provenance:p} of valid){
  if(!byName.has(p.name))byName.set(p.name,[]);
  byName.get(p.name).push(p.sourceId);
 }
 const duplicates=[...byName].filter(([,ids])=>ids.length>1).map(([name,ids])=>({name,ids}));
 const files=[];
 for(let i=0;i<valid.length;i+=100){
  const file='pets_'+String(i/100+1).padStart(3,'0')+'.json';
  atomicJson(path.join(output,file),valid.slice(i,i+100).map(({row,provenance})=>({
   row,sourceId:provenance.sourceId,url:provenance.url,checkedAt:provenance.checkedAt
  })));
  files.push(file);
 }
 atomicJson(path.join(output,'pet_provenance.json'),valid.map(x=>x.provenance));
 const allErrors=[...listing.errors,...errors];
 const complete=!inProgress&&listing.end==='last-page'&&listing.found.size===urls.length&&
  valid.length===urls.length&&!allErrors.length&&!previousUndiscovered.length;
 const report={
  generatedAt:new Date().toISOString(),listPagesRequested:opts.pages,pagesRead:listing.pagesRead,
  listingEnd:listing.end,declaredTotal:listing.declaredTotal,petLimit:opts.limit,found:listing.found.size,
  selected:urls.length,verified:valid.length,completed:complete,inProgress,remaining:listing.found.size-valid.length,
  errors:allErrors,previousUndiscovered,duplicates,files,
  checkpoint:opts.resume?'../pet_full_progress_v2.json':null
 };
 atomicJson(path.join(output,'pets_collection_report.json'),report);
 return report;
}

async function main(){
 const opt=options();if(opt.test)return selfTest();
 const exe=browserPaths().find(x=>fs.existsSync(x));if(!exe)throw Error('Chrome or Edge not found');
 let puppet;try{puppet=require('puppeteer-core')}catch{throw Error('Run npm install inside sync folder')}
 const root=path.join(__dirname,'collected_data'),output=runDirectory(root,'pets');
 const progressPath=path.join(root,'pet_full_progress_v2.json');
 const lockPath=progressPath+'.lock';
 const lock=opt.resume?fs.openSync(lockPath,'wx'):null;
 let interrupted=false;
 const stop=()=>{interrupted=true};
 process.on('SIGINT',stop);
 process.on('SIGTERM',stop);
 try{
  if(lock!==null)fs.writeFileSync(lock,String(process.pid));
  const state=opt.resume?checkpointLoad(progressPath):{results:{},failures:{}};
  const errors=[];
  let listing={found:new Map(),errors:[],end:'not-started',pagesRead:0,declaredTotal:null};
  let browser;
  try{
   browser=await puppet.launch({executablePath:exe,headless:false,defaultViewport:{width:1280,height:900},args:['--no-first-run']});
   const page=await browser.newPage();page.setDefaultNavigationTimeout(45000);
   listing=await discover(page,{...opt,interrupted:()=>interrupted});
   if(listing.end!=='access-denied'){
    const items=[...listing.found].slice(0,opt.limit);
    let visited=0;
    for(const [url,expectedName] of items){
     if(interrupted)break;
     const id=sourceId(url);
     if(state.results[id])continue;
     let stop=false;
     try{
      await openDetail(page,url);
      const parsed=petRecord(await browserDetail(page),expectedName,url);
      if(parsed.error)throw Error(parsed.error);
      state.results[id]=parsed;delete state.failures[id];
      console.log(expectedName+' ['+id+'] OK');
     }catch(error){
      stop=error.stopCollection===true;
      const failure={scope:'detail',url,sourceId:id,name:expectedName,error:error.message};
      state.failures[id]=failure;errors.push(failure);
      console.error(expectedName+' ['+id+'] '+error.message);
     }
     state.updatedAt=new Date().toISOString();
     if(opt.resume)atomicJson(progressPath,state);
     visited++;
     if(visited%25===0)saveExports(output,state,listing,opt,errors,true);
     if(stop)break;
     await delay(opt.delay);
    }
   }
  }catch(error){errors.push({scope:'run',error:error.message})}
  finally{
   if(browser){try{await browser.close()}catch(error){errors.push({scope:'close',error:error.message})}}
  }
  if(interrupted)errors.push({scope:'run',error:'interrupted'});
  const report=saveExports(output,state,listing,opt,errors);
  console.log('Report: '+path.join(output,'pets_collection_report.json'));
  console.log('Verified '+report.verified+'/'+report.selected+' · '+report.listingEnd);
  if(opt.resume?!report.completed:(!report.selected||report.errors.length||report.verified!==report.selected))process.exitCode=2;
 }finally{
  process.off('SIGINT',stop);
  process.off('SIGTERM',stop);
  if(lock!==null){fs.closeSync(lock);fs.unlinkSync(lockPath)}
 }
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={petRecord,extractStats,parseTextMeta,canonical,normalizeGrade,normalizeRide,saveExports,browserDetail};
