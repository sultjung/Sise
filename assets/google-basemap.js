/* Google Maps supplies the basemap; Leaflet renders the existing Sise data
 * overlays, synchronized in Web Mercator. No Google tile URLs are used. */
async function attachGoogleBasemap(map, osmLayer) {
  const frame = document.getElementById('map-frame');
  const base = document.getElementById('google-basemap');
  const controls = document.getElementById('map-provider');
  if (!frame || !base || !controls) return;
  let googleMap, raf = 0, failed = false, active = false, timer;
  let selected = 'roadmap';
  const status = document.getElementById('map-provider-status');
  const buttons = [...controls.querySelectorAll('[data-map-type]')];
  function setButtons(type) {
    buttons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mapType === type));
      button.disabled = failed && button.dataset.mapType !== 'osm';
    });
  }
  function syncCamera() {
    if (!googleMap || !active) return;
    const center = map.getCenter();
    googleMap.moveCamera({center:{lat:center.lat,lng:center.lng},zoom:Math.round(map.getZoom())});
  }
  function scheduleCamera() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(syncCamera);
  }
  function showOSM(message) {
    const wasActive = active;
    active = false;
    cancelAnimationFrame(raf);
    frame.classList.remove('google-active');
    base.style.visibility = 'hidden';
    if (!map.hasLayer(osmLayer)) osmLayer.addTo(map);
    setButtons('osm');
    status.textContent = message || 'OpenStreetMap';
    if(wasActive) map.fire('basemapchange');
  }
  function showGoogle(type) {
    if (failed || !googleMap) return;
    const wasActive = active;
    selected = type;
    active = true;
    base.style.visibility = 'visible';
    googleMap.setMapTypeId(type);
    syncCamera();
    frame.classList.add('google-active');
    if (map.hasLayer(osmLayer)) map.removeLayer(osmLayer);
    setButtons(type);
    status.textContent = 'Google Maps';
    if(!wasActive) map.fire('basemapchange');
    map.fire('moveend');
  }
  function fail(message) {
    if (failed) return;
    failed = true;
    clearTimeout(timer);
    showOSM(message || 'Google Maps 연결 불가 · 기존 지도');
    map.off('move zoom resize moveend zoomend', scheduleCamera);
  }
  try {
    const response = await fetch('./assets/maps-config.json', {cache:'no-store'});
    if (!response.ok) return;
    const {key} = await response.json();
    if (typeof key !== 'string' || !key.trim()) return;
    controls.hidden = false;
    map.invalidateSize({pan:false});
    status.textContent = 'Google Maps 연결 중…';
    window.gm_authFailure = () => fail('Google Maps 인증·사용량 확인 필요 · 기존 지도');
    buttons.forEach(button => button.addEventListener('click', () => {
      const type = button.dataset.mapType;
      if (type === 'osm') showOSM();
      else showGoogle(type);
    }));
    setButtons('osm');
    buttons.filter(b => b.dataset.mapType !== 'osm').forEach(b => b.disabled = true);
    timer = setTimeout(() => fail(), 18000);
    window.siseGoogleMapsReady = () => {
      if (failed) return;
      try {
        const center = map.getCenter();
        googleMap = new google.maps.Map(base, {
          center:{lat:center.lat,lng:center.lng}, zoom:Math.round(map.getZoom()),
          mapTypeId:'roadmap', renderingType:'RASTER', tilt:0,
          disableDefaultUI:true, gestureHandling:'none', keyboardShortcuts:false,
          clickableIcons:false, isFractionalZoomEnabled:false, minZoom:2, maxZoom:19,
          styles:[
            {featureType:'poi.business',elementType:'labels',stylers:[{visibility:'off'}]},
            {featureType:'poi.school',elementType:'labels',stylers:[{visibility:'on'}]},
            {featureType:'poi.medical',elementType:'labels',stylers:[{visibility:'on'}]}
          ]
        });
        // Keep the OSM layer until Google has actually rendered.
        google.maps.event.addListenerOnce(googleMap, 'tilesloaded', () => {
          if (failed) return;
          clearTimeout(timer);
          showGoogle(selected);
        });
        map.on('move zoom resize moveend zoomend', scheduleCamera);
      } catch (error) { console.warn('Google Maps 초기화 실패', error); fail(); }
    };
    const script = document.createElement('script');
    const params = new URLSearchParams({key,callback:'siseGoogleMapsReady',loading:'async',v:'weekly',language:'en',region:'IQ'});
    script.src = 'https://maps.googleapis.com/maps/api/js?' + params;
    script.async = true;
    script.onerror = () => fail();
    document.head.appendChild(script);
  } catch (error) { console.warn('지도 설정 불러오기 실패', error); fail(); }
}
