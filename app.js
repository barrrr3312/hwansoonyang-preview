const $=id=>document.getElementById(id), app=$('app'), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), num=n=>Number(n).toLocaleString('ko-KR'), load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};let page='home',role=Number(load('role',0))||0,floor=10,live=false,petQuery='',element='',grade='',limit=40,cat='전체',posts=load('posts',[]),raid=load('raid',null),mode=0,stage=0,levels=[140,140,140,140,140];
const rebirthDefaults = [
  [[100, 4, 0], [98, 4, 0], [102, 3, 0], [103, 3, 0], [101, 2, 0]],
  [[4, 4, 0], [4, 4, 0], [3, 3, 0], [3, 3, 0], [2, 2, 0]],
];
const rebirthAllocations = rebirthDefaults.map(rows => rows.map(row => row.slice()));

function restoreRebirthDefaults() {
  levels = [140, 140, 140, 140, 140];
  rebirthAllocations[mode] = rebirthDefaults[mode].map(row => row.slice());
}
const colors=['#4ADE80','#60A5FA','#F87171','#FACC15'],els=['지','수','화','풍'],roles=['전체','1순','2순','3순','1완','2완'];const base=[[10,'수',['홉킨스(보스) 무지개'],['카라쿠(왼쪽) 무지개','카라쿠(오른쪽) 무지개'],0,'카라쿠 두마리>보스>개피'],[20,'수',['적 오로라'],['헷지(왼쪽) 무지개','헷지(오른쪽) 무지개'],0,'헷지 두마리>보스>개피'],[30,'지',[],[],0,'아라 두마리>보스>개피'],[40,'지',[],[],0,'매그노>보스>개피'],[50,'수',['마그노(보스 왼쪽) 무지개'],[],0,'마그노>머그노>매트노>개피'],[60,'수',[],[],0,'보투케스 두마리>보스>개피'],[70,'지',['오로라'],['혈기노 무지개'],1,'혈기노>라이쿠스>개피'],[80,'지',['보스 무지개','앞 비노 무지개'],['잔비노 무지개','뒤 비노 무지개'],2,'잔비노>기노>보스>개피'],[90,'수',[],['자피온 무지개'],2,'자피온>킹고르>뒷줄>개피'],[100,'수',['본드래곤(왼쪽) 무지개','아이스드래곤 무지개'],['본드래곤(오른쪽) 무지개','어스드래곤 무지개'],2,'본드래곤>뒷줄>개피'],[101,'지',['오로라','스노볼 무지개'],['엘크 무지개','카무르 무지개','케라스 무지개'],3,'멍클>엘크>개피']];if(!raid)raid=base;
const btn=(s,fn,a=false)=>`<button class="${a?'active':''}" onclick="${esc(fn)}">${s}</button>`;function toast(s){let e=document.createElement('div');e.className='toast';e.textContent=s;document.body.append(e);setTimeout(()=>e.remove(),1800)}
let activeScreen={page:'home'};
let activeScreenDialog=null;

function go(p){
  if(activeScreen.page===p&&activeScreen.petIndex===undefined&&!activeScreen.overlay){
    scrollTo(0,0);
    return;
  }
  navigateScreen({page:p});
}

function openPetDetail(i){
  navigateScreen({page:'pets',petIndex:i});
}

function openScreenOverlay(overlay){
  navigateScreen({...activeScreen,overlay},window.scrollY);
}

function closeScreenDialog(dialog){
  if(dialog===activeScreenDialog)history.back();
  else dialog.close();
}

function navigateScreen(next,scroll=0){
  history.replaceState({...history.state,hwansoonyang:activeScreen,scroll:window.scrollY},'');
  history.pushState({hwansoonyang:next,scroll},'');
  restoreScreen(next,scroll);
}

