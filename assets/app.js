'use strict';
const compareKeys=new Set();
const areas=[100,120,140];
function byArea(a){
  const rows=complexes[bKey].rows.filter(r=>r.area===a);
  return {...summarize(rows),total:median(rows.map(r=>r.price))};
}
function popupHtml(d){
  return '<div class="detail"><h3>'+esc(d.nameKr)+'</h3><small>'+esc(d.nameEn)+'</small><p>'+esc(d.unitsLabel)+' · '+esc(d.buildings||'동수 미확인')+'</p><b>'+money(d.iqd)+' / ㎡</b>　'+d.sampleCount+'건'+(d.sampleCount<5?' · 표본 부족':'')+
    '<p>'+esc(scopeName())+' · 최근 '+$('days').value+'일</p>'+
    d.rows.map(r=>'<p>'+link(linkFor(r),r.created+'　'+r.area+'㎡　'+money(r.price))+'</p>').join('')+
    '<p>'+(d.infoSources||[]).map(s=>link(s.url,s.label)).join('<br>')+'</p></div>';
}
function renderCards(){
  const b=complexes[bKey];
  $('cards').innerHTML=areas.map(a=>{
    const d=byArea(a),ref=a*b.officialIqd;
    return '<article><div class="card-top"><h3>'+a+'<small> ㎡</small></h3><span>'+(!d.sampleCount?'표본 없음':d.sampleCount+'건'+(d.sampleCount<5?' · 참고':''))+'</span></div>'+
      '<p class="num">'+(d.total?money(d.total):'—')+'</p><div class="pair"><span>㎡당 호가</span><b>'+money(d.iqd)+'</b></div>'+
      '<div class="pair"><span>기준 분양가</span><b>'+money(ref)+'</b></div><div class="pair"><span>분양가 대비</span><b class="accent">'+percent(delta(d.total,ref))+'</b></div>'+
      '<div class="card-bottom">'+(d.sampleCount?link(linkFor(d.rows[0]),'최근 등록 '+d.last):'조건에 맞는 매물이 없습니다')+'</div></article>';
  }).join('');
  $('policy').innerHTML='매매 호가 중앙값 · 실거래가 미확인　/　'+link('https://964media.com/296624/','2025년 등록자 기준 분양가')+'　㎡당 990,000 IQD (발표 기준 $750) · 화면은 설정 환율로 일괄 환산'+
    ($('scope').value==='strict'?'':'<br><b class="accent">조건 미확인 매물을 포함합니다. 현금·완납 또는 총매매가로 확인된 것은 아닙니다.</b>');
  $('audit-title').textContent='매물 검증 내역　최근 '+$('days').value+'일 · '+recent.length+'건 중 '+included.length+'건 반영　/　비스마야 '+b.sampleCount+'건';
  const previous=ledger.weeks.at(-2);
  const previousIDs=new Set((previous?.refs||[]).map(i=>ledger.versions[i].id));
  const added=latest.refs.map(i=>ledger.versions[i]).filter(r=>!previousIDs.has(r.id)&&accept(r,'strict'));
  const summary=previous?'직전 수집일 '+previous.date+' 대비 새로 확인한 현금·완납 매물 '+added.length+'건':'첫 수집 기준 총 '+latest.count+'건 중 현금·완납 검증 통과 '+latest.cash+'건';
  const history=ledger.weeks.slice(-13).reverse().map(w=>[w.date,w.count,w.cash,w===ledger.weeks[0]?'기준일':w.added,w.changed,w.removed]);
  $('audit-body').innerHTML='<p><b>'+summary+' · 전체 등록 기간</b></p><div class="scroll">'+table(['확인일','검토','기본 통과','신규 ID','변경','미노출'],history)+'</div><p class="note">Ibaity 승인·활성 매매 매물의 금액과 면적, 위치, 결제 조건을 검사합니다. 기본값은 상세 원문과 일치하는 현금·완납 명시 건입니다. 계약 체결과 실제 잔금 납부 여부는 확인할 수 없습니다. 검토용은 조건 미기재·중복 의심·이상치를 포함합니다.</p><div class="scroll">'+
    table(['등록일','단지 또는 지역','면적','호가','판정','반영','원문'],recent.slice().sort((a,b)=>Number(included.includes(b))-Number(included.includes(a))||Number(b.key===bKey)-Number(a.key===bKey)).map(r=>[r.created,esc(complexes[r.key]?.nameKr||districts[r.region]?.nameKr||'미확인'),r.area+'㎡',money(r.price),esc(reasons[r.flag||r.terms]||'확인 필요')+(r.related?' · '+esc(r.related):''),included.includes(r)?'반영':'제외',link(linkFor(r),r.id)]))+'</div>';
}
function renderList(){
  const nat=activeMode==='national', reg=activeMode==='region', src=items();
  $('metric').hidden=$('quality-filter').hidden=nat;
  $('metric').querySelector('[value=units]').disabled=reg;
  const qualify=d=>({all:true,none:!d.sampleCount,rank:d.sampleCount>=config.minimumRank,limited:d.sampleCount>0&&d.sampleCount<config.minimumRank})[$('quality-filter').value];
  visibleKeys=Object.keys(src).filter(k=>nat||qualify(src[k]));
  const tier=d=>d.sampleCount>=config.minimumRank?0:d.sampleCount?1:2;
  visibleKeys.sort((a,b)=>{
    const x=src[a][nat?'usd':'iqd'],y=src[b][nat?'usd':'iqd'];
    if(Number.isFinite(x)!==Number.isFinite(y))return Number.isFinite(x)?-1:1;
    if(Number.isFinite(x)&&x!==y)return y-x;
    return src[a].nameKr.localeCompare(src[b].nameKr,'ko');
  });
  $('list-panel-count').textContent=visibleKeys.length+' / '+Object.keys(src).length;
  $('view-section-title').textContent=nat?'이라크 주별 시세':reg?'바그다드 지역별 시세':'바그다드 아파트 단지별 시세';
  $('view-section-note').textContent=nat?config.nationalDate+' 기준 Ibaity 가격 범위 중간값 · 인구는 2024년 총조사 · 상단 매물 필터 미적용':
    (reg?'단지별 ㎡당 호가 중앙값의 중앙값':'단지별 ㎡당 호가 중앙값')+' · 최근 '+$('days').value+'일 · '+scopeName()+' · 표본 등급 A 20건 이상, B 10–19건, C 5–9건, D 1–4건 · ㎡당 호가 높은 순 · 5건 미만은 순위 제외(참고)';
  $('list-panel-title').textContent=nat?'이라크 주별 자료':reg?'지역별 아파트':'아파트 단지';
  $('map-panel-count').textContent=nat?'주도 기준 대표 위치':'진한 주황색일수록 높은 값 · 회색은 자료 없음';
  let rank=0;
  $('district-list').innerHTML=visibleKeys.map(k=>{
    const d=src[k];
    const detail=nat?'인구 '+nfmt(d.population/10000)+'만명 · 가구당 '+d.avgHouseholdSize+'명 · 천 명당 주택 '+d.housingPer1000+'호':
      d.sampleCount+'건'+(reg?' · '+d.groupCount+'개 단지':'')+(d.last?' · '+d.last:'')+(d.grade==='—'?'':' · '+d.grade+'등급');
    return '<button class="district-row'+(selectedHistoryKey===k?' active':'')+'" data-key="'+k+'"><small>'+(!nat&&tier(d)?'–':String(++rank).padStart(2,'0'))+'</small><span>'+esc(d.nameKr)+'<small>'+esc(detail)+'</small></span><b>'+(nat?money(d.usd*RATE):metricLabel(d))+'</b></button>';
  }).join('')||'<p class="empty">조건을 충족하는 표본이 없습니다.</p>';
  $('district-list').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    if(mapUI)mapUI.select(b.dataset.key);
    else{selectedHistoryKey=b.dataset.key;renderTrend()}
  });
}
function sortedCompareKeys(){
  const mode=$('compare-sort').value||'iqd:desc';
  const [field,direction]=mode.split(':');
  return orderedComplexKeys.filter(k=>compareKeys.has(k)).sort((a,b)=>{
    const x=complexes[a][field],y=complexes[b][field];
    // Missing prices and unpublished unit counts always appear last.
    if(Number.isFinite(x)!==Number.isFinite(y))return Number.isFinite(x)?-1:1;
    if(Number.isFinite(x)&&x!==y)return direction==='asc'?x-y:y-x;
    return complexes[a].nameKr.localeCompare(complexes[b].nameKr,'ko');
  });
}
function compareRows(keys=sortedCompareKeys()){
  return keys.map(k=>{
    const d=complexes[k];
    const cash=d.rows.filter(r=>r.terms==='cash').length, uncertain=d.rows.filter(r=>['unspecified','missing','clear'].includes(r.terms)).length;
    return [d.nameKr,d.unitsLabel||'확인 중',d.sampleCount,cash+' / '+uncertain,d.grade,convert(d.iqd),convert(d.iqd===null?null:d.iqd*100),d.gap==null?null:+d.gap.toFixed(1),d.last||null];
  });
}
const compareHead=['단지명','세대수','표본','현금 명시 / 조건 미확인','등급','㎡당 호가','100㎡ 환산','분양가 대비 (%)','최근 등록'];
function renderCompare(){
  $('compare-scope').textContent='적용 조건: '+scopeName()+' · 최근 '+$('days').value+'일 · 조건을 바꾸면 단지 비교와 추이에도 함께 적용됩니다.';
  $('compare-count').textContent=compareKeys.size+' / '+orderedComplexKeys.length+'개 단지 선택';
  $('compare-all').disabled=compareKeys.size===orderedComplexKeys.length;
  $('compare-clear').disabled=compareKeys.size===0;
  $('choices').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',compareKeys.has(btn.dataset.key)));
  const keys=sortedCompareKeys();
  $('compare-table').innerHTML=!keys.length?'<p class="empty">비교할 단지를 선택하세요.</p>':table(compareHead,compareRows(keys).map((row,j)=>row.map((v,i)=>i===0?'<button type="button" class="compare-trend-link" data-key="'+esc(keys[j])+'" title="분기별 호가 추이 보기">'+esc(v)+'</button>':v==null?'—':i===7?percent(v):[5,6].includes(i)?nfmt(v):esc(v))))+
    '<p class="note">'+currencyMode+' 기준 · 100㎡ 환산은 단지 전체 중앙 단가를 적용한 비교값입니다. 비스마야 기준 분양가와 비교하며 표본 5건 미만은 참고용입니다. 조건 미확인은 현금·완납을 뜻하지 않으며, 기재된 금액이 총액인지 원문 확인이 필요합니다.</p>';
  $('compare-table').querySelectorAll('tbody tr').forEach((row,i)=>row.classList.toggle('compare-bismayah',keys[i]===bKey));
  $('compare-table').querySelectorAll('.compare-trend-link').forEach(btn=>btn.onclick=()=>showComplexTrend(btn.dataset.key));
}
function showComplexTrend(key){
  if(!Object.hasOwn(complexes,key))return;
  // A prefixed selection opens a single-complex trend independently of the map mode.
  selectedHistoryKey='compare:'+key;
  $('period').value='q';
  renderTrend();
  $('trend').scrollIntoView({block:'start'});
}
function initCompare(){
  orderedComplexKeys.forEach(k=>compareKeys.add(k));
  $('choices').innerHTML=orderedComplexKeys.map(k=>'<button type="button" data-key="'+esc(k)+'" aria-pressed="true">'+esc(complexes[k].nameKr)+'</button>').join('');
  $('choices').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
    const k=btn.dataset.key;
    if(compareKeys.has(k))compareKeys.delete(k);
    else compareKeys.add(k);
    renderCompare();
  });
  $('compare-all').onclick=()=>{orderedComplexKeys.forEach(k=>compareKeys.add(k));renderCompare()};
  $('compare-clear').onclick=()=>{compareKeys.clear();renderCompare()};
  $('compare-sort').onchange=renderCompare;
}
function refresh(){
  recalc();
  renderCards();
  renderList();
  renderCompare();
  renderTrend();
  mapUI?.sync();
}
async function jsonFile(name){
  const res=await fetch('./data/'+name+'.json',{cache:'no-cache'});
  if(!res.ok)throw Error(name);
  return res.json();
}
// GitHub Actions bot commits may precede a Pages rebuild. Accept only a
// validated, newer continuation of the published weekly ledger.
async function currentBook(){
  const local=await jsonFile('market');
  validateBook(local);
  if(location.hostname!=='sultjung.github.io'||Date.now()/86400000-day(local.weeks.at(-1).date)<2)return local;
  try{
    const response=await fetch('https://raw.githubusercontent.com/sultjung/Sise/main/data/market.json',{cache:'no-cache',signal:AbortSignal.timeout(5500)});
    if(!response.ok)return local;
    const extra=await response.json();
    validateBook(extra);
    if(extra.weeks.length>local.weeks.length&&['weeks','versions'].every(k=>JSON.stringify(extra[k].slice(0,local[k].length))===JSON.stringify(local[k])))return extra;
  }catch(e){console.warn('주간 이력 동기화 지연',e)}
  return local;
}
async function start(){
  const [place,book,settings,gov]=await Promise.all([jsonFile('places'),currentBook(),jsonFile('config'),jsonFile('governorate-history')]);
  ledger=book; latest=book.weeks.at(-1);config=settings;reports=gov;
  ({complexes,districts,nationalGovernorates}=place);
  orderedComplexKeys=Object.keys(complexes);orderedRegionKeys=Object.keys(districts);
  initCompare();
  national=Object.fromEntries(nationalGovernorates.map(d=>[d.key,d]));
  $('days').innerHTML=config.windows.map(n=>'<option value="'+n+'">최근 '+n+'일</option>').join('');
  $('days').value=180;
  $('fx').value=RATE=config.fx;
  const stale=Date.now()/86400000-day(latest.date)>9;
  $('stamp').textContent='매물 확인 '+latest.date.replaceAll('-','.')+'　·　매주 월요일 갱신'+(stale?'　·　갱신 지연, 마지막 정상 자료 표시':'');
  if(stale)$('stamp').className='accent';
  for(const id of ['days','scope','quality-filter','metric'])$(id).onchange=refresh;
  $('fx').onchange=()=>{if($('fx').value&&$('fx').checkValidity())RATE=+$('fx').value;else $('fx').value=RATE;refresh()};
  for(const c of ['usd','iqd'])$('btn-'+c).onclick=()=>{
    currencyMode=c;
    for(const m of ['usd','iqd'])$('btn-'+m).setAttribute('aria-pressed',c===m);
    refresh();
  };
  $('series').onchange=()=>{selectedHistoryKey=$('series').value;renderTrend()};
  $('period').onchange=$('type').onchange=renderTrend;
  $('download-excel').onclick=downloadExcel;
  refresh();
  try{mapUI=initMap();mapUI.sync()}
  catch(e){
    console.error(e);
    $('map').innerHTML='<p class="empty">지도를 불러올 수 없습니다. 시세 목록과 원문 검증 내역을 이용해 주세요.</p>';
    $('btn-adjust-callouts').hidden=true;
    for(const mode of ['region','complex','national'])$('btn-'+mode+'-view').onclick=()=>{
      activeMode=mode;selectedHistoryKey='all';$('metric').value='price';
      for(const btn of document.querySelectorAll('.view-switch button'))btn.setAttribute('aria-pressed',btn.id==='btn-'+mode+'-view');
      refresh();
    };
  }
}
start().catch(e=>{
  console.error(e);
  $('stamp').textContent='자료 확인 필요';
  $('error').hidden=false;
  $('error').textContent='자료를 검증하지 못해 가격 표시를 중단했습니다. 잠시 후 다시 열어 주세요.';
  for(const id of ['units','market','compare','trend'])$(id).hidden=true;
});
loadNews();

