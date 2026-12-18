'use strict';
function plot(series,bar){
  const values=series.map(d=>convert(d.iqd)).filter(Number.isFinite);
  if(!values.length)return '<div class="empty">이 기간에 조건을 충족한 표본이 없습니다.</div>';
  const max=Math.max(...values), min=Math.min(...values);
  const top=max*1.15, bottom=bar?0:Math.max(0,min-(max-min)*.2-min*.08);
  const w=Math.max(880,series.length*132), gap=(w-114)/series.length;
  const y=v=>220-(v-bottom)/(top-bottom)*186;
  let html='<svg viewBox="0 0 '+w+' 270" role="img" aria-label="기간별 제곱미터당 가격. 상세 수치는 아래 표에 제공됩니다." style="min-width:'+Math.round(w*.8)+'px">';
  const label=(x,y,t,c='#71757a',a='middle')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+a+'">'+esc(t)+'</text>';
  for(let i=0;i<=4;i++){
    const v=bottom+(top-bottom)*i/4;
    html+='<path stroke="#e8ebee" d="M90 '+y(v)+'H'+(w-16)+'"/>'+label(80,y(v)+4,nfmt(v),undefined,'end');
  }
  let prev;
  series.forEach((p,i)=>{
    const x=90+gap*(i+.5),v=convert(p.iqd);
    html+=label(x,250,p.label);
    if(v===null){prev=null;html+=label(x,195,'—');return}
    const h=y(v),c=p.open?'#d45800':p.partial?'#7a8590':'#20262d';
    if(bar)html+='<rect x="'+(x-21)+'" y="'+h+'" width="42" height="'+(220-h)+'" fill="'+c+'"/>';
    else{
      if(prev&&p.partial===prev.partial)html+='<path d="M'+prev.x+' '+prev.h+'L'+x+' '+h+'" stroke="'+c+'" stroke-width="2.5" '+(p.open||p.partial?'stroke-dasharray="5 5"':'')+'/>';
      html+='<circle cx="'+x+'" cy="'+h+'" r="5" stroke-width="2.5" stroke="'+c+'" fill="'+(p.open?'white':c)+'"/>';
    }
    html+=label(x,h-15,nfmt(v),c);
    prev={x,h,partial:p.partial};
  });
  return html+'</svg>';
}
function renderTrend(){
  const viewNat=activeMode==='national', mode=items();
  const comparisonKey=selectedHistoryKey.startsWith('compare:')?selectedHistoryKey.slice(8):null;
  const comparison=!!comparisonKey&&Object.hasOwn(complexes,comparisonKey);
  const trendMode=comparison?'complex':activeMode;
  const nat=trendMode==='national';
  const step={m:1,q:3,y:12}[$('period').value];
  $('period').hidden=nat;
  if(!comparison&&!visibleKeys.includes(selectedHistoryKey)&&selectedHistoryKey!=='all')selectedHistoryKey='all';
  if(nat&&selectedHistoryKey==='all')selectedHistoryKey=national.baghdad?'baghdad':visibleKeys[0];
  const comparisonOption=comparison?'<option value="'+esc(selectedHistoryKey)+'">'+esc(complexes[comparisonKey].nameKr)+' (단지 비교)</option>':'';
  $('series').innerHTML=comparisonOption+(viewNat?'':'<option value="all">표시 대상 전체</option>')+visibleKeys.map(k=>'<option value="'+esc(k)+'">'+esc(mode[k].nameKr)+'</option>').join('');
  $('series').value=selectedHistoryKey;
  const key=comparison?comparisonKey:selectedHistoryKey;
  $('trend-title').textContent=nat?'주별 보고서 평균 단가':(comparison?complexes[key].nameKr+' · ':'')+({1:'월',3:'분기',12:'연도'})[step]+'별 호가 추이';
  if(nat){
    chartData=reports.periods.map(p=>{
      const d=p.values[key];
      return {label:p.label,iqd:d?.avg_price_per_m2_iqd||null,sampleCount:d?.sample_count??null,source:p.source_file};
    });
  }else{
    chartData=(step===3?periodRows:periods(step,$('scope').value)).map(p=>{
      const rows=comparison?p.rows:p.rows.filter(r=>visibleKeys.includes(trendMode==='complex'?r.key:r.region));
      return {...p,...statAt({rows},trendMode,key)};
    });
  }
  chartData.forEach((p,i)=>{
    p.change=nat?null:change(p,chartData[i-1]);
    p.yoy=nat?null:change(p,chartData[i-12/step]);
    p.status=nat?p.source:p.open&&p.partial?'진행 중 · 일부':p.open?'진행 중':p.partial?'과거 일부':p.sampleCount<config.minimumRank?'표본 부족':'마감';
  });
  $('graph').innerHTML='<p class="note">'+esc($('series').selectedOptions[0]?.textContent)+'　/　'+currencyMode+' · ㎡'+(nat?'':'　/　'+esc(scopeName()))+'</p>'+plot(chartData,$('type').value==='bar');
  const body=[['단가',...chartData.map(d=>money(d.iqd))],['표본',...chartData.map(d=>d.sampleCount==null?'—':d.sampleCount+'건')]];
  if(!nat){
    body.push(['직전 기간 대비',...chartData.map(d=>percent(d.change))]);
    if(step!==12)body.push(['전년 동기 대비',...chartData.map(d=>percent(d.yoy))]);
  }
  body.push([nat?'출처':'상태',...chartData.map(d=>esc(d.status))]);
  $('history').innerHTML=table(['기간',...chartData.map(d=>esc(d.label))],body);
  $('history-note').textContent=nat?'기존에 정리된 Baity 보고서의 실제 집계 기간과 평균 단가입니다. 2024.01–2026.08 자료는 4개월 단위입니다. 원본 PDF는 저장소에 없어 개별 수치를 재검증하지 못했습니다. 지도와 단지별 호가의 집계 기준은 다릅니다.':
    '등록일 기준으로 각 기간에 같은 매물을 한 번만 셉니다. 상단의 최근 등록 기간은 적용하지 않습니다. '+(comparison?'단지 비교에서 선택한 단지의 추이로 지도 표본 필터는 적용하지 않습니다. ':trendMode==='region'||key==='all'?'단지별 중앙값의 중앙값입니다. ':'')+
    '수집 시작일('+ledger.weeks[0].date+') 이전은 당시 남아 있던 매물만 반영합니다. 과거 일부·진행 중·5건 미만 구간은 증감률을 표시하지 않습니다. 빈 구간은 추정하지 않습니다.';
}

