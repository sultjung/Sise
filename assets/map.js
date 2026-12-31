function initMap(){
  const tierColor = { high:"#D94800", mid:"#FF8A3D", low:"#FFC896", pending:"#C9CDD3" };
  const varGreenZone = '#149764';
  const greenZone = {
    centroid:[33.306979,44.38523],
    coords:[[33.31639,44.385824],[33.314525,44.388227],[33.313592,44.386425],[33.31223,44.385824],[33.311441,44.384022],[33.311297,44.380073],[33.309504,44.378185],[33.306706,44.377584],[33.305272,44.379215],[33.305128,44.376726],[33.304411,44.375353],[33.302259,44.372949],[33.301541,44.370117],[33.30147,44.367285],[33.303407,44.36265],[33.303981,44.358015],[33.303407,44.356985],[33.300681,44.356985],[33.290063,44.362135],[33.293004,44.366941],[33.297094,44.386339],[33.297524,44.394493],[33.296807,44.394493],[33.296233,44.401617],[33.29695,44.406509],[33.298959,44.411573],[33.300896,44.413719],[33.305487,44.413976],[33.311584,44.412603],[33.317968,44.408569],[33.324064,44.403334],[33.316963,44.393377],[33.318685,44.391575],[33.317681,44.389858],[33.31725,44.387712],[33.317394,44.386425],[33.31639,44.385824]]
  };
  function hasPrice(item){ return Number.isFinite(item.iqd); }
  function usdOf(item){ return item.sourceUsd || Math.round(item.iqd / RATE); }
  function fmt(n){ return n.toLocaleString('en-US'); }
  function compactIqd(n){
    if(n>=1000000) return `${Number((n/1000000).toFixed(2))}M IQD`;
    return `${Math.round(n/1000)}K IQD`;
  }
  function calloutPrice(item){ return currencyMode==='iqd' ? compactIqd(item.iqd) : `$${fmt(usdOf(item))}`; }
  function officialCalloutPrice(item){ return currencyMode==='iqd' ? compactIqd(item.officialIqd) : `$${fmt(Math.round(item.officialIqd/RATE))}`; }
  function calloutPricesHtml(item){
    if($('metric').value!=='price')return '<span class="price">'+metricLabel(item)+'</span>';
    if(!hasPrice(item)) return `<span class="price" style="font-size:10px">시세 미확인</span>`;
    if(item.sourceKind!=='dual') return `<span class="price">${calloutPrice(item)}</span>`;
    return `<span class="price dual-official">공식 ${officialCalloutPrice(item)}</span><span class="price dual-market">호가 ${calloutPrice(item)}</span>`;
  }
  function nationalCalloutPrice(d){
    return currencyMode==='iqd' ? `${Math.round(d.usd*RATE).toLocaleString()} IQD` : `$${d.usd.toLocaleString()}`;
  }
  function populationLabel(value){
    if(!Number.isFinite(value)) return '인구 확인 중';
    return `${Math.round(value/10000).toLocaleString()}만명`;
  }
  function compactPopulation(value){
    return `인구 ${populationLabel(value)}`;
  }
  function tierForComplex(item){ if(!hasPrice(item)) return 'pending'; return item.iqd>=2300000 ? 'high' : item.iqd>=1600000 ? 'mid' : 'low'; }
  function regionColor(item){
    if(!hasPrice(item)) return '#C9CDD3';
    const values=Object.values(districts).filter(hasPrice).map(d=>d.iqd);
    const min=Math.min(...values),max=Math.max(...values);
    const t=max===min ? 0.5 : (item.iqd-min)/(max-min);
    const low=[255,216,179],high=[199,68,0];
    return '#'+low.map((v,i)=>Math.round(v+(high[i]-v)*t).toString(16).padStart(2,'0')).join('');
  }
  let selectedDistrictKey = null;
  let selectedComplexKey = null;


  const viewTitle = document.getElementById('view-section-title');
  const viewSub = document.getElementById('view-section-sub');
  const viewNote = document.getElementById('view-section-note');
  const listPanelTitle = document.getElementById('list-panel-title');
  const listPanelCount = document.getElementById('list-panel-count');
  const mapPanelCount = document.getElementById('map-panel-count');


  const map = L.map('map',{scrollWheelZoom:true,minZoom:2,maxZoom:19,zoomAnimation:false});
  map.createPane('educationPane');
  map.getPane('educationPane').style.zIndex='445';
  map.getPane('educationPane').style.pointerEvents='auto';
  map.createPane('greenZonePane');
  map.getPane('greenZonePane').style.zIndex='410';
  map.getPane('greenZonePane').style.pointerEvents='none';
  const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom:19
  }).addTo(map);

  // Establish the map view before adding vector layers so Leaflet's renderer
  // has valid pixel bounds when the callout groups are attached.
  const fullBounds = L.latLngBounds(Object.values(districts).flatMap(d=>d.coords).concat(greenZone.coords));
  const complexBounds = L.latLngBounds(Object.values(complexes).map(d=>d.centroid));
  const nationalBounds = L.latLngBounds(nationalGovernorates.map(d=>d.coords));
  const nationalLayerGroup = L.layerGroup();
  const nationalMarkerLayers = {};
  const nationalCalloutSets = {labels:{},halos:{},leaders:{},anchors:{}};
  const nationalPolygonLayers = {};
  const greenZoneLayers = [];
  map.fitBounds(complexBounds,{padding:[24,24]});
  attachGoogleBasemap(map, osmLayer);

  const polyLayers = {};
  const calloutGroups = {region:L.layerGroup(),complex:L.layerGroup().addTo(map)};
  const calloutSets = {
    region:{labels:{},halos:{},leaders:{},anchors:{}},
    complex:{labels:{},halos:{},leaders:{},anchors:{}}
  };
  const calloutOffsets = {
    region:{
      mansour:[-88,-54],jadriya:[42,82],harthiya:[-92,-4],karrada:[88,18],yarmouk:[-76,58],
      kadhimiya:[-86,-38],zayouna:[84,-52],newbaghdad:[92,16],amiriya:[-88,-34],saydiya:[-34,84],
      jihad:[-88,38],sadrcity:[86,-42],bismayah:[90,24]
    },
    complex:{
      mansour_city:[-108,-62],iraq_gate:[116,38],palm_towers:[98,-70],royal_city:[-116,26],
      baghdad_marina:[86,68],jawahir_dijla:[92,-48],nasim_city:[-92,-54],bismayah_complex:[92,28],
      dar_alsalam:[84,-68],millennium:[-88,22],yarmouk_compound:[-96,-34],yamama_city:[98,-12],al_zahraa:[-88,50],al_wud:[94,28]
    }
  };
  const ADMIN_PASSWORD_KEY='sise-admin-edit-password-sha256';
  const SAVED_REGION_OFFSETS_KEY='sise-region-callout-offsets';
  const SAVED_COMPLEX_OFFSETS_KEY='sise-complex-callout-offsets';
  const SAVED_NATIONAL_OFFSETS_KEY='sise-national-callout-offsets';
  let calloutEditMode=false;
  const manualComplexOffsets={};
  try{
    const savedOffsets=JSON.parse(localStorage.getItem(SAVED_COMPLEX_OFFSETS_KEY)||'null');
    if(savedOffsets&&typeof savedOffsets==='object') Object.assign(manualComplexOffsets,savedOffsets);
    Object.assign(calloutOffsets.complex,manualComplexOffsets);
  }catch(error){ /* local storage may be unavailable */ }
  try{
    const savedOffsets=JSON.parse(localStorage.getItem(SAVED_REGION_OFFSETS_KEY)||'null');
    if(savedOffsets&&typeof savedOffsets==='object') Object.assign(calloutOffsets.region,savedOffsets);
  }catch(error){ /* local storage may be unavailable */ }

  function districtTooltip(d){
    if(!hasPrice(d)) return `<b>${d.nameKr} · ${d.nameEn}</b><br>해당 조건 표본 없음`;
    const priceLine=d.sourceKind==='dual'
      ? `<br>공식 $${fmt(Math.round(d.officialIqd/RATE))} / ${fmt(d.officialIqd)} IQD per m²<br>시장 $${fmt(usdOf(d))} / ${fmt(d.iqd)} IQD per m²`
      : `<br>$${fmt(usdOf(d))} / ${fmt(d.iqd)} IQD per m²`;
    return `<b>${d.nameKr} · ${d.nameEn}</b>${d.complex?`<br>${d.complex}`:''}${priceLine}${d.sampleCount<5?'<br>표본 부족 · 참고값':'<br>표본 '+d.sampleCount+'건 · 단지별 중앙값'}`;
  }

  Object.entries(districts).forEach(([key,d])=>{
    const poly = L.polygon(d.coords,{color:'#fff',weight:1.5,fillColor:regionColor(d),fillOpacity:.62})
      .addTo(map).bindTooltip(districtTooltip(d),{sticky:true});
    poly._regionTooltip = districtTooltip(d);
    poly.on('click',()=>{ if(activeMode==='region') selectDistrict(key); });
    polyLayers[key] = poly;
  });

  // Green Zone uses its own pane so the emerald treatment stays visible
  // even when a district polygon is selected and brought to the front.
  const greenZoneGlow=L.polygon(greenZone.coords,{
    pane:'greenZonePane',color:'#77D6AA',weight:8,opacity:.34,
    fillColor:varGreenZone,fillOpacity:.08,lineCap:'round',lineJoin:'round',interactive:false
  }).addTo(map); greenZoneLayers.push(greenZoneGlow);
  const greenZoneBoundary=L.polygon(greenZone.coords,{
    pane:'greenZonePane',className:'green-zone-boundary',
    color:'#075B40',weight:2.5,opacity:.96,dashArray:'9,5',
    fillColor:varGreenZone,fillOpacity:.30,lineCap:'round',lineJoin:'round',interactive:false
  }).addTo(map); greenZoneLayers.push(greenZoneBoundary);
  const greenZoneLabel=L.marker(greenZone.centroid,{
    icon:L.divIcon({
      className:'',
      html:'<div class="green-zone-text">그린존</div>',
      iconSize:null
    }),interactive:false
  }).addTo(map); greenZoneLayers.push(greenZoneLabel);

  function setGreenZoneVisibility(visible){
    greenZoneGlow.setStyle({opacity:visible?.34:0,fillOpacity:visible?.08:0});
    greenZoneBoundary.setStyle({opacity:visible?.96:0,fillOpacity:visible?.30:0});
    greenZoneLabel.setOpacity(visible?1:0);
  }

  const nationalNameToKey={
    'Dihok':'duhok','Arbil':'erbil','Al-Basrah':'basra','Al-Muthannia':'muthanna',
    'As-Sulaymaniyah':'sulaymaniyah','Diyala':'diyala','Wasit':'wasit','Maysan':'maysan',
    'Al-Anbar':'anbar','An-Najaf':'najaf','Ninawa':'nineveh','Sala ad-Din':'salahaddin',
    "At-Ta'mim":'kirkuk','Baghdad':'baghdad','Babil':'babel','Al-Qādisiyyah':'diwaniyah',
    'Dhi-Qar':'dhi_qar','Karbala':'karbala'
  };
  const nationalUsdRange={min:Math.min(...nationalGovernorates.map(d=>d.usd)),max:Math.max(...nationalGovernorates.map(d=>d.usd))};
  function nationalShade(d){
    const t=(d.usd-nationalUsdRange.min)/Math.max(1,nationalUsdRange.max-nationalUsdRange.min);
    const light=Math.round(88-t*48);
    return `hsl(24 100% ${light}%)`;
  }
  function nationalCalloutColor(d){
    const t=(d.usd-nationalUsdRange.min)/Math.max(1,nationalUsdRange.max-nationalUsdRange.min);
    return t>=.67 ? '#D94800' : t>=.34 ? '#FF8A3D' : '#FFC896';
  }
  function nationalPolygonRings(layer){
    const rings=[];
    const visit=nodes=>{
      if(!Array.isArray(nodes)||!nodes.length) return;
      if(nodes[0]&&Number.isFinite(nodes[0].lat)&&Number.isFinite(nodes[0].lng)){rings.push(nodes);return;}
      nodes.forEach(visit);
    };
    visit(layer?.getLatLngs?.()||[]);
    return rings;
  }
  function closestPointOnSegment(point,a,b){
    const ab=L.point(b.x-a.x,b.y-a.y);
    const length2=ab.x*ab.x+ab.y*ab.y;
    const t=length2 ? Math.max(0,Math.min(1,((point.x-a.x)*ab.x+(point.y-a.y)*ab.y)/length2)) : 0;
    return L.point(a.x+ab.x*t,a.y+ab.y*t);
  }
  function nationalLeaderOrigin(key,labelPoint){
    const fallback=nationalGovernorates.find(d=>d.key===key)?.coords;
    // Governorate labels are connected from the governorate capital, not from
    // whichever boundary point happens to be closest to the label.
    return fallback ? {latLng:L.latLng(fallback),point:map.latLngToContainerPoint(fallback)} : null;
  }
  // Label directions follow the way users normally read Iraq geographically:
  // Anbar to the west, the Kurdish governorates to the north, the southern
  // governorates toward the bottom, and Baghdad directly above its capital.
  const nationalCalloutOffsets={
    anbar:[-175,-8],
    nineveh:[-12,-112],duhok:[18,-112],erbil:[-30,-105],sulaymaniyah:[80,-92],
    kirkuk:[72,-74],salahaddin:[-72,-84],diyala:[92,-58],baghdad:[0,-96],
    babel:[-40,-82],karbala:[-88,-48],najaf:[-112,4],diwaniyah:[-82,42],
    muthanna:[-105,84],wasit:[100,24],dhi_qar:[92,70],maysan:[112,32],basra:[118,72]
  };
  try{
    const savedOffsets=JSON.parse(localStorage.getItem(SAVED_NATIONAL_OFFSETS_KEY)||'null');
    if(savedOffsets&&typeof savedOffsets==='object') Object.assign(nationalCalloutOffsets,savedOffsets);
  }catch(error){ /* local storage may be unavailable */ }
  fetch(`./data/iraq-governorates.geojson?v=${Date.now()}`,{cache:'no-store'})
    .then(response=>response.ok?response.json():null)
    .then(geo=>{
      if(!geo) return;
      L.geoJSON(geo,{
        style:feature=>{
          const key=nationalNameToKey[feature.properties?.name];
          const d=nationalGovernorates.find(item=>item.key===key);
          return {color:'#fff',weight:1.4,fillColor:d?nationalShade(d):'#F3C8A8',fillOpacity:.48,opacity:.9};
        },
        onEachFeature:(feature,layer)=>{
          const key=nationalNameToKey[feature.properties?.name];
          if(!key) return;
          nationalPolygonLayers[key]=layer;
          layer.bindTooltip(`${nationalGovernorates.find(d=>d.key===key)?.nameKr||feature.properties.name}`,{sticky:true});
          layer.on('click',()=>{if(activeMode==='national')selectGovernorate(key);});
        }
      }).addTo(nationalLayerGroup);
    })
    .catch(()=>{});

  nationalGovernorates.forEach(d=>{
    const color=nationalCalloutColor(d);
    const halo=L.polyline([d.coords,[d.coords[0]+.005,d.coords[1]+.005]],{color:'#fff',weight:5.5,opacity:.88,interactive:false,className:'region-leader-halo'}).addTo(nationalLayerGroup);
    const leader=L.polyline([d.coords,[d.coords[0]+.005,d.coords[1]+.005]],{color:'#374151',weight:2.2,opacity:.94,interactive:false,className:'region-leader'}).addTo(nationalLayerGroup);
    const anchor=L.circleMarker(d.coords,{radius:4.5,color:'#374151',weight:2.3,fillColor:'#fff',fillOpacity:1,interactive:true}).addTo(nationalLayerGroup);
    const icon=L.divIcon({className:'price-callout-icon',html:`<div class="region-callout national" id="lbl-national-${d.key}" style="--pin-color:${color}"><div class="region-label"><span class="name">${d.nameKr}<small>· ${populationLabel(d.population)}</small></span><span class="callout-prices"><span class="price">${nationalCalloutPrice(d)}</span></span></div></div>`,iconSize:[1,1],iconAnchor:[0,0]});
    const marker=L.marker(d.coords,{icon,keyboard:true,draggable:true,title:`${d.nameKr} · ${populationLabel(d.population)} · ${nationalCalloutPrice(d)}/m²`}).addTo(nationalLayerGroup);
    if(marker.dragging) marker.dragging.disable();
    const select=()=>selectGovernorate(d.key);
    marker.on('click',select); anchor.on('click',select);
    nationalMarkerLayers[d.key]=marker;
    nationalCalloutSets.labels[d.key]=marker;
    nationalCalloutSets.halos[d.key]=halo;
    nationalCalloutSets.leaders[d.key]=leader;
    nationalCalloutSets.anchors[d.key]=anchor;
  });

  function calloutMarkup(mode,key,d,color){
    const context = mode==='complex' ? `<span class="place">${d.district}</span>` : '';
    const unitSuffix = mode==='complex' && Number.isFinite(d.units) ? ` <small>(${d.units.toLocaleString()}세대)</small>` : '';
    const typeNote = mode==='region' && d.propertyType==='빌라/단독주택' ? '<span class="place basis-warning">빌라/단독주택 기준</span>' : '';
    return `<div class="region-callout ${mode==='complex'?'complex':''}" id="lbl-${mode}-${key}" style="--pin-color:${color}"><div class="region-label"><span class="name">${d.nameKr}${unitSuffix}</span>${typeNote}${context}<span class="callout-prices">${calloutPricesHtml(d)}</span></div></div>`;
  }

  function addCallout(mode,key,d,color){
    const group = calloutGroups[mode];
    // Leaflet cannot clip a zero-length polyline before the first map layout.
    // Give the leader a tiny valid segment; layoutCallouts replaces it immediately.
    const leaderSeed = [d.centroid[0]+0.005,d.centroid[1]+0.005];
    const halo = L.polyline([d.centroid,leaderSeed],{color:'#fff',weight:5.5,opacity:.88,interactive:false,className:'region-leader-halo'}).addTo(group);
    const leader = L.polyline([d.centroid,leaderSeed],{color:'#374151',weight:2.2,opacity:.94,interactive:false,className:'region-leader'}).addTo(group);
    const anchor = L.circleMarker(d.centroid,{radius:4,color,weight:2,fillColor:'#fff',fillOpacity:1,interactive:true}).addTo(group);
    const marker = L.marker(d.centroid,{
      icon:L.divIcon({className:'price-callout-icon',html:calloutMarkup(mode,key,d,color),iconSize:[1,1],iconAnchor:[0,0]}),
      interactive:true,
      draggable:mode==='complex'||mode==='region'
    }).addTo(group);
    if((mode==='complex'||mode==='region')&&marker.dragging) marker.dragging.disable();
    const select = ()=> mode==='region' ? selectDistrict(key) : selectComplex(key);
    marker.on('click',select);
    anchor.on('click',select);
    if(mode==='complex') anchor.bindPopup(popupHtml(d),{offset:[0,-6]});
    calloutSets[mode].labels[key]=marker;
    calloutSets[mode].halos[key]=halo;
    calloutSets[mode].leaders[key]=leader;
    calloutSets[mode].anchors[key]=anchor;
  }

  Object.entries(districts).forEach(([key,d])=>addCallout('region',key,d,regionColor(d)));
  Object.entries(complexes).forEach(([key,d])=>addCallout('complex',key,d,tierColor[tierForComplex(d)]));

  function rectAt(x,y,width,height,gap=0){
    return {left:x-width/2-gap,right:x+width/2+gap,top:y-height/2-gap,bottom:y+height/2+gap};
  }
  function overlapArea(a,b){
    return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  }
  function connectorEnd(anchor,label){
    const dx=anchor.x-label.x,dy=anchor.y-label.y;
    if(Math.abs(dx)<1&&Math.abs(dy)<1) return L.point(label.x,label.y);
    const scale=Math.min((label.width/2)/Math.max(Math.abs(dx),.001),(label.height/2)/Math.max(Math.abs(dy),.001));
    return L.point(label.x+dx*scale,label.y+dy*scale);
  }

  function placeComplexCallouts(items,size,obstacles,bottom){
    const center=map.latLngToContainerPoint(complexBounds.getCenter());
    const segmentHitsRect=(start,end,rect)=>{
      let first=0,last=1;
      for(const [axis,min,max] of [['x',rect.left,rect.right],['y',rect.top,rect.bottom]]){
        const delta=end[axis]-start[axis];
        if(!delta){
          if(start[axis]<min||start[axis]>max) return false;
          continue;
        }
        const a=(min-start[axis])/delta,b=(max-start[axis])/delta;
        first=Math.max(first,Math.min(a,b));
        last=Math.min(last,Math.max(a,b));
        if(first>last) return false;
      }
      return true;
    };
    const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    const linesTouch=(a,b,c,d)=>{
      if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)||
         Math.max(a.y,b.y)<Math.min(c.y,d.y)||Math.max(c.y,d.y)<Math.min(a.y,b.y)) return false;
      return turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0;
    };
    const positions=[];
    for(const item of items){
      const direction=item.manualAngle??Math.atan2(item.point.y-center.y,item.point.x-center.x);
      const otherAnchors=items.filter(other=>other!==item);
      const blocked=obstacles.concat(otherAnchors.map(other=>rectAt(other.point.x,other.point.y,8,8)));
      const lineObstacles=obstacles.concat(otherAnchors.filter(other=>item.point.distanceTo(other.point)>8)
        .map(other=>rectAt(other.point.x,other.point.y,6,6)));
      const candidates=[];
      for(let step=-16;step<16;step++){
        const angle=direction+step*Math.PI/16;
        const ux=Math.cos(angle),uy=Math.sin(angle);
        const edge=Math.min(item.width/2/Math.max(Math.abs(ux),.001),item.height/2/Math.max(Math.abs(uy),.001));
        for(const gap of [8,14,22,32,44,60,80,106,138,178,224]){
          const x=item.point.x+ux*(edge+gap),y=item.point.y+uy*(edge+gap);
          const rect=rectAt(x,y,item.width,item.height,5);
          if(rect.left<10||rect.right>size.x-10||rect.top<10||rect.bottom>bottom) continue;
          const end=connectorEnd(item.point,{...item,x,y});
          if(blocked.some(box=>overlapArea(rect,box))||lineObstacles.some(box=>segmentHitsRect(item.point,end,box))) continue;
          candidates.push({x,y,rect,end,score:gap*1.2+Math.abs(step)*9});
        }
      }
      candidates.sort((a,b)=>a.score-b.score);
      positions.push({item,candidates});
    }

    const compatible=(item,candidate,otherItem,other)=>
      !overlapArea(candidate.rect,other.rect)&&!segmentHitsRect(item.point,candidate.end,other.rect)&&
      !segmentHitsRect(otherItem.point,other.end,candidate.rect)&&!linesTouch(item.point,candidate.end,otherItem.point,other.end);
    const bySpace=positions.slice().sort((a,b)=>a.candidates.length-b.candidates.length);
    let best=[];
    for(const order of [positions,bySpace,bySpace.slice().reverse()]){
      const placed=[];
      for(const {item,candidates} of order){
        const candidate=candidates.find(candidate=>placed.every(other=>compatible(item,candidate,other.item,other)));
        if(candidate) placed.push({...candidate,item});
      }
      if(placed.length>best.length) best=placed;
      if(best.length===items.length) break;
    }
    // Try alternate placements when a tight cluster blocks a later label.
    let attempts=360;
    function search(remaining,placed){
      if(placed.length>best.length) best=placed;
      if(!remaining.length||best.length===items.length||attempts--<=0) return;
      remaining.sort((a,b)=>a.candidates.length-b.candidates.length);
      const [{item,candidates},...rest]=remaining;
      for(const candidate of candidates){
        const next=rest.map(({item:other,candidates:choices})=>({
          item:other,candidates:choices.filter(choice=>compatible(item,candidate,other,choice))
        }));
        if(next.every(entry=>entry.candidates.length)) search(next,[...placed,{...candidate,item}]);
        if(best.length===items.length||attempts<=0) return;
      }
    }
    if(best.length<items.length&&bySpace.every(entry=>entry.candidates.length)) search(bySpace,[]);
    return new Map(best.map(position=>[position.item.key,position]));
  }

  function layoutCallouts(){
    if(calloutEditMode && (activeMode==='complex'||activeMode==='region'||activeMode==='national')) return;
    const isNational=activeMode==='national';
    const data=isNational ? Object.fromEntries(nationalGovernorates.map(d=>[d.key,d])) : (activeMode==='region' ? districts : complexes);
    const layers=isNational ? nationalCalloutSets : calloutSets[activeMode];
    const selected=isNational ? null : (activeMode==='region' ? selectedDistrictKey : selectedComplexKey);
    const size = map.getSize();
    const mapRect = map.getContainer().getBoundingClientRect();
    const items = [];

    Object.entries(data).forEach(([key,d])=>{
      const origin=isNational ? d.coords : d.centroid;
      const point = map.latLngToContainerPoint(origin);
      const visible = (isNational || visibleKeys.includes(key)) && point.x>=-12&&point.x<=size.x+12&&point.y>=-12&&point.y<=size.y+12;
      layers.labels[key].setOpacity(visible?1:0);
      layers.halos[key].setStyle({opacity:visible ? .88 : 0});
      layers.leaders[key].setStyle({opacity:visible ? .78 : 0});
      layers.anchors[key].setStyle({opacity:visible?1:0,fillOpacity:visible?1:0});
      const node=layers.labels[key].getElement();
      if(node) {node.style.visibility=visible?'visible':'hidden'; node.tabIndex=visible?0:-1;}
      const dot=layers.anchors[key].getElement();
      if(dot) dot.style.pointerEvents=visible?'auto':'none';
      if(!visible) return;
      const el=document.getElementById(`lbl-${activeMode}-${key}`);
      const complexMode=activeMode==='complex'||isNational;
      const bounds=el?el.getBoundingClientRect():{width:complexMode?120:90,height:complexMode?54:40};
      const offset=isNational
        ? (nationalCalloutOffsets[key]||[76,-52])
        : (calloutOffsets[activeMode][key]||[76,-52]);
      const manual=manualComplexOffsets[key];
      const manualAngle=activeMode==='complex'&&Array.isArray(manual)&&manual.length===2&&manual.every(Number.isFinite)
        ? Math.atan2(manual[1],manual[0]) : null;
      items.push({key,point,manualAngle,width:Math.max(activeMode==='complex'?0:complexMode?112:78,bounds.width),height:Math.max(activeMode==='complex'?0:complexMode?50:38,bounds.height),preferredAngle:Math.atan2(offset[1],offset[0]),preferredRadius:Math.max(complexMode?82:68,Math.hypot(...offset))});
    });

    const obstacles=['.leaflet-control-zoom','.map-legend','.cbd-label'].map(selector=>document.querySelector(selector)).filter(Boolean).map(el=>{
      const r=el.getBoundingClientRect();
      return {left:r.left-mapRect.left-7,right:r.right-mapRect.left+7,top:r.top-mapRect.top-7,bottom:r.bottom-mapRect.top+7};
    });
    items.forEach(item=>item.neighbors=items.filter(other=>other!==item&&item.point.distanceTo(other.point)<150).length);
    items.sort((a,b)=>a.key===selected?-1:b.key===selected?1:b.neighbors-a.neighbors);

    const bottom=size.y-(document.getElementById('map-frame')?.classList.contains('google-active')?38:10);
    if(activeMode==='complex'){
      const positions=placeComplexCallouts(items,size,obstacles,bottom);
      items.forEach(item=>{
        const position=positions.get(item.key);
        const label=layers.labels[item.key];
        if(!position){
          label.setOpacity(0);
          const node=label.getElement();
          if(node){node.style.visibility='hidden';node.tabIndex=-1;}
          layers.halos[item.key].setStyle({opacity:0});
          layers.leaders[item.key].setStyle({opacity:0});
          return;
        }
        const isSelected=item.key===selected;
        layers.halos[item.key].setStyle({weight:isSelected?4:3,opacity:.8});
        layers.leaders[item.key].setStyle({weight:isSelected?2.2:1.35,opacity:isSelected?.95:.72});
        label.setLatLng(map.containerPointToLatLng(L.point(position.x,position.y)));
        const line=[data[item.key].centroid,map.containerPointToLatLng(position.end)];
        layers.halos[item.key].setLatLngs(line);
        layers.leaders[item.key].setLatLngs(line);
      });
      return;
    }

    const placed=[];
    const angleSteps=[0,-.34,.34,-.7,.7,-1.08,1.08,Math.PI];
    items.forEach(item=>{
      let best=null;
      const radii=[item.preferredRadius,item.preferredRadius+26,item.preferredRadius+52,item.preferredRadius+82,item.preferredRadius+112];
      radii.forEach(radius=>angleSteps.forEach(step=>{
        const angle=item.preferredAngle+step;
        const x=item.point.x+Math.cos(angle)*radius,y=item.point.y+Math.sin(angle)*radius;
        const rect=rectAt(x,y,item.width,item.height,7);
        if(rect.left<10||rect.right>size.x-10||rect.top<10||rect.bottom>size.y-(document.getElementById('map-frame')?.classList.contains('google-active')?38:10)) return;
        const labelOverlap=placed.reduce((sum,p)=>sum+overlapArea(rect,p.rect),0);
        const obstacleOverlap=obstacles.reduce((sum,o)=>sum+overlapArea(rect,o),0);
        const penalty=labelOverlap*24+obstacleOverlap*30+Math.abs(radius-item.preferredRadius);
        if(!best||penalty<best.penalty) best={x,y,rect,penalty};
      }));
      if(!best){
        const x=Math.max(item.width/2+12,Math.min(size.x-item.width/2-12,item.point.x+Math.cos(item.preferredAngle)*item.preferredRadius));
        const y=Math.max(item.height/2+12,Math.min(size.y-item.height/2-(document.getElementById('map-frame')?.classList.contains('google-active')?40:12),item.point.y+Math.sin(item.preferredAngle)*item.preferredRadius));
        best={x,y,rect:rectAt(x,y,item.width,item.height,7),penalty:Infinity};
      }
      item.x=best.x;item.y=best.y;placed.push({key:item.key,rect:best.rect});
    });

    items.forEach(item=>{
      layers.labels[item.key].setLatLng(map.containerPointToLatLng(L.point(item.x,item.y)));
      const nationalOrigin=isNational ? nationalLeaderOrigin(item.key,L.point(item.x,item.y)) : null;
      const anchorPoint=nationalOrigin ? nationalOrigin.point : item.point;
      const end=connectorEnd(anchorPoint,item);
      const origin=nationalOrigin ? nationalOrigin.latLng : data[item.key].centroid;
      if(nationalOrigin){
        layers.anchors[item.key].setLatLng(origin);
        layers.halos[item.key].setLatLngs([origin,map.containerPointToLatLng(end)]);
        layers.leaders[item.key].setLatLngs([origin,map.containerPointToLatLng(end)]);
      }else{
        layers.halos[item.key].setLatLngs([origin,map.containerPointToLatLng(end)]);
        layers.leaders[item.key].setLatLngs([origin,map.containerPointToLatLng(end)]);
      }
    });
  }

  function adminPasswordHash(value){
    return crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)).then(bytes=>Array.from(new Uint8Array(bytes)).map(byte=>byte.toString(16).padStart(2,'0')).join(''));
  }
  function getAdminPasswordHash(){
    try{return localStorage.getItem(ADMIN_PASSWORD_KEY)||'';}catch(error){return '';}
  }
  function closeAdminEditDialog(){
    const modal=document.getElementById('admin-edit-modal');
    modal.hidden=true;
    document.getElementById('admin-edit-form').reset();
  }
  function editCalloutConfig(mode=activeMode){
    const national=mode==='national';
    const region=mode==='region';
    return {
      mode,
      data:national?Object.fromEntries(nationalGovernorates.map(d=>[d.key,d])):(region?districts:complexes),
      layers:national?nationalCalloutSets:calloutSets[mode],
      offsets:national?nationalCalloutOffsets:calloutOffsets[mode],
      storageKey:national?SAVED_NATIONAL_OFFSETS_KEY:(region?SAVED_REGION_OFFSETS_KEY:SAVED_COMPLEX_OFFSETS_KEY),
      anchorOf:d=>national?d.coords:d.centroid
    };
  }
  function calloutLabelBox(mode,key){
    const config=editCalloutConfig(mode),marker=config.layers.labels[key],el=document.getElementById(`lbl-${mode}-${key}`);
    const point=map.latLngToContainerPoint(marker.getLatLng()),rect=el?.getBoundingClientRect();
    return {x:point.x,y:point.y,width:rect?.width||(mode==='national'?120:112),height:rect?.height||(mode==='national'?54:50)};
  }
  function syncCalloutLeader(mode,key){
    const config=editCalloutConfig(mode),marker=config.layers.labels[key],data=config.data[key];
    if(!marker||!data) return;
    const anchorLatLng=L.latLng(config.anchorOf(data)),anchor=map.latLngToContainerPoint(anchorLatLng),label=calloutLabelBox(mode,key),end=connectorEnd(anchor,label);
    const line=[anchorLatLng,map.containerPointToLatLng(end)];
    config.layers.halos[key].setLatLngs(line);
    config.layers.leaders[key].setLatLngs(line);
  }
  function persistCalloutOffsets(mode=activeMode){
    const config=editCalloutConfig(mode),offsets=Object.fromEntries(Object.entries(config.offsets).map(([key,value])=>[key,value.map(number=>Math.round(number))]));
    try{localStorage.setItem(config.storageKey,JSON.stringify(offsets));}catch(error){ /* local storage may be unavailable */ }
    const blob=new Blob([JSON.stringify({version:1,view:mode,offsets},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=`sise-${mode}-callout-offsets.json`;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function downloadAllCalloutOffsets(){
    const payload={version:1,generated_at:new Date().toISOString(),offsets:{complex:calloutOffsets.complex,region:calloutOffsets.region,national:nationalCalloutOffsets}};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='sise-all-callout-offsets.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function handleCalloutDrag(mode,key){
    const config=editCalloutConfig(mode),marker=config.layers.labels[key],anchor=map.latLngToContainerPoint(config.anchorOf(config.data[key])),label=map.latLngToContainerPoint(marker.getLatLng());
    config.offsets[key]=[Math.round(label.x-anchor.x),Math.round(label.y-anchor.y)];
    if(mode==='complex') manualComplexOffsets[key]=config.offsets[key];
    syncCalloutLeader(mode,key);
    try{localStorage.setItem(config.storageKey,JSON.stringify(config.offsets));}catch(error){ /* local storage may be unavailable */ }
  }
  function startCalloutEditing(){
    const mode=activeMode;
    if(mode!=='complex'&&mode!=='region'&&mode!=='national') return;
    const config=editCalloutConfig(mode);
    calloutEditMode=true;
    document.body.classList.add('admin-editing');
    map.dragging.disable();
    Object.keys(config.data).forEach(key=>{
      const marker=config.layers.labels[key];
      if(!marker) return;
      if(!marker[`_siseDragHandlerAttached_${mode}`]){
        marker.on('dragend',()=>handleCalloutDrag(mode,key));
        marker[`_siseDragHandlerAttached_${mode}`]=true;
      }
      if(marker.dragging) marker.dragging.enable();
      marker.setZIndexOffset(2000);
      syncCalloutLeader(mode,key);
    });
    const button=document.getElementById('btn-adjust-callouts');
    button.textContent='조정 종료';
    document.getElementById('btn-export-callout-offsets').hidden=false;
    closeAdminEditDialog();
  }
  function stopCalloutEditing(){
    calloutEditMode=false;
    document.body.classList.remove('admin-editing');
    map.dragging.enable();
    Object.values(calloutSets.complex.labels).forEach(marker=>{if(marker.dragging) marker.dragging.disable();marker.setZIndexOffset(0);});
    Object.values(calloutSets.region.labels).forEach(marker=>{if(marker.dragging) marker.dragging.disable();marker.setZIndexOffset(0);});
    Object.values(nationalCalloutSets.labels).forEach(marker=>{if(marker.dragging) marker.dragging.disable();marker.setZIndexOffset(0);});
    document.getElementById('btn-adjust-callouts').textContent='표식 위치 조정';
    document.getElementById('btn-export-callout-offsets').hidden=true;
    scheduleCalloutLayout();
  }
  async function openAdminEditDialog(){
    if(activeMode!=='complex'&&activeMode!=='region'&&activeMode!=='national'){alert('아파트 단지별, 바그다드 지역별 또는 이라크 전체 지도에서 실행해 주세요.');return;}
    const modal=document.getElementById('admin-edit-modal'),hasPassword=Boolean(getAdminPasswordHash()),confirmWrap=document.getElementById('admin-edit-confirm-wrap'),help=document.getElementById('admin-edit-help'),submit=document.getElementById('admin-edit-submit');
    confirmWrap.hidden=hasPassword;
    help.textContent=hasPassword?'이 브라우저의 잠금번호를 입력해야 표식 위치를 수정할 수 있습니다.':'처음 사용하는 경우 이 브라우저에 이 브라우저의 잠금번호를 설정합니다. 비밀번호는 이 브라우저에만 저장됩니다.';
    submit.textContent=hasPassword?'비밀번호 확인 후 시작':'비밀번호 설정 후 시작';
    modal.hidden=false;
    document.getElementById('admin-edit-password').focus();
  }

  let calloutFrame=0;
  function scheduleCalloutLayout(){
    cancelAnimationFrame(calloutFrame);
    calloutFrame=requestAnimationFrame(layoutCallouts);
  }
  map.on('move zoom',()=>{if(activeMode!=='complex') scheduleCalloutLayout();});
  map.on('moveend zoomend resize',scheduleCalloutLayout);

  let legendDiv;
  const legend=L.control({position:'topright'});
  legend.onAdd=()=>{legendDiv=L.DomUtil.create('div','map-legend');return legendDiv;};
  legend.addTo(map);

  const educationTypes={
    primary:{label:'초등학교',color:'#2563EB'},
    middle:{label:'중학교',color:'#0F9D8A'},
    high:{label:'고등학교',color:'#7C3AED'},
    university:{label:'대학교',color:'#1E3A5F'},
    unknown:{label:'School',color:'#64748B'},
    hospital:{label:'병원',color:'#16A34A'}
  };
  const educationLayers=Object.fromEntries(Object.keys(educationTypes).map(type=>[type,L.layerGroup()]));
  const educationEnabled={primary:false,middle:false,high:false,university:false,unknown:false,hospital:false};
  let educationLoadedMode=null;
  let educationLoadedBounds=null;
  let educationLoading=false;
  let educationError='';
  let educationLoadedTypes='';
  let bundledEducationPromise=null;
  let facilityRevision=0;
  let googleFacilityResults=null;
  let googleFacilitySearchKey='';
  let facilitySearchTimer;

  function scheduleFacilitySearch(){
    clearTimeout(facilitySearchTimer);
    if(activeMode==='national'||!Object.values(educationEnabled).some(Boolean)) return;
    if(!usesGoogleFacilities()){
      loadEducationForCurrentView();
      return;
    }
    facilitySearchTimer=setTimeout(loadEducationForCurrentView,450);
  }

  function usesGoogleFacilities(){
    return document.getElementById('map-frame').classList.contains('google-active');
  }

  map.on('moveend resize',scheduleFacilitySearch);
  map.on('basemapchange',()=>{
    clearTimeout(facilitySearchTimer);
    googleFacilitySearchKey='';
    facilityRevision++;
    educationLoading=false;
    educationError='';
    educationLoadedMode=null;
    googleFacilityResults=null;
    clearEducationLayers();
    updateLegend();
    loadEducationForCurrentView();
  });

  function classifyEducation(tags={}){
    const name=String(tags.name||tags['name:ar']||tags['name:en']||'');
    const amenity=String(tags.amenity||'').toLowerCase();
    const level=String(tags['school:level']||tags.education||'').toLowerCase();
    if(['hospital','clinic','doctors'].includes(amenity)) return 'hospital';
    if(['university','college'].includes(amenity)||/جامعة|جامعه|university|university college/i.test(name)) return 'university';
    if(/ابتدائية|ابتدائي|primary|elementary|basic/.test((name+' '+level).toLowerCase())) return 'primary';
    if(/متوسطة|متوسط|intermediate|middle/.test((name+' '+level).toLowerCase())) return 'middle';
    if(/اعدادية|إعدادية|ثانوية|ثانوي|secondary|high school|preparatory/.test((name+' '+level).toLowerCase())) return 'high';
    if(amenity==='school'||tags['building']==='school'||tags['school:level']) return 'unknown';
    return null;
  }
  const facilityGlyphs={
    primary:'M8 12A5 5 0 0 0 3 11V4a5 5 0 0 1 5 1.6A5 5 0 0 1 13 4v7a5 5 0 0 0-5 1ZM8 6v6',
    middle:'M3 11.5 11.5 3l1.5 1.5-8.5 8.5H3v-1.5Zm6.8-6.8 1.5 1.5M8 13h5',
    high:'M2.5 7 8 2.8 13.5 7M4 7v6h8V7M7 13V9h2v4M7 6h2',
    university:'M2 6.5 8 3l6 3.5L8 10 2 6.5ZM4.5 8v3.2c1.8 1.4 5.2 1.4 7 0V8M14 6.5v4',
    hospital:'M8 4.4v7.2M4.4 8h7.2',
    unknown:'M3.5 5.5 8 2.8l4.5 2.7V13h-9V5.5ZM6.8 13V9.2h2.4V13'
  };
  function educationIconSvg(type){
    return `<span class="facility-icon" data-facility-kind="${type}" style="--facility-color:${educationTypes[type].color}"
      aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45"
      stroke-linecap="round" stroke-linejoin="round"><path d="${facilityGlyphs[type]}"/></svg></span>`;
  }
  function escapeEducationText(value){
    return String(value||'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
  function arabicToLatin(value){
    const map={ا:'a',أ:'a',إ:'i',آ:'a',ب:'b',ت:'t',ث:'th',ج:'j',ح:'h',خ:'kh',د:'d',ذ:'dh',ر:'r',ز:'z',س:'s',ش:'sh',ص:'s',ض:'d',ط:'t',ظ:'z',ع:'a',غ:'gh',ف:'f',ق:'q',ك:'k',ل:'l',م:'m',ن:'n',ه:'h',و:'w',ي:'y',ى:'a',ة:'a',ء:'',ؤ:'w',ئ:'y',ﻻ:'la'};
    const terms=[['المدرسة','School'],['مدرسة','School'],['جامعة','University'],['كلية','College'],['مستشفى','Hospital'],['مستوصف','Clinic'],['ابتدائية','Primary School'],['متوسطة','Middle School'],['إعدادية','High School'],['اعدادية','High School'],['ثانوية','High School']];
    let text=String(value||'').trim();
    terms.forEach(([from,to])=>{text=text.replaceAll(from,' '+to+' ');});
    return text.split('').map(char=>map[char]??char).join('').replace(/[^A-Za-z0-9&'().,\-/ ]/g,' ').replace(/\s+/g,' ').trim();
  }
  function educationName(tags={},type){
    const englishCandidate=String(tags['name:en']||tags['official_name:en']||tags.name_en||'').trim();
    const english=englishCandidate&&!/[\\u0600-\\u06FF]/.test(englishCandidate)?englishCandidate:'';
    const raw=String(tags.name||'').trim();
    const latinRaw=raw&&!/[\\u0600-\\u06FF]/.test(raw)?raw:'';
    const fallback={primary:'Primary School',middle:'Middle School',high:'High School',university:'University',unknown:'School',hospital:'Hospital'};
    return english||latinRaw||arabicToLatin(raw)||fallback[type]||'Education Facility';
  }
  // One canonical English institution name per university. Department and
  // faculty POIs inherit the parent name, then lose to its main campus marker.
  const universityNames=[
    [/جامعة ابن سينا|جامعه ابن سينا|ibn sina university/i,'Ibn Sina University for Medical and Pharmaceutical Sciences'],
    [/جامعة تكنولوجيا المعلومات والاتصالات|جامعة تكنلوجيا المعلومات والاتصالات/i,'University of Information Technology and Communications'],
    [/جامعة الدفاع للدراسات العسكرية|iraqi defense university/i,'Iraqi Defense University for Military Studies'],
    [/الجامعة الامريكية|american university of iraq|american university in baghdad/i,'American University of Iraq, Baghdad'],
    [/جامعة النهرين|al.?nahrain university|nahrain university|nahreen university/i,'Al-Nahrain University'],
    [/الجامعة المستنصرية|الجامعه المستنصريه|المستنصرية|al.?mustansiriyah university|mustansiriya university/i,'Mustansiriyah University'],
    [/الجامعة العراقية|al.?iraqia university|iraqi university|al.?iraqi university/i,'Al-Iraqia University'],
    [/جامعة بغداد|baghdad university|university of baghdad/i,'University of Baghdad'],
    [/الجامعة التقنية الوسطى|middle technical university/i,'Middle Technical University'],
    [/الجامعة التكنولوجية|university of technology/i,'University of Technology'],
    [/جامعة المشرق|mashreq university|almashreq university/i,'Mashreq University'],
    [/جامعة البيان|albayan university|al bayan university/i,'Al-Bayan University'],
    [/جامعة الشعب/i,'Al-Shaab University'],
    [/جامعة كلكامش|كلكامش الجامعة/i,'Gilgamesh University'],
    [/جامعة أوروك|جامعة اوروك|جامعه اوروك|uruk university/i,'Uruk University'],
    [/جامعة التراث|كلية التراث الجامعة|al.?turath university/i,'Al-Turath University'],
    [/جامعة الفراهيدي|al.?farahidi university/i,'Al-Farahidi University'],
    [/جامعة اشور|كلية آشور الجامعة|ashur university/i,'Ashur University'],
    [/جامعة الامام الكاظم|جامعة الإمام الكاظم/i,'Imam Al-Kadhim University'],
    [/كلية الامام الاعظم الجامعة|كلية الأمام الاعظم الجامعة/i,'Imam Al-Azam University College'],
    [/جامعة المصطفى الامين/i,'Al-Mustafa Al-Amin University'],
    [/جامعة المصطفى العالمية/i,'Al-Mustafa International University'],
    [/كلية المصطفى الجامعة|almustafa university college/i,'Al-Mustafa University College'],
    [/جامعة الأمين|جامعة الامين|al.?ameen university/i,'Al-Ameen University'],
    [/جامعة البكر/i,'Al-Bakr University'],
    [/جامعة الكرخ للعلوم|al.?karkh.*university/i,'Al-Karkh University of Science'],
    [/كلية المنصور الجامعة/i,'Al-Mansour University College'],
    [/كلية الرافدين الجامعة|al.?rafidain university/i,'Al-Rafidain University College'],
    [/كلي[ةه] الرشيد الجامعه/i,'Al-Rasheed University College'],
    [/كلية ابن خلدون الجامعة/i,'Ibn Khaldun University College'],
    [/كلية المدائن الجامعة|al.?mada.in university college/i,'Al-Madain University College'],
    [/كلية الشرق الأوسط الجامعة/i,'Middle East University College'],
    [/كلية الهادي الجامعة|كلية الهادي/i,'Al-Hadi University College'],
    [/كلية الباني الجامعة/i,'Al-Bani University College'],
    [/كلية النسور الجامعة|al.?nisour university college/i,'Al-Nisour University College'],
    [/كلية الامال|كلية الآمال/i,'Al-Amal University College'],
    [/كلية الحكمة الجامعة/i,'Al-Hikma University College'],
    [/كلية اليرموك الجامعة/i,'Al-Yarmouk University College'],
    [/كلية الإسراء الجامعة|كلية الأسراء ألجامعة|كلية الاسراء الجامعة|al.?esraa university/i,'Al-Esraa University'],
    [/كلية النخبة الجامعة/i,'Al-Nukhba University College'],
    [/كلية بغداد للعلوم الطبية الجامعة/i,'Baghdad University College of Medical Sciences'],
    [/كلية اصول الدين الجامعة|كلية أصول الدين الجامعة/i,'Usul Al-Din University College'],
    [/كلية الفارابي.*الجامعة|al farabi university/i,'Al-Farabi University'],
    [/مدينة العلم الجامعة|medinat al alam university/i,'Madinat Al-Ilm University']
  ];
  function universityName(tags={}){
    const raw=[tags.name,tags['name:ar'],tags['name:en'],tags['official_name:en'],tags.operator].filter(Boolean).join(' ');
    if(/مدرسة|school|مستشفى|hospital|المدخل|باب الخلفي|back door|مركز تدريب|training center|المركز الاكاديمي|academic center|المجمع العلمي|academy of science/i.test(raw)) return null;
    for(const [pattern,name] of universityNames) if(pattern.test(raw)) return name;
    const english=String(tags['name:en']||tags['official_name:en']||tags.name||'').trim();
    if(!/[\u0600-\u06FF]/.test(english)&&/\b(university|university college)\b/i.test(english)){
      const parent=english.split(/\s*[-–/,]\s*(?=(college|faculty|department|school|building|campus)\b)/i)[0].trim();
      return parent.replace(/\s+/g,' ');
    }
    return null;
  }
  function universityPriority(element){
    const tags=element.tags||{},raw=String(tags.name||'');
    return (tags.amenity==='university'?5:0)
      + (/^\s*(جامعة|جامعه|الجامعة|الجامعه)/.test(raw)?6:0)
      + (/^\s*كلية.+الجامعة(?:\s|$)/.test(raw)?4:0)
      + (tags['name:en']?2:0)
      - (/كلية|كليه|قسم|faculty|department|college of|بناية|مبنى|فرع|بوابة|مدخل/i.test(raw)?5:0);
  }
  function clearEducationLayers(){
    Object.values(educationLayers).forEach(layer=>layer.clearLayers());
  }

  function setEducationLayerVisibility(){
    Object.entries(educationLayers).forEach(([type,layer])=>{
      const schoolEnabled=educationEnabled.primary||educationEnabled.middle||educationEnabled.high;
      const visible=activeMode!=='national'&&(educationEnabled[type]||(type==='unknown'&&schoolEnabled));
      if(visible){if(!map.hasLayer(layer)) layer.addTo(map);}
      else if(map.hasLayer(layer)) map.removeLayer(layer);
    });
  }

  function educationQuery(bounds,types){
    const south=bounds.getSouth(),west=bounds.getWest(),north=bounds.getNorth(),east=bounds.getEast();
    const box=`${south},${west},${north},${east}`;
    const clauses=[];
    if(types.some(type=>['primary','middle','high'].includes(type))){
      clauses.push(`node["amenity"="school"](${box});`,`way["amenity"="school"](${box});`,`node["school:level"](${box});`,`way["school:level"](${box});`);
    }
    if(types.includes('university')) clauses.push(`node["amenity"~"university|college"](${box});`,`way["amenity"~"university|college"](${box});`);
    if(types.includes('hospital')) clauses.push(`node["amenity"~"hospital|clinic|doctors"](${box});`,`way["amenity"~"hospital|clinic|doctors"](${box});`);
    return `[out:json][timeout:8];(${clauses.join('')});out center tags qt;`;
  }

  async function loadBundledEducationElements(){
    if(!bundledEducationPromise){
      bundledEducationPromise=fetch('./data/facilities.json',{cache:'force-cache'})
        .then(response=>response.ok?response.json():null)
        .then(data=>Array.isArray(data?.elements)&&data.elements.length?data.elements:null)
        .catch(()=>null);
    }
    return bundledEducationPromise;
  }

  const EDUCATION_CACHE_KEY='sise-education-cache-v1';
  function readEducationCache(){
    try{return JSON.parse(localStorage.getItem(EDUCATION_CACHE_KEY)||'{}');}catch(error){return {};}
  }
  function cachedEducationElements(mode,bounds,types){
    const entry=readEducationCache()[mode];
    if(!entry||!Array.isArray(entry.elements)||!Array.isArray(entry.bounds)||!Array.isArray(entry.types)) return null;
    if(!types.every(type=>entry.types.includes(type))) return null;
    const cachedBounds=L.latLngBounds([[entry.bounds[0],entry.bounds[1]],[entry.bounds[2],entry.bounds[3]]]);
    return cachedBounds.contains(bounds)?entry.elements:null;
  }
  function saveEducationCache(mode,bounds,types,elements){
    try{
      const cache=readEducationCache();
      cache[mode]={savedAt:Date.now(),types,bounds:[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()],elements};
      localStorage.setItem(EDUCATION_CACHE_KEY,JSON.stringify(cache));
    }catch(error){ /* storage quota or private mode */ }
  }

  function addFacilityMarker(position,type,name,placeId){
    const label=type==='unknown'?'학교 · 학급 구분 미확인':educationTypes[type].label;
    const marker=L.marker(position,{pane:'educationPane',riseOnHover:true,icon:L.divIcon({
      className:'facility-marker',html:educationIconSvg(type),iconSize:[22,22],iconAnchor:[11,11]
    })});
    const tooltip=document.createElement('span');
    tooltip.textContent=name;
    marker.bindTooltip(tooltip,{direction:'top',offset:[0,-10],opacity:.96});
    const googleLink=placeId
      ? '<span><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(name)+'&amp;query_place_id='+encodeURIComponent(placeId)+'">Google 지도에서 보기 ↗</a></span>'
      : '';
    marker.bindPopup(`<div class="education-popup"><b>${escapeEducationText(name)}</b><span>${label}</span>${googleLink}</div>`,{closeButton:true,autoPan:false});
    marker.on('click',event=>L.DomEvent.stopPropagation(event));
    marker.addTo(educationLayers[type]);
  }

  async function searchGoogleFacilities(bounds,types){
    const key=[activeMode,types.join(','),...bounds.toBBoxString().split(',').map(value=>Number(value).toFixed(5))].join('|');
    if(googleFacilitySearchKey===key) return;
    googleFacilitySearchKey=key;
    const revision=++facilityRevision;
    const center=bounds.getCenter();
    const radius=Math.ceil(Math.max(center.distanceTo(bounds.getNorthEast()),center.distanceTo(bounds.getNorthWest())));
    if(radius>50000){
      educationLoading=false;
      googleFacilityResults=null;
      clearEducationLayers();
      educationError='학교·병원을 검색하려면 지도를 확대해 주세요.';
      updateLegend();
      return;
    }
    educationLoading=true;
    educationError='';
    updateLegend();
    const schoolTypes=['primary','middle','high'].filter(type=>types.includes(type));
    const requests=[];
    if(schoolTypes.length){
      requests.push({group:'school',includedTypes:[
        'school',...(schoolTypes.includes('primary')?['primary_school']:[]),
        ...(schoolTypes.some(type=>type!=='primary')?['secondary_school']:[])
      ]});
    }
    if(types.includes('university')) requests.push({group:'university',includedTypes:['university']});
    if(types.includes('hospital')) requests.push({group:'hospital',includedTypes:['hospital']});

    try{
      const {Place}=await google.maps.importLibrary('places');
      if(revision!==facilityRevision) return;
      const responses=await Promise.allSettled(requests.map(async ({group,includedTypes})=>{
        const {places}=await Place.searchNearby({
          fields:['id','displayName','location','types'],
          locationRestriction:{center:{lat:center.lat,lng:center.lng},radius:Math.max(radius,1)},
          includedTypes,maxResultCount:20,rankPreference:'DISTANCE',language:'ar'
        });
        return {group,places};
      }));
      if(revision!==facilityRevision||!usesGoogleFacilities()||activeMode==='national') return;
      clearEducationLayers();
      const seen=new Set();
      for(const response of responses){
        if(response.status!=='fulfilled') continue;
        const {group,places}=response.value;
        for(const place of places){
          if(!place.location||!place.id||seen.has(place.id)) continue;
          const point=L.latLng(place.location.lat(),place.location.lng());
          if(!bounds.contains(point)) continue;
          const name=place.displayName||'';
          const type=group!=='school'?group:place.types?.includes('primary_school')?'primary':classifyEducation({amenity:'school',name});
          if(!type||(group==='school'&&!['primary','middle','high','unknown'].includes(type))) continue;
          if(type!=='unknown'&&!educationEnabled[type]) continue;
          if(type==='unknown'&&!['primary','middle','high'].some(key=>educationEnabled[key])) continue;
          seen.add(place.id);
          addFacilityMarker(point,type,name||educationTypes[type].label,place.id);
        }
      }
      googleFacilityResults=seen.size;
      const failures=responses.filter(result=>result.status==='rejected').length;
      if(failures){
        googleFacilitySearchKey='';
        educationError=failures===responses.length
          ? 'Google Places 검색 실패 · 지도를 이동하거나 다시 선택해 주세요.'
          : '일부 시설을 불러오지 못했습니다.';
      }
    }catch(error){
      if(revision===facilityRevision){
        googleFacilitySearchKey='';
        educationError='Google Places를 불러오지 못했습니다.';
      }
    }finally{
      if(revision===facilityRevision){
        educationLoading=false;
        setEducationLayerVisibility();
        updateLegend();
      }
    }
  }

  async function loadEducationForCurrentView(){
    if(activeMode==='national') return;
    const bounds=map.getBounds();
    const requestedTypes=Object.keys(educationEnabled).filter(type=>educationEnabled[type]).sort();
    if(!requestedTypes.length) return;
    if(usesGoogleFacilities()){
      await searchGoogleFacilities(bounds,requestedTypes);
      return;
    }
    if(educationLoading) return;
    const revision=facilityRevision;
    await loadOpenStreetMapFacilities(bounds,requestedTypes,revision);
  }

  async function loadOpenStreetMapFacilities(bounds,requestedTypes,revision){
    const requestedTypesKey=requestedTypes.join(',');
    if(!educationError&&educationLoadedMode===activeMode&&educationLoadedTypes===requestedTypesKey&&educationLoadedBounds&&educationLoadedBounds.contains(bounds)) return;
    educationLoading=true;
    educationError='';
    updateLegend();
    try{
      let elements=cachedEducationElements(activeMode,bounds,requestedTypes);
      if(!elements) elements=await loadBundledEducationElements();
      if(elements) saveEducationCache(activeMode,bounds,requestedTypes,elements);
      if(!elements){
        const query=educationQuery(bounds,requestedTypes);
        const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
        let response=null;
        for(const endpoint of endpoints){
          try{
            const controller=new AbortController();
            const timeout=setTimeout(()=>controller.abort(),8000);
            try{
              const candidate=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:'data='+encodeURIComponent(query),cache:'no-store',signal:controller.signal});
              if(candidate.ok){response=candidate;break;}
            }finally{clearTimeout(timeout);}
          }catch(error){ /* try next endpoint */ }
        }
        if(!response) throw new Error('facility data unavailable');
        const data=await response.json();
        elements=data.elements||[];
        saveEducationCache(activeMode,bounds,requestedTypes,elements);
      }
      if(revision!==facilityRevision) return;
      clearEducationLayers();
      const universities=new Map(),seen=new Set();
      const addMarker=(element,type,name)=>addFacilityMarker(
        [Number(element.lat??element.center?.lat),Number(element.lon??element.center?.lon)],type,name
      );
      elements.forEach(element=>{
        const tags=element.tags||{},type=classifyEducation(tags);
        if(!type) return;
        const lat=Number(element.lat??element.center?.lat),lng=Number(element.lon??element.center?.lon);
        if(!Number.isFinite(lat)||!Number.isFinite(lng)) return;
        if(type==='university'){
          const name=universityName(tags);
          if(!name) return; // Faculty/department POI without a confirmed parent.
          const existing=universities.get(name);
          const priority=universityPriority(element);
          if(!existing||priority>existing.priority) universities.set(name,{element,priority});
          return;
        }
        const displayName=educationName(tags,type);
        const key=`${type}|${displayName.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()||element.id}`;
        if(seen.has(key)) return;
        seen.add(key);
        addMarker(element,type,displayName);
      });
      universities.forEach(({element},name)=>addMarker(element,'university',name));
      educationLoadedMode=activeMode;
      educationLoadedTypes=requestedTypesKey;
      educationLoadedBounds=bounds;
    }catch(error){
      if(revision!==facilityRevision) return;
      clearEducationLayers();
      educationLoadedMode=null;
      educationLoadedTypes='';
      educationLoadedBounds=null;
      educationError='학교·병원 위치를 불러오지 못했습니다. 범례를 다시 눌러 재시도해 주세요.';
    }finally{
      if(revision===facilityRevision){
        educationLoading=false;
        setEducationLayerVisibility();
        updateLegend();
      }
    }
  }

  function toggleEducationType(type){
    educationEnabled[type]=!educationEnabled[type];
    setEducationLayerVisibility();
    clearTimeout(facilitySearchTimer);
    if(educationEnabled[type]) loadEducationForCurrentView();
    else if(usesGoogleFacilities()){
      googleFacilityResults=null;
      if(!Object.values(educationEnabled).some(Boolean)){
        facilityRevision++;
        googleFacilitySearchKey='';
        educationLoading=false;
        educationError='';
        clearEducationLayers();
      }
    }
    updateLegend();
  }

  function educationControlsHtml(){
    if(activeMode==='national') return '';
    const buttons=Object.entries(educationTypes).filter(([type])=>type!=='unknown').map(([type,item])=>`<button type="button" class="education-toggle${educationEnabled[type]?' active':''}" data-education-type="${type}" aria-pressed="${educationEnabled[type]}">${educationIconSvg(type)}${item.label}</button>`).join('');
    const googleSource=usesGoogleFacilities();
    const source=googleSource?'Google Maps':'OpenStreetMap';
    const results=googleSource&&googleFacilityResults!==null?` · 검색 결과 ${googleFacilityResults}곳`:'';
    return `<div class="education-controls"><strong>학교·병원 표시</strong>${buttons}<span class="education-note">${source}${results}</span>${educationLoading?'<span class="education-loading">학교·병원 위치 불러오는 중…</span>':educationError?`<span class="education-loading">${educationError}</span>`:'<span class="education-note">지도를 이동하면 검색 결과가 갱신됩니다</span>'}</div>`;
  }

  function bindEducationControls(){
    legendDiv.querySelectorAll('[data-education-type]').forEach(button=>{
      button.addEventListener('click',()=>toggleEducationType(button.dataset.educationType));
    });
  }

  function updateLegend(){
    const showEducationLegend=activeMode!=='national';
    legendDiv.style.display=showEducationLegend?'block':'none';
    legendDiv.innerHTML=showEducationLegend?educationControlsHtml():'';
    bindEducationControls();
  }
  function updateCalloutTexts(){
    const rows=activeMode==='region'?districts:complexes;
    if(activeMode!=='national'){
      const values=visibleKeys.map(k=>metricValue(rows[k])).filter(Number.isFinite);
      for(const [k,row] of Object.entries(rows)){
        const v=metricValue(row), lo=Math.min(...values), hi=Math.max(...values);
        const color=Number.isFinite(v)?'hsl(22 89% '+(hi===lo?55:79-37*(v-lo)/(hi-lo))+'%)':'#a6adb4';
        document.getElementById('lbl-'+activeMode+'-'+k)?.style.setProperty('--pin-color',color);
        calloutSets[activeMode].anchors[k].setStyle({color});
        if(activeMode==='region')polyLayers[k].setStyle({fillColor:color,fillOpacity:visibleKeys.includes(k) ? .52 : .02});
      }
    }
    [['region',districts],['complex',complexes]].forEach(([mode,data])=>{
      Object.entries(data).forEach(([key,d])=>{
        const el=document.querySelector(`#lbl-${mode}-${key} .callout-prices`);
        if(el) el.innerHTML=calloutPricesHtml(d);
      });
    });
    Object.entries(polyLayers).forEach(([key,poly])=>{
      poly._regionTooltip=districtTooltip(districts[key]);
      if(activeMode==='region'){
        poly.unbindTooltip();
        if(visibleKeys.includes(key))poly.bindTooltip(poly._regionTooltip,{sticky:true});
      }
    });
    Object.entries(complexes).forEach(([key,d])=>calloutSets.complex.anchors[key].setPopupContent(popupHtml(d)));
  }

  function styleSelection(mode,selectedKey){
    const layers=calloutSets[mode];
    Object.keys(layers.labels).forEach(key=>{
      const el=document.getElementById(`lbl-${mode}-${key}`);
      if(el) el.classList.toggle('selected',key===selectedKey);
      layers.labels[key].setZIndexOffset(key===selectedKey?1000:0);
      layers.halos[key].setStyle({color:'#fff',weight:key===selectedKey?7:5.5,opacity:.9});
      layers.leaders[key].setStyle({color:key===selectedKey?'#D94800':'#374151',weight:key===selectedKey?3.2:2.2,opacity:.94});
      layers.anchors[key].setRadius(key===selectedKey?5:4);
      layers.anchors[key].setStyle({weight:key===selectedKey?3:2});
      if(key===selectedKey){layers.leaders[key].bringToFront();layers.anchors[key].bringToFront();}
    });
  }

  function clearDistrictSelection(){
    selectedDistrictKey=null; selectedHistoryKey='all'; renderTrend();
    Object.values(polyLayers).forEach(poly=>{poly.setStyle({weight:1.5});poly.closeTooltip();});
    styleSelection('region',null);
    document.querySelectorAll('.district-row').forEach(r=>r.classList.remove('active'));
    map.flyToBounds(fullBounds,{padding:[24,24],duration:.6,animate:false});
    scheduleCalloutLayout();
  }

  function selectDistrict(key){
    if(activeMode!=='region'||!visibleKeys.includes(key)||!districts[key]) return;
    if(selectedDistrictKey===key){
      clearDistrictSelection();
      return;
    }
    selectedDistrictKey=key; selectedHistoryKey=key; renderTrend();
    Object.entries(polyLayers).forEach(([k,poly])=>{poly.setStyle({weight:k===key?3:1.5});if(k===key)poly.bringToFront();});
    styleSelection('region',key);
    document.querySelectorAll('.district-row').forEach(r=>r.classList.toggle('active',r.dataset.key===key));
    document.querySelector(`.district-row[data-key="${key}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});
    map.flyToBounds(polyLayers[key].getBounds(),{padding:[60,60],maxZoom:14,duration:.6,animate:false});
    polyLayers[key].openTooltip();
  }

  function clearComplexSelection(){
    selectedComplexKey=null; selectedHistoryKey='all'; renderTrend();
    map.closePopup();
    styleSelection('complex',null);
    document.querySelectorAll('.district-row').forEach(r=>r.classList.remove('active'));
    map.flyToBounds(complexBounds,{padding:[55,55],duration:.6,animate:false});
    scheduleCalloutLayout();
  }

  function selectComplex(key){
    if(activeMode!=="complex"||!visibleKeys.includes(key)||!complexes[key]) return;
    if(selectedComplexKey===key){
      clearComplexSelection();
      return;
    }
    selectedComplexKey=key; selectedHistoryKey=key; renderTrend();
    styleSelection('complex',key);
    document.querySelectorAll('.district-row').forEach(r=>r.classList.toggle('active',r.dataset.key===key));
    document.querySelector(`.district-row[data-key="${key}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});
    map.flyTo(complexes[key].centroid,Math.max(map.getZoom(),14),{duration:.6,animate:false});
    calloutSets.complex.anchors[key].openPopup();
  }

  function clearGovernorateSelection(){
    selectedHistoryKey='all';
    renderTrend();
    document.querySelectorAll('.district-row').forEach(r=>r.classList.remove('active'));
    Object.values(nationalMarkerLayers).forEach(marker=>marker.getElement()?.classList.remove('selected'));
    Object.values(nationalCalloutSets.halos).forEach(halo=>halo.setStyle({color:'#fff',weight:5.5,opacity:.88}));
    Object.values(nationalCalloutSets.leaders).forEach(leader=>leader.setStyle({color:'#374151',weight:2.2,opacity:.94}));
    Object.values(nationalCalloutSets.anchors).forEach(anchor=>anchor.setStyle({color:'#374151',weight:2.3}));
    map.fitBounds(nationalBounds,{padding:[24,24],duration:.6,animate:false});
    scheduleCalloutLayout();
  }

  function selectGovernorate(key){
    if(activeMode!=='national') return;
    const d=nationalGovernorates.find(item=>item.key===key); if(!d) return;
    if(nationalMarkerLayers[key]?.getElement()?.classList.contains('selected')){
      clearGovernorateSelection();
      return;
    }
    selectedHistoryKey=key;
    renderTrend();
    document.querySelectorAll('.district-row').forEach(r=>r.classList.toggle('active',r.dataset.key===key));
    document.querySelector(`.district-row[data-key="${key}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});
    Object.values(nationalMarkerLayers).forEach(marker=>marker.getElement()?.classList.remove('selected'));
    Object.values(nationalCalloutSets.halos).forEach(halo=>halo.setStyle({color:'#fff',weight:5.5,opacity:.88}));
    Object.values(nationalCalloutSets.leaders).forEach(leader=>leader.setStyle({color:'#374151',weight:2.2,opacity:.94}));
    Object.values(nationalCalloutSets.anchors).forEach(anchor=>anchor.setStyle({color:'#315EBA',weight:2}));
    nationalMarkerLayers[key]?.getElement()?.classList.add('selected');
    nationalCalloutSets.halos[key]?.setStyle({color:'#fff',weight:7,opacity:.9});
    nationalCalloutSets.leaders[key]?.setStyle({color:'#D94800',weight:3.2,opacity:.98});
    nationalCalloutSets.anchors[key]?.setStyle({color:'#D94800',weight:3});
    map.flyTo(d.coords,Math.max(map.getZoom(),10),{duration:.6,animate:false});
  }

  function updateNationalMarkerTexts(){
    nationalGovernorates.forEach(d=>{
      const el=document.getElementById(`lbl-national-${d.key}`);
      if(!el) return;
      const price=el.querySelector('.price'); if(price) price.textContent=nationalCalloutPrice(d);
      nationalMarkerLayers[d.key]?.setTooltipContent(`${d.nameKr} · ${nationalCalloutPrice(d)}/m²`);
    });
  }

  function switchMode(mode){
    if(calloutEditMode) stopCalloutEditing();
    if(mode===activeMode) return;
    selectedHistoryKey='all'; selectedComplexKey=selectedDistrictKey=null;
    for(const node of Object.values(nationalMarkerLayers))node.getElement()?.classList.remove('selected');
    $('quality-filter').value='all'; $('metric').value='price';
    activeMode=mode;
    map.closePopup();
    const regionBtn=document.getElementById('btn-region-view');
    const complexBtn=document.getElementById('btn-complex-view');
    const nationalBtn=document.getElementById('btn-national-view');
    nationalBtn.classList.toggle('active',mode==='national');
    regionBtn.classList.toggle('active',mode==='region');
    complexBtn.classList.toggle('active',mode==='complex');
    regionBtn.setAttribute('aria-pressed',mode==='region');
    complexBtn.setAttribute('aria-pressed',mode==='complex');
    nationalBtn.setAttribute('aria-pressed',mode==='national');

    if(mode==='national'){
      map.removeLayer(calloutGroups.complex);map.removeLayer(calloutGroups.region);map.addLayer(nationalLayerGroup);
      Object.values(polyLayers).forEach(poly=>{poly.closeTooltip();poly.unbindTooltip();poly.setStyle({fillOpacity:0,opacity:0});});
      greenZoneLayers.forEach(layer=>layer.setStyle?layer.setStyle({opacity:0,fillOpacity:0}):layer.setOpacity(0));
      viewTitle.textContent='이라크 전체 주별 시세';viewSub.textContent='IRAQ GOVERNORATES';
      viewNote.textContent='Ibaity 전국 통계 기준 · 왼쪽 주별 리스트 또는 지도 표식을 클릭하면 해당 지역으로 이동합니다';
      listPanelTitle.textContent='이라크 18개 주';listPanelCount.textContent='18 GOVERNORATES';mapPanelCount.textContent='주도 기준 대표 위치';
      map.fitBounds(nationalBounds,{padding:[24,24]});
    }else if(mode==='region'){
      setGreenZoneVisibility(true);
      map.removeLayer(nationalLayerGroup);map.removeLayer(calloutGroups.complex);map.addLayer(calloutGroups.region);
      map.removeLayer(calloutGroups.complex);map.addLayer(calloutGroups.region);
      Object.entries(polyLayers).forEach(([key,poly])=>{
        poly.setStyle({color:'#fff',weight:key===selectedDistrictKey?3:1.5,fillOpacity:.62,opacity:1});
        if(!poly.getTooltip()) poly.bindTooltip(poly._regionTooltip,{sticky:true});
      });
      viewTitle.textContent='바그다드 지역별 비교';viewSub.textContent='BAGHDAD DISTRICTS';
      viewNote.textContent='Ibaity 승인 아파트 매물 단가 · 단지별 중앙값의 중앙값 · 표본 5건 미만 참고 · 회색은 미확인';
      listPanelTitle.textContent='지역별 아파트 매물 시세';listPanelCount.textContent=`${orderedRegionKeys.filter(k=>hasPrice(districts[k])).length} / ${orderedRegionKeys.length} 확인`;mapPanelCount.textContent='실제 경계 기반';

      map.fitBounds(fullBounds,{padding:[24,24]});
    }else{
      setGreenZoneVisibility(true);
      map.removeLayer(nationalLayerGroup);
      map.removeLayer(calloutGroups.region);map.addLayer(calloutGroups.complex);
      Object.values(polyLayers).forEach(poly=>{poly.closeTooltip();poly.unbindTooltip();poly.setStyle({color:'#9A9CA2',weight:1,fillOpacity:.07,opacity:.45});});
      viewTitle.textContent='바그다드 아파트 단지별 시세';viewSub.textContent='RESIDENTIAL COMPLEXES';
      viewNote.textContent='리스트 또는 지도 클릭 시 해당 단지로 이동하고 매물 정보가 열립니다 · 팝업에서 각 매물 원문을 바로 열 수 있습니다';
      listPanelTitle.textContent='아파트·컴파운드';listPanelCount.textContent=`${orderedComplexKeys.length} PROJECTS`;mapPanelCount.textContent='사용자 확정 위치';

      map.fitBounds(complexBounds,{padding:[24,24]});
    }
    refresh();setEducationLayerVisibility();updateLegend();
    scheduleFacilitySearch();
    setTimeout(scheduleCalloutLayout,80);
  }

  document.getElementById('btn-region-view').addEventListener('click',()=>switchMode('region'));
  document.getElementById('btn-complex-view').addEventListener('click',()=>switchMode('complex'));
  document.getElementById('btn-national-view').addEventListener('click',()=>switchMode('national'));

  document.getElementById('btn-adjust-callouts').addEventListener('click',()=>calloutEditMode?stopCalloutEditing():openAdminEditDialog());
  document.getElementById('btn-export-callout-offsets').addEventListener('click',downloadAllCalloutOffsets);
  document.getElementById('admin-edit-close').addEventListener('click',closeAdminEditDialog);
  document.getElementById('admin-edit-cancel').addEventListener('click',closeAdminEditDialog);
  document.getElementById('admin-edit-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const password=document.getElementById('admin-edit-password').value;
    const confirm=document.getElementById('admin-edit-password-confirm').value;
    const help=document.getElementById('admin-edit-help');
    if(password.length<6){help.textContent='비밀번호는 6자 이상 입력해 주세요.';return;}
    const existing=getAdminPasswordHash();
    if(!existing){
      if(password!==confirm){help.textContent='비밀번호가 일치하지 않습니다.';return;}
      try{localStorage.setItem(ADMIN_PASSWORD_KEY,await adminPasswordHash(password));}catch(error){help.textContent='브라우저 저장소를 사용할 수 없어 설정하지 못했습니다.';return;}
      startCalloutEditing();
      return;
    }
    if(await adminPasswordHash(password)!==existing){help.textContent='비밀번호가 올바르지 않습니다.';return;}
    startCalloutEditing();
  });

Object.values(polyLayers).forEach(poly=>{poly.unbindTooltip();poly.setStyle({fillOpacity:.05,opacity:.4})});
updateLegend();
return {sync(){
  map.closePopup();
  if(activeMode==='complex'&&!visibleKeys.includes(selectedComplexKey))selectedComplexKey=null;
  if(activeMode==='region'&&!visibleKeys.includes(selectedDistrictKey))selectedDistrictKey=null;
  if(activeMode!=='national')styleSelection(activeMode,activeMode==='complex'?selectedComplexKey:selectedDistrictKey);
  updateCalloutTexts();updateNationalMarkerTexts();scheduleCalloutLayout();
},select(k){({complex:selectComplex,region:selectDistrict,national:selectGovernorate})[activeMode](k)}};
}
