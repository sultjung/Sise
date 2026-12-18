'use strict';
function relevantStory(r){
  const text=r.titleKo||'', raw=r.title||'', body=r.summaryKo||'';
  if(!/^source-facts-(complete-v4|only-v3)/.test(r.aiSummaryVersion)||!/[가-힣]/.test(text)||body.length<45||
    !/^https:\/\//.test(r.url)||!r.source||!Number.isFinite(Date.parse(r.publishedAt))||Date.parse(r.publishedAt)>Date.now()+60000)return null;
  const b=/비스마야|بسماي[ةه]/.test(text+raw);
  if(!b&&!/바그다드|بغداد/.test(text+raw))return null;
  if(!/분양|주택|부동산|아파트|임대|택지|주거|신도시|주거단지|토지|재개발|عقار|شقق|سكني|الإسكان|اسكان|الايجار|الإيجار/.test(text+raw))return null;
  return {title:text,summary:body,source:r.source,url:r.url,date:new Date(r.publishedAt).toISOString().slice(0,10),topic:b?'비스마야':/정부|위원회|법안|대출|지원|배정/.test(text)?'주택 정책':'시장·개발',auto:true};
}
function uniqueStories(stories){
  const keep=[];
  for(const s of stories){
    const words=new Set((s.title+' '+s.summary).match(/[가-힣0-9]{2,}/g)||[]);
    if(keep.some(k=>{
      if(k.url===s.url||k.title===s.title)return true;
      if(Math.abs(day(s.date)-day(k.date))>2)return false;
      const other=new Set((k.title+' '+k.summary).match(/[가-힣0-9]{2,}/g)||[]);
      const overlap=[...words].filter(x=>other.has(x)).length;
      return overlap>=4&&overlap>=.5*Math.min(words.size,other.size);
    }))continue;
    keep.push(s);
  }
  return keep.sort((a,b)=>b.date.localeCompare(a.date));
}
async function loadNews(){
  let saved=[],limit=4;
  function show(){
    const list=uniqueStories(saved).filter(s=>$('topic').value==='전체'||s.topic===$('topic').value);
    $('stories').innerHTML=list.slice(0,limit).map(s=>'<article><div><time>'+esc(s.date.replaceAll('-','.'))+'</time><small>'+esc(s.topic)+'</small></div><div><h3>'+esc(s.title)+'</h3><p>'+esc(s.summary)+'</p><small>'+link(s.url,s.source+' 원문')+(s.auto?'　·　자동 번역 요약':'')+'</small></div></article>').join('')||'<p class="empty">현재 이 분류에 표시할 기사가 없습니다.</p>';
    $('more').hidden=list.length<=limit;
  }
  $('more').onclick=()=>{limit+=4;show()};
  $('topic').onchange=()=>{limit=4;show()};
  try{saved=await jsonFile('news')}catch(e){console.warn(e)}
  show();
  try{
    const res=await fetch('https://sultjung.github.io/bismayah2026/data/overseas-news.json',{signal:AbortSignal.timeout(15000)});
    if(!res.ok)return;
    const articles=(await res.json()).articles;
    saved.push(...articles.map(relevantStory).filter(Boolean));
    show();
  }catch(e){console.warn('뉴스 연동 지연',e)}
}
