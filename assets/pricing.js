'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nfmt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
const bKey = 'bismayah_complex';
let complexes, districts, nationalGovernorates, national, reports, ledger, latest, config;
let activeMode='complex', currencyMode='usd', RATE=1320, selectedHistoryKey='all', visibleKeys=[], mapUI;
let orderedComplexKeys, orderedRegionKeys, recent=[], included=[], periodRows=[], chartData=[];
const reasons={date:'유효기간 확인 필요',mismatch:'금액·면적 불일치',finance:'대출·할부 등 조건부',review:'조건 재확인',unmapped:'위치 미확인',outlier:'이상치',repeat:'중복 의심',conflict:'유사 매물 가격 상충',detail:'상세 원문 불일치',cash:'현금·완납 명시',unspecified:'조건 미기재',missing:'설명 없음',clear:'채무 없음만 명시'};
const linkFor=r=>'https://ibaity.com/realestate/'+encodeURIComponent(r.id)+'?searchCountry=IQ&currency=IQD';
const link=(url,label)=>/^https:\/\//.test(url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+' ↗</a>':'';
const convert=v=>Number.isFinite(v)?Math.round(v/(currencyMode==='usd'?RATE:1)):null;
const money=v=>!Number.isFinite(v)?'—':currencyMode==='usd'?'$'+nfmt(convert(v)):nfmt(v)+' IQD';
const percent=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(1)+'%':'—';
const delta=(a,b)=>Number.isFinite(a)&&b>0?(a/b-1)*100:null;
const grade=n=>n>=20?'A':n>=10?'B':n>=5?'C':n?'D':'—';
const day=s=>Date.parse(s+'T00:00:00Z')/86400000;
function median(values){
  if(!values.length)return null;
  const v=values.slice().sort((a,b)=>a-b),i=Math.floor(v.length/2);
  return v.length%2?v[i]:(v[i-1]+v[i])/2;
}
function accept(r,scope){
  if(r.flag)return scope==='raw'&&['repeat','outlier','conflict'].includes(r.flag);
  return scope==='strict'?r.terms==='cash'&&r.checked===true:['cash','clear','missing','unspecified'].includes(r.terms);
}
function summarize(rows,region=false){
  const groups=new Map();
  for(const r of rows){
    const k=r.key||r.group;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r.unit);
  }
  const units=region?[...groups.values()].map(median):rows.map(r=>r.unit);
  return {rows,sampleCount:rows.length,groupCount:groups.size,iqd:median(units),
    low:units.length?Math.min(...units):null,high:units.length?Math.max(...units):null,
    last:rows.map(x=>x.created).sort().at(-1)||'',grade:grade(rows.length)};
}
function validateBook(book){
  if(book.version!==2||!book.weeks.length)throw Error('장부 형식');
  let last='';
  for(const w of book.weeks){
    if(day(w.date)>Date.now()/86400000+1||!Number.isFinite(day(w.date))||w.date<=last||w.refs.length!==w.count)throw Error('주간 이력');
    last=w.date;
    const ids=new Set();
    let cash=0;
    for(const i of w.refs){
      const r=book.versions[i];
      if(!r||ids.has(r.id)||!/^[A-Za-z0-9_-]{3,64}$/.test(r.id)||![r.price,r.area,r.unit].every(Number.isFinite)||!(r.price>0&&r.area>0&&r.unit>0)||Math.abs(r.price/r.area-r.unit)>.501)throw Error('매물 검증');
      if(!r.flag&&(!(day(r.created)<=day(w.date))||(!r.key&&!r.region)))throw Error('등록 정보');
      ids.add(r.id);
      if(accept(r,'strict'))cash++;
    }
    if(!cash||cash!==w.cash)throw Error('표본 수');
  }
}
function periodNo(s,step){
  return Math.floor((+s.slice(0,4)*12+(+s.slice(5,7)-1))/step);
}
function periodName(i,step){
  const year=Math.floor(i*step/12),m=i*step%12;
  return year+(step===12?'년':step===3?' Q'+(1+m/3):'.'+String(m+1).padStart(2,'0'));
}
// One vote per registration. Freeze on the first successful observation after close.
function periods(step,scope){
  const end=periodNo(latest.date,step),first=periodNo(ledger.weeks[0].date,step),out=[];
  for(let i=end-({1:11,3:7,12:4})[step];i<=end;i++){
    const seen=new Map();
    for(const w of ledger.weeks){
      const t=periodNo(w.date,step);
      if(t<i)continue;
      for(const j of w.refs){
        const r=ledger.versions[j];
        if(periodNo(r.created,step)===i)seen.set(r.id,r);
      }
      if(t>i)break;
    }
    out.push({label:periodName(i,step),open:i===end,partial:i<=first,rows:[...seen.values()].filter(r=>accept(r,scope))});
  }
  return out;
}
function statAt(p,mode,k){
  return summarize(p.rows.filter(r=>k==='all'?!!r[mode==='region'?'region':'key']:r[mode==='region'?'region':'key']===k),mode==='region'||k==='all');
}
function change(a,b){
  return a&&b&&!a.partial&&!b.partial&&!a.open&&!b.open&&Math.min(a.sampleCount,b.sampleCount)>=config.minimumRank?delta(a.iqd,b.iqd):null;
}
function recalc(){
  const scope=$('scope').value;
  recent=latest.refs.map(i=>ledger.versions[i]).filter(r=>day(latest.date)-day(r.created)<+$('days').value&&r.created<=latest.date).sort((a,b)=>b.created.localeCompare(a.created));
  included=recent.filter(r=>accept(r,scope));
  periodRows=periods(3,scope);
  for(const [mode,items] of [['complex',complexes],['region',districts]]){
    for(const [k,item] of Object.entries(items)){
      const stats=statAt({rows:included},mode,k);
      const [b,a]=periodRows.slice(-3,-1).map(p=>({...p,...statAt(p,mode,k)}));
      Object.assign(item,stats,{key:k,gap:delta(stats.iqd,complexes[bKey].officialIqd),change:change(a,b),sourceKind:k===bKey?'dual':'market'});
    }
  }
}
function metricValue(d){
  return ({price:d.iqd,gap:d.gap,change:d.change,count:d.sampleCount,grade:d.sampleCount||null,units:d.units,year:d.year})[$('metric').value]??null;
}
function metricLabel(d){
  const value=metricValue(d);
  if(!Number.isFinite(value))return '—';
  switch($('metric').value){
    case 'price':return money(d.iqd);
    case 'grade':return d.grade+' 등급';
    case 'count':return nfmt(value)+'건';
    case 'units':return nfmt(value)+'세대';
    case 'year':return value+'년';
    default:return percent(value);
  }
}
function table(head,rows){
  const line=(cells,t)=>'<tr>'+cells.map(v=>'<'+t+'>'+v+'</'+t+'>').join('')+'</tr>';
  return '<table><thead>'+line(head,'th')+'</thead><tbody>'+rows.map(row=>line(row,'td')).join('')+'</tbody></table>';
}
function items(){return activeMode==='national'?national:activeMode==='complex'?complexes:districts}
function scopeName(){return $('scope').selectedOptions[0].textContent}