function restoreScreen(next,scroll=0){
  if(activeScreenDialog){
    activeScreenDialog.close();
    activeScreenDialog.remove();
    activeScreenDialog=null;
  }
  const previous=activeScreen;
  activeScreen=next;
  if(page!==next.page||previous.petIndex!==next.petIndex){
    page=next.page;
    live=false;
    if(next.petIndex!==undefined&&PETS[next.petIndex])detail(next.petIndex);
    else render();
  }
  scrollTo(0,scroll);
  const overlay=next.overlay;
  if(overlay?.kind==='post'&&posts[overlay.index]?.pub)activeScreenDialog=show040(posts[overlay.index]);
  if(overlay?.kind==='builtinPost')activeScreenDialog=showBuiltInPost040(overlay.id);
  if(overlay?.kind==='notice')activeScreenDialog=modal(overlay.message);
  if(overlay?.kind==='preview'&&draft040)activeScreenDialog=show040(draft040,true);
  activeScreenDialog?.addEventListener('cancel',event=>{
    event.preventDefault();
    closeScreenDialog(event.currentTarget);
  });
}

function restoreHistoryEntry(state){
  restoreScreen(state?.hwansoonyang??{page:'home'},state?.scroll);
}

document.addEventListener('DOMContentLoaded',()=>{
  history.scrollRestoration='manual';
  if(history.state?.hwansoonyang)restoreHistoryEntry(history.state);
  else history.replaceState({...history.state,hwansoonyang:activeScreen,scroll:0},'');
  window.addEventListener('popstate',event=>restoreHistoryEntry(event.state));
});

function render(){document.body.classList.toggle('live',live);$('nav').innerHTML=[['home','⌂ 홈'],['pets','▤ 도감'],['rank','♜ 랭킹'],['calc','▦ 계산기'],['guide','▧ 공략']].map(([p,n])=>btn(n,`go('${p}')`,page===p)).join('');({home,pets,rank,calc,guide,raid:raidPage,iceRaid:()=>builtInRaidPage040(),iceUndine:()=>builtInRaidPage040(),iceMephino:()=>builtInRaidPage040(),iceHetia:()=>builtInRaidPage040(),weeklyMekentar:()=>builtInRaidPage040(),weeklyMermaid:()=>builtInRaidPage040(),weeklyMegaKaki:()=>builtInRaidPage040(),admin,sale,rebirth}[page]||home)()}
function home(){app.innerHTML=`<img class="banner" src="banner.png" alt="환수냥이"><section><h2>모험을 시작하세요</h2><div class="grid">${[['pets','페트 도감'],['rank','명예의 전당'],['rebirth','환포 계산기'],['sale','페트 판매 계산기'],['guide','모험가의 지침서'],['raid','라돈타 실전 공략']].map(([p,n])=>btn(n,`go('${p}')`)).join('')}</div></section><small>도감 ${cataloguePets_050.length}종</small>`}

const HANGUL_INITIALS='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const INITIAL_SEARCH_HINT='초성으로만 검색 가능 ex)ㅇㄱㄹ';

