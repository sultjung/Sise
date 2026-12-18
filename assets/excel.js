'use strict';
function downloadExcel(){
  if(!window.XLSX){alert('엑셀 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');return}
  const wb=XLSX.utils.book_new(), nat=activeMode==='national', reg=activeMode==='region';
  function sheet(name,head,rows){
    const ws=XLSX.utils.aoa_to_sheet([head,...rows]);
    ws['!cols']=head.map((x,i)=>({wch:Math.min(55,Math.max(15,...[head,...rows].map(row=>String(row[i]??'').length*1.65+3)))}));
    for(const [k,c] of Object.entries(ws)){
      if(k[0]==='!')continue;
      if(/^[A-Z]+1$/.test(k))c.s={font:{bold:true,color:{rgb:'FFFFFF'}},fill:{fgColor:{rgb:'2B3036'}}};
      else if(c.t==='n'&&Number.isInteger(c.v))c.z='#,##0';
      if(c.t==='s'&&/^https:\/\/ibaity.com\//.test(c.v))c.l={Target:c.v};
    }
    if(rows.length)ws['!autofilter']={ref:ws['!ref']};
    XLSX.utils.book_append_sheet(wb,ws,name);
  }
  sheet('집계 기준',['항목','내용'],[['통화',currencyMode.toUpperCase()],['1 USD (IQD)',RATE],['매물 확인일 UTC',latest.date],['등록 기간 (일)',+$('days').value],['매물 조건',scopeName()],['표본 필터',nat?'미적용':$('quality-filter').selectedOptions[0].textContent],['호가 기준',reg?'단지 중앙값의 중앙값, 최저·최고도 단지 중앙값 기준':'단지별 호가 중앙값'],['표본 등급','A ≥20, B ≥10, C ≥5, D 1–4건 참고'],['전국 가격 범위 중간값 기준일',config.nationalDate],['그래프 대상',$('series').selectedOptions[0].textContent],['그래프 기준',$('history-note').textContent],['단지 비교','전체 단지 선택 가능, 단가 × 100㎡'],['공식 비교 기준 (IQD/㎡)',complexes[bKey].officialIqd]]);
  const rows=visibleKeys.map(k=>items()[k]);
  if(nat)sheet('이라크 주별',['주','주도','가격 범위 중간값/㎡','인구','가구원 수','천 명당 주택'],rows.map(d=>[d.nameKr,d.city,convert(d.usd*RATE),d.population,d.avgHouseholdSize,d.housingPer1000]));
  else sheet(reg?'지역별':'단지별',['이름','중앙값/㎡','최저/㎡','최고/㎡','표본','단지 수','등급','최근 등록','분양가 대비 (%)','마감 분기 변동률 (%)','세대수'],rows.map(d=>[d.nameKr,convert(d.iqd),convert(d.low),convert(d.high),d.sampleCount,d.groupCount,d.grade,d.last,d.gap,d.change,d.unitsLabel]));
  sheet('비스마야',['면적 (㎡)','호가','단가','분양 기준가','표본','최근 등록'],areas.map(a=>{const d=byArea(a);return [a,convert(d.total),convert(d.iqd),convert(complexes[bKey].officialIqd*a),d.sampleCount,d.last]}));
  sheet('단지 비교',compareHead,compareRows());
  sheet('가격 추이',['기간','단가','표본','직전 기간 대비 (%)','전년 동기 대비 (%)','상태 또는 출처'],chartData.map(p=>[p.label,convert(p.iqd),p.sampleCount,p.change,p.yoy,p.status]));
  sheet('전체 검증 내역',['ID','등록일','단지','지역','면적 (㎡)','호가','단가','판정','조건 반영','원문'],recent.map(r=>[r.id,r.created,complexes[r.key]?.nameKr,districts[r.region]?.nameKr,r.area,convert(r.price),convert(r.unit),reasons[r.flag||r.terms],included.includes(r)?'반영':'제외',linkFor(r)]));
  XLSX.writeFile(wb,'Baghdad_'+latest.date+'_'+currencyMode+'.xlsx');
}