function nameSearch(query){
  const keyword=query.trim().normalize('NFC').toLocaleLowerCase();
  const initials=[...keyword.replace(/\s/g,'')].map(char=>{
    const code=char.charCodeAt(0);
    return code>=0x1100&&code<=0x1112?HANGUL_INITIALS[code-0x1100]:char;
  });
  const searchByInitials=initials.length>0&&initials.every(char=>HANGUL_INITIALS.includes(char));
  const initialKeyword=initials.join('');
  return name=>{
    const normalized=name.normalize('NFC').toLocaleLowerCase();
    if(normalized.includes(keyword))return true;
    if(!searchByInitials)return false;
    const nameInitials=[...normalized.replace(/\s/g,'')].map(char=>{
      const code=char.charCodeAt(0);
      return code>=0xAC00&&code<=0xD7A3?HANGUL_INITIALS[Math.floor((code-0xAC00)/588)]:char;
    }).join('');
    return nameInitials.includes(initialKeyword);
  };
}
function petCards(){const matchesName=petNameSearch_050(petQuery);let list=PETS.map((p,i)=>[p,i]).filter(([p])=>cataloguePetSet_050.has(p)&&matchesName(p[0])&&(!element||Number(p[10+els.indexOf(element)])>0)&&(!grade||p[15]===grade));$('petlist').innerHTML=`<small>${list.length}종</small>`+list.slice(0,limit).map(([p,i])=>`<section onclick="openPetDetail(${i})" style="cursor:pointer"><div class="line"><strong>${esc(p[0])}</strong><small>${manualPets_050.has(p)?'수동 등록·추정치':esc(p[15])}</small></div>${bar(p)}<small>${manualPets_050.has(p)?'공방순 합산 성장률':esc(p[16])+' · 총성장'} ${Number(p[9]).toFixed(3)}</small></section>`).join('')+(list.length>limit?btn('더 보기','limit+=40;petCards()'):'')}
function bar(p){return `<div class="bar">${els.map((e,i)=>`<span style="width:${Number(p[10+i]||0)*10}%;background:${colors[i]}"></span>`).join('')}</div><div>${els.map((e,i)=>p[10+i]?`<span style="color:${colors[i]};margin-right:10px">${e} ${esc(p[10+i])}</span>`:'').join('')}</div>`}function pets(){app.innerHTML=`<h1>페트 도감</h1><input aria-label="페트 이름 검색" aria-describedby="initial-search-hint" placeholder="페트 이름 검색" value="${esc(petQuery)}" oninput="petQuery=this.value;limit=40;petCards()"><small id="initial-search-hint" class="muted">${INITIAL_SEARCH_HINT}</small><div class="roles">${['',...els].map(e=>btn(e||'전체',`element='${e}';pets()`,element===e)).join('')}</div><select onchange="grade=this.value;petCards()"><option value="">모든 판매등급</option>${[...new Set(cataloguePets_050.map(p=>p[15]).filter(Boolean))].map(g=>`<option ${g===grade?'selected':''}>${esc(g)}</option>`).join('')}</select><div id="petlist"></div>`;petCards()}
function detail(i){let p=PETS[i];const manual=manualPets_050.has(p);app.innerHTML=`${btn('← 도감','history.back()')}<h1>${esc(p[0])}</h1><section>${bar(p)}${manual?'<p>수동 등록·추정치</p><p>기준 초기치 / S급 추정 성장률</p>':`<p>획득처: ${esc(p[16])}</p><p>${esc(p[14])} · ${esc(p[15])}</p>`}<div class="stats">${['공','방','순','체'].map((s,j)=>`<div>${s}<h3>${p[j+1]}</h3><small>${Number(p[j+5]).toFixed(3)}</small></div>`).join('')}</div><p>${manual?'공방순 합산 성장률':'총성장'} ${Number(p[9]).toFixed(3)}</p></section><section><h2>${manual?'레벨별 S급 추정 능력치':'정석 능력치'}</h2><label>레벨<input id="pl" type="number" min="1" value="140" oninput="baseline(${i})"></label><div id="baseline"></div></section>${manual?'':'<section><h2>동일 페트 랭킹</h2><small>실시간 데이터 연동 전</small></section>'}`;baseline(i)}function baseline(i){let p=PETS[i],l=Math.max(1,Number($('pl').value)||1);$('baseline').innerHTML='<div class="stats">'+['공','방','순','체'].map((s,j)=>`<div>${s}<h3>${Math.trunc(p[j+1]+p[j+5]*(l-1))}</h3></div>`).join('')+'</div>'}
function rank(){app.innerHTML=`<h1>명예의 전당</h1><section><h2>동일 페트별 랭킹</h2><small>실시간 랭킹은 아직 연결되지 않았습니다. 아래는 제공된 라고고 공략 화면의 예시 기록입니다.</small><details><summary>라고고 · 전투력 TOP 3 (예시)</summary>${[['키아나',142,284,236,219,1425],['발리',141,280,236,217,1420],['오리다요',140,280,234,215,1412]].map((r,i)=>`<section><strong>${i+1}. ${r[0]} Lv.${r[1]}</strong><p class="big">${r[2]+r[3]+r[4]+r[5]/4}</p><div class="stats">${r.slice(2).map((v,j)=>`<div>${['공','방','순','체'][j]}<br>${v}</div>`).join('')}</div></section>`).join('')}</details></section>`}
function calc(){app.innerHTML=`<h1>계산기</h1><section class="grid">${btn('환포 계산기',"go('rebirth')")}${btn('페트 판매 계산기',"go('sale')")}</section>`}let sl=100,sg=10;function sale(){app.innerHTML=`<h1>페트 판매 계산기</h1><section><label>판매 등급</label><div class="roles">${[[10,'일반등급'],[30,'2등급'],[50,'1등급']].map(([v,n])=>btn(n,`sg=${v};sale()`,sg===v)).join('')}</div></section><section style="border:1px solid #EDCB90"><label>판매 레벨</label><div class="levelrow">${btn('−','sl=Math.max(1,sl-1);sale()')}<input type="number" min="1" max="${XP.length+1}" style="font-size:32px;text-align:center" value="${sl}" oninput="sl=Number(this.value);saleResult()">${btn('+','sl=Math.min(XP.length+1,sl+1);sale()')}</div><div class="roles">${[80,90,100,110,120].map(v=>btn(v,`sl=${v};sale()`,sl===v)).join('')}</div></section><section id="saleout"></section>`;saleResult()}function saleResult(){let x=XP.slice(0,sl-1).reduce((a,b)=>a+b,0),price=sg*(sl*sl+sl-1);$('saleout').innerHTML=Number.isInteger(sl)&&sl>=1&&sl<=XP.length+1?`<small>예상 판매가격</small><div class="big">${num(price)} ST</div><p>누적 경험치 ${num(x)}</p><p>예상 사냥시간 ${(x/8000000).toFixed(2)}시간</p><p>시간당 판매금액 ${x?num(Math.round(price/(x/8000000))):'—'} ST</p><div class="stats grades">${[10,30,50].map((g,i)=>`<div>${['일반등급','2등급','1등급'][i]}<br>${num(g*(sl*sl+sl-1))}</div>`).join('')}</div><small>시간당 800만 경험치 기준 · Lv.1부터 · 순수익 아님</small>`:'지원 레벨 범위를 확인하세요.'}
function rebCalc(){let prev=20,carry=[0,0,0,0],sumLv=0;return levels.map((l,i)=>{let total=prev+3*(l-1),a=rebirthAllocations[mode][i],s=mode===0?[a[0],a[1],a[2],total-a[0]-a[1]-a[2]]:[a[0],total-a[0]-a[1]-a[2],a[2],a[1]],real=s.map((v,j)=>v+carry[j]);sumLv+=l;let k=Math.trunc(total/12+20*(i+1)/4+(sumLv-85*(i+1))/4),den=real.reduce((a,b)=>a+b,0),raw=real.map(v=>Math.trunc((v/den*k+.5)*100)/100),ap=raw.map(Math.trunc);carry=raw.map((v,j)=>v-ap[j]);prev=ap.reduce((a,b)=>a+b,0)+10*(i+1);return {s,k,prev,ap,total}})}

const rebirthGoals = [66, 98, 130, 161, 192];

function rebirth() {
  app.innerHTML = `<div id="rebirth-planner">
    <h1>환포 계산기</h1>
    <p class="lead">1~5환 만포 플랜</p>
    <div class="types" role="group" aria-label="캐릭터 유형">
      <button type="button" data-mode="0" aria-pressed="true">순캐</button>
      <button type="button" data-mode="1" aria-pressed="false">완캐</button>
    </div>
    <section class="hero" aria-label="최종 5환 예상 결과">
      <div><div class="hero-label">5환 예상 환포</div><div class="score"><output id="rebirth-final-score"></output> <span>/ 192</span></div></div>
      <output id="rebirth-final-status" class="verdict" aria-live="polite"></output>
    </section>
    <section class="steps">
      <h2>환차별 예상 환포</h2>
      <div class="rebirth-stages" id="rebirth-stages" role="group" aria-label="수정할 환차"></div>
    </section>
    <section class="editor" aria-labelledby="rebirth-editor-title">
      <div class="editor-head"><h2 id="rebirth-editor-title">1환 스탯 배분</h2><p>목표 <strong id="rebirth-stage-target">66</strong> 환포</p></div>
      <div class="section-row">
        <label>환생 레벨<input id="rebirth-level" type="number" inputmode="numeric" min="1" step="1" required></label>
        <p>배분 가능 <output id="rebirth-total"></output></p>
      </div>
      <div class="fields">
        <label><span>체력</span><input id="rebirth-alloc-0" type="number" inputmode="numeric" min="0" step="1" required></label>
        <label><span id="rebirth-manual-label">완력</span><input id="rebirth-alloc-1" type="number" inputmode="numeric" min="0" step="1" required></label>
        <label><span>건강</span><input id="rebirth-alloc-2" type="number" inputmode="numeric" min="0" step="1" required></label>
        <label><span id="rebirth-auto-label">순발 자동</span><output id="rebirth-auto" class="auto-value"></output></label>
      </div>
      <p id="rebirth-local-status" class="rebirth-local-status" aria-live="polite"></p>
      <details><summary>상세 계산 과정</summary><p id="rebirth-detail"></p><p>환생 퀘스트 20점/환 기준</p></details>
    </section>
    <div class="actions"><button type="button" id="rebirth-reset">기본값 복원</button><button type="button" id="rebirth-copy">1~5환 결과 복사</button></div>
    <p id="rebirth-feedback" class="rebirth-feedback" role="status"></p>
  </div>`;
  const planner = $('rebirth-planner');
  const goals = rebirthGoals;
  const allocationInputs = [0, 1, 2].map(index => $('rebirth-alloc-' + index));
  const modeButtons = [...planner.querySelectorAll('[data-mode]')];
  const stageButtons = goals.map((_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<span>' + (index + 1) + '환</span><strong></strong>';
    button.addEventListener('click', () => { stage = index; showInputs(); update(); });
    $('rebirth-stages').append(button);
    return button;
  });

  function showInputs() {
    $('rebirth-level').value = levels[stage];
    allocationInputs.forEach((input, index) => {
      input.value = rebirthAllocations[mode][stage][index];
    });
    $('rebirth-manual-label').textContent = mode ? '순발' : '완력';
    $('rebirth-auto-label').textContent = mode ? '완력 자동' : '순발 자동';
    $('rebirth-editor-title').textContent = (stage + 1) + '환 스탯 배분';
    $('rebirth-stage-target').textContent = goals[stage];
    modeButtons.forEach((button, index) => button.setAttribute('aria-pressed', index === mode));
    $('rebirth-feedback').textContent = '';
  }

  function readResults() {
    const rows = rebCalc();
    let valid = true;
    return rows.map((row, index) => {
      valid = valid && Number.isSafeInteger(levels[index]) && levels[index] >= 1
        && row.s.every(value => Number.isSafeInteger(value) && value >= 0)
        && Number.isSafeInteger(row.prev);
      return valid ? row : null;
    });
  }

  function difference(actual, target) {
    if (actual === target) return '목표 달성';
    const delta = actual - target;
    return Math.abs(delta) + (delta < 0 ? '점 부족' : '점 초과');
  }

  function update() {
    const rows = readResults();
    const current = rows[stage];
    const final = rows[4];
    $('rebirth-final-score').textContent = final?.prev ?? '—';
    $('rebirth-final-status').textContent = final ? difference(final.prev, goals[4]) : '입력 확인';
    $('rebirth-final-status').dataset.state = !final || final.prev !== goals[4] ? 'warn' : 'good';
    stageButtons.forEach((button, index) => {
      const result = rows[index]?.prev ?? '—';
      button.setAttribute('aria-pressed', index === stage);
      button.setAttribute('aria-label', (index + 1) + '환, 예상 환포 ' + result);
      button.querySelector('strong').textContent = result;
    });
    $('rebirth-total').textContent = current?.total ?? (stage === 0 && $('rebirth-level').validity.valid ? 20 + 3 * (levels[0] - 1) : '—');
    $('rebirth-auto').textContent = current ? current.s[mode ? 1 : 3] : '—';
    $('rebirth-local-status').textContent = current ? current.prev + ' 환포 · ' + difference(current.prev, goals[stage])
      : '현재 또는 이전 환차의 레벨과 스탯 배분을 확인해 주세요.';
    $('rebirth-local-status').dataset.state = !current || current.prev !== goals[stage] ? 'warn' : 'good';
    $('rebirth-detail').textContent = current ? '환포계수 ' + current.k + ' · 적용 환포(체/완/건/순) ' + current.ap.join(' / ') : '유효한 값을 입력하면 계산 과정이 표시됩니다.';
  }

  modeButtons.forEach((button, index) => button.addEventListener('click', () => {
    mode = index;
    showInputs();
    update();
  }));
  $('rebirth-level').addEventListener('input', event => {
    levels[stage] = event.target.valueAsNumber;
    update();
  });
  allocationInputs.forEach((input, index) => input.addEventListener('input', event => {
    rebirthAllocations[mode][stage][index] = event.target.valueAsNumber;
    update();
  }));
  $('rebirth-reset').addEventListener('click', () => {
    restoreRebirthDefaults();
    showInputs();
    update();
    $('rebirth-feedback').textContent = '선택한 캐릭터 유형의 기본 스탯과 환생 레벨을 복원했어요.';
  });
  $('rebirth-copy').addEventListener('click', async () => {
    const rows = readResults();
    if (rows.some(row => !row)) {
      $('rebirth-feedback').textContent = '입력값을 확인한 후 복사해 주세요.';
      return;
    }
    try {
      await navigator.clipboard.writeText(rows.map((row, index) => (index + 1) + '환: ' + row.prev).join('\n'));
      $('rebirth-feedback').textContent = '1~5환 결과를 복사했어요.';
    } catch {
      $('rebirth-feedback').textContent = rows.map((row, index) => (index + 1) + '환 ' + row.prev).join(' · ');
    }
  });
  showInputs();
  update();
}

function guide(){app.innerHTML=`<h1>모험가의 지침서</h1><section class="grid">${['전체','레이드','라돈타','아이템','퀘스트','기타 TIP'].map(c=>btn(c,`cat='${c}';guide()`,cat===c)).join('')}</section><section>${btn('라돈타 실전 공략 바로가기',"go('raid')")}</section><section><h2>필수 공략</h2>${btn('신규 유저 육성 가이드',"toast('작성 중입니다')")}</section>${posts.filter(p=>p.pub&&(cat==='전체'||p.cat===cat)).map(p=>`<section><small>${esc(p.cat)}</small><h2>${esc(p.title)}</h2><div style="white-space:pre-wrap">${esc(p.body)}</div></section>`).join('')||'<section class="muted">등록된 공략이 없습니다.</section>'}`}
function raidDamageOrder(order){
  return `<section><h2 style="color:#F87171">딜 순서</h2>${order.split('>').map((s,j)=>`<div class="turn"><strong style="color:${j===0?'#F87171':'inherit'}">${j+1}. ${esc(s)}</strong></div>`).join('')}</section>`;
}
function setRaidRole(j){role=j;raidPage();save("role",j)} let wake;async function toggleLive(){live=!live;if(live){if(!role)role=1;try{wake=await navigator.wakeLock.request('screen')}catch{}}else{try{await wake?.release()}catch{}}raidPage();document.body.classList.toggle('live',live)}function raidPage(){let p=raid.find(r=>r[0]===floor),i=raid.indexOf(p),e=p[1],col=e==='지'?colors[0]:colors[1];app.innerHTML=`<div class="line"><h1>라돈타 공략</h1>${btn(live?'실전 종료':'실전 모드','toggleLive()',live)}</div>${live?'':`<section><details><summary>권장 파티 및 준비물 · 3순 2완</summary><p>순캐: 찍순 평균 450 이상 추천, 방탑 권장, 지/수 딜펫 각각 1마리</p><p>말린청어알, 각성제, 수호부적, 지/수우대, 오로라, 무지개. 속성목걸이 강력 추천.</p><p>완캐: 지/수 속성템, 지/수 탱펫 각각 1마리</p></details></section>`}<div class="sticky"><div class="roles">${roles.map((r,j)=>live&&j===0?'':btn(r,`setRaidRole(${j})`,role===j)).join('')}</div>${live?`<select onchange="floor=Number(this.value);raidPage()">${raid.map(r=>`<option value="${r[0]}" ${floor===r[0]?'selected':''}>${r[0]}층 · ${r[1]}속성</option>`).join('')}</select>`:`<div class="floors" style="margin-top:8px">${raid.map(r=>btn(`${r[0]}층<br><small style="color:${r[1]==='지'?colors[0]:colors[1]}">${r[1]}속성</small>`,`floor=${r[0]};raidPage()`,floor===r[0])).join('')}</div>`}</div><section><div class="line"><h2>${floor}층 · ${roles[role]}</h2><strong style="color:${col}">${e}속성</strong></div>${[1,2,3].filter(j=>!role||role===j).map(j=>{let steps=j===1?[e+'우대']:p[j],rep=j===1?'은혜':`${j-1}완 탱펫에 수호`,renew=j===1?e+'우대':j===2?'은혜':'1순 기력회복 (아부의 물)';return `<h3>${j}순</h3>${steps.map((s,k)=>`<div class="turn"><small>${k+1}턴</small><strong>${esc(s)}</strong></div>`).join('')}<div class="turn"><small>${steps.length+1}턴 이후</small><strong>${rep}</strong></div><div class="turn" style="border:1px solid #EDCB90"><small>우대 잔여 1턴</small><strong style="color:#EDCB90">${renew}</strong></div>`}).join('')}${!role||role>=4?`<h3>${role?roles[role]:'1완 · 2완'}</h3><p>${e}속성 탱펫 운용</p><strong>${p[4]?`1${p[4]>1?'~'+p[4]:''}턴 가드${floor>=100?' 권장':''}`:'별도 가드 지시 없음'}</strong>`:''}</section>${raidDamageOrder(p[5])}<div class="grid">${i?btn('← '+raid[i-1][0]+'층',`floor=${raid[i-1][0]};raidPage();scrollTo(0,0)`):'<span></span>'}${i<raid.length-1?btn(raid[i+1][0]+'층 →',`floor=${raid[i+1][0]};raidPage();scrollTo(0,0)`,true):''}</div>`}
let editing=-1;function admin(){app.innerHTML=`<h1>관리자 · 로컬 테스트</h1><section><small>인증 및 서버 연동 전입니다. 이 브라우저에만 저장됩니다. 공개 서버에 관리자 기능을 그대로 배포하지 마세요.</small></section><section><h2>공략 작성</h2><label>카테고리<select id="ac">${['레이드','라돈타','아이템','퀘스트','기타 TIP'].map(c=>`<option>${c}</option>`).join('')}</select></label><label>제목<input id="at"></label><label>본문<textarea id="ab" rows="6"></textarea></label><div class="grid">${btn('임시저장','postSave(false)')}${btn('공개 등록','postSave(true)',true)}</div>${posts.map((p,i)=>`<div class="line"><span>${esc(p.title)} · ${p.pub?'공개':'임시'}</span>${btn('수정',`postEdit(${i})`)}${btn('삭제',`postDelete(${i})`)}</div>`).join('')}</section><section><h2>라돈타 데이터 관리</h2><select id="af" onchange="adminRaid()">${raid.map(r=>`<option>${r[0]}</option>`).join('')}</select><div id="ar"></div></section>`;adminRaid()}function postSave(pub){let p={cat:$('ac').value,title:$('at').value.trim(),body:$('ab').value,pub};if(!p.title||pub&&!p.body.trim())return toast('제목과 본문을 확인하세요');if(editing<0)posts.unshift(p);else posts[editing]=p;editing=-1;save('posts',posts);admin();toast('로컬 저장 완료')}function postEdit(i){editing=i;let p=posts[i];$('ac').value=p.cat;$('at').value=p.title;$('ab').value=p.body}function postDelete(i){if(confirm('삭제할까요?')){posts.splice(i,1);save('posts',posts);editing=-1;admin()}}function adminRaid(){let p=raid.find(r=>r[0]===Number($('af').value));$('ar').innerHTML=`<label>속성<select id="ae"><option ${p[1]==='지'?'selected':''}>지</option><option ${p[1]==='수'?'selected':''}>수</option></select></label><label>2순 초반 행동 (한 줄 한 턴)<textarea id="aa">${esc(p[2].join('\n'))}</textarea></label><label>3순 초반 행동<textarea id="ab3">${esc(p[3].join('\n'))}</textarea></label><label>가드 턴 수<input id="ag" type="number" min="0" max="3" value="${p[4]}"></label><label>딜 순서 ( &gt; 구분)<textarea id="ad">${esc(p[5])}</textarea></label>${btn('층별 공략 저장','raidSave()',true)}`}function raidSave(){let p=raid.find(r=>r[0]===Number($('af').value));p[1]=$('ae').value;p[2]=$('aa').value.split('\n').filter(s=>s.trim());p[3]=$('ab3').value.split('\n').filter(s=>s.trim());p[4]=Math.max(0,Math.min(3,Number($('ag').value)||0));p[5]=$('ad').value;save('raid',raid);toast('로컬 저장 완료')}
render();
