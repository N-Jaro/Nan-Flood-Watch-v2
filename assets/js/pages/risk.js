import { initLayout } from '../core/layout.js';
import { getLang } from '../core/i18n.js';
import { N1_THRESHOLDS } from '../core/gauge.js';
import { NAN_CENTER, getDepthClassInfo, createBaseLayers } from '../core/map-core.js';

initLayout('risk');

// Exact geographic extent of v1 flood model rasters
const HAZARD_BOUNDS = [
  [18.74969577, 100.7501915],
  [18.816439, 100.8059337],
];

// Swap to Cloudflare R2 base URL if hosting full 49-file duration matrix externally
const HAZARD_BASE_URL = 'assets/images/hazard';

const SCENARIO_STEPS = [
  { code: '010', overbankM: 0.1 },
  { code: '025', overbankM: 0.25 },
  { code: '050', overbankM: 0.5 },
  { code: '075', overbankM: 0.75 },
  { code: '100', overbankM: 1.0 },
  { code: '125', overbankM: 1.25 },
  { code: '150', overbankM: 1.5 },
];

let currentMode = 'scenario'; // 'scenario' | 'rp' | 'prob'
let scenarioIdx = 2; // +0.50m default
let selectedRp = '010';
let selectedProb = '030';
let overlayOpacity = 0.7;

let map = null;
let rasterOverlay = null;
let legendEl = null;
let pinMarker = null;
let lastCheckedCoords = null;

let floodMarks = [];
let floodPoles = [];

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getCurrentN1SimLevel() {
  return N1_THRESHOLDS.critical_m + SCENARIO_STEPS[scenarioIdx].overbankM;
}

function getOverlayFilename() {
  if (currentMode === 'scenario') {
    return `N1_H${SCENARIO_STEPS[scenarioIdx].code}_T20.png`;
  }
  if (currentMode === 'rp') {
    return `TR_${selectedRp}y.png`;
  }
  return `Prob_${selectedProb}m.png`;
}

function renderLegend() {
  if (!legendEl) return;
  const isEn = getLang() === 'en';
  let title = '';
  let stops = [];

  if (currentMode === 'scenario') {
    title = isEn ? 'Scenario Depth (m)' : 'ความลึกจำลอง (ม.)';
    stops = [
      { c: '#040ed8', l: '0.0–0.5' },
      { c: '#4196ff', l: '1.0–1.5' },
      { c: '#86d9ff', l: '2.0–3.0' },
      { c: '#fffe47', l: '5.0–5.5' },
      { c: '#ff9000', l: '6.5–7.5' },
      { c: '#d50000', l: '8.5–10+' },
    ];
  } else if (currentMode === 'rp') {
    title = isEn ? 'Return Period Depth (m)' : 'ความลึกตามคาบปี (ม.)';
    stops = [
      { c: '#30123b', l: '1 m' },
      { c: '#4586f9', l: '5 m' },
      { c: '#33f297', l: '10 m' },
      { c: '#d9e336', l: '15 m' },
      { c: '#f15f14', l: '20 m' },
      { c: '#7a0403', l: '25 m' },
    ];
  } else {
    title = isEn ? 'Flood Probability Zone' : 'ระดับโอกาสน้ำท่วม (1–10)';
    stops = [
      { c: '#040ed8', l: isEn ? '1–2 (Low)' : '1–2 (ต่ำ)' },
      { c: '#6dc1ff', l: isEn ? '3–4 (Moderate)' : '3–4 (ปานกลาง)' },
      { c: '#fffe47', l: isEn ? '5–6 (Elevated)' : '5–6 (ค่อนข้างสูง)' },
      { c: '#ff4800', l: isEn ? '7–8 (High)' : '7–8 (สูง)' },
      { c: '#9e0000', l: isEn ? '9–10 (Very High)' : '9–10 (สูงมาก)' },
    ];
  }

  legendEl.innerHTML =
    `<h4>${title}</h4>` +
    stops
      .map(
        (s) =>
          `<div class="legend-row"><span class="depth-dot" style="background:${s.c}"></span><span>${s.l}</span></div>`
      )
      .join('');
}

function updateOverlay() {
  const file = getOverlayFilename();
  const url = `${HAZARD_BASE_URL}/${file}`;

  if (rasterOverlay) map.removeLayer(rasterOverlay);
  rasterOverlay = L.imageOverlay(url, HAZARD_BOUNDS, { opacity: overlayOpacity }).addTo(map);

  const badge = document.getElementById('risk-layer-badge');
  if (badge) badge.textContent = file;

  const step = SCENARIO_STEPS[scenarioIdx];
  const isEn = getLang() === 'en';
  document.getElementById('risk-scenario-pill').textContent = `+${step.overbankM.toFixed(2)} ${isEn ? 'm' : 'ม.'}`;
  document.getElementById('risk-n1-total').textContent = getCurrentN1SimLevel().toFixed(2);

  renderLegend();

  if (lastCheckedCoords) {
    renderLocationResult(lastCheckedCoords.lat, lastCheckedCoords.lng);
  }
}

function renderLocationResult(lat, lng) {
  lastCheckedCoords = { lat, lng };
  const box = document.getElementById('location-result');
  if (!box) return;
  const isEn = getLang() === 'en';

  // Nearest 3 flood marks
  const nearestMarks = floodMarks
    .map((f) => {
      const [mlng, mlat] = f.geometry.coordinates;
      return { f, dist: haversineM(lat, lng, mlat, mlng) };
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3);

  // Nearest flood pole
  const nearestPole = floodPoles
    .map((f) => {
      const [plng, plat] = f.geometry.coordinates;
      return { f, dist: haversineM(lat, lng, plat, plng) };
    })
    .sort((a, b) => a.dist - b.dist)[0];

  const avgNearCm = nearestMarks.length
    ? Math.round(nearestMarks.reduce((s, x) => s + x.f.properties.depth_cm, 0) / nearestMarks.length)
    : 0;
  const riskBadgeColor =
    avgNearCm > 150 ? '#dc2626' : avgNearCm > 100 ? '#f97316' : avgNearCm > 50 ? '#eab308' : '#16a34a';

  const marksHtml = nearestMarks
    .map(({ f, dist }) => {
      const p = f.properties;
      const cls = getDepthClassInfo(p.depth_class);
      return `
        <a class="loc-item" href="marks.html?code=${encodeURIComponent(p.code)}">
          <div>
            <strong>${p.code}</strong> · ${p.community}
            <div style="font-size:0.74rem;color:var(--text-muted);">${Math.round(dist)} ${isEn ? 'm away' : 'ม.'}</div>
          </div>
          <span class="depth-pill" style="background:${cls.color}">${p.depth_cm} cm</span>
        </a>
      `;
    })
    .join('');

  let poleHtml = '';
  if (nearestPole) {
    const pp = nearestPole.f.properties;
    const simN1 = getCurrentN1SimLevel();
    const expM = Math.max(0, simN1 - Number(pp.n1_threshold_m || 7.0));
    const poleName = isEn && pp.pole_name_en ? pp.pole_name_en : pp.pole_name;
    poleHtml = `
      <div style="margin-top:0.65rem;font-size:0.78rem;font-weight:600;color:var(--text-muted);">
        ${isEn ? `Nearest Flood Pole (at N.1 = ${simN1.toFixed(2)} m)` : `หลักระดับน้ำใกล้สุด (จำลอง N.1 = ${simN1.toFixed(2)} ม.)`}
      </div>
      <a class="loc-item" href="poles.html?pole=${encodeURIComponent(pp.pole_id)}">
        <div>
          <strong>${pp.pole_id}</strong> · ${poleName}
          <div style="font-size:0.74rem;color:var(--text-muted);">${Math.round(nearestPole.dist)} ${isEn ? 'm away' : 'ม.'}</div>
        </div>
        <span class="depth-pill" style="background:${expM > 0 ? '#ea580c' : '#64748b'}">
          ${expM > 0 ? `${expM.toFixed(2)} ${isEn ? 'm' : 'ม.'}` : isEn ? 'Dry' : 'ไม่ท่วม'}
        </span>
      </a>
    `;
  }

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.5rem;">
      <div>
        <strong style="font-size:0.9rem;">${isEn ? 'Checked Location' : 'ผลตรวจสอบพิกัด'}</strong>
        <div style="font-size:0.74rem;color:var(--text-muted);">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
      </div>
      <span class="depth-pill" style="background:${riskBadgeColor}">
        ${isEn ? `2024 avg ~${avgNearCm} cm` : `ปี 67 เฉลี่ย ~${avgNearCm} ซม.`}
      </span>
    </div>
    <div style="font-size:0.78rem;font-weight:600;color:var(--text-muted);margin-bottom:0.3rem;">
      ${isEn ? '3 Nearest 2024 Flood Marks' : 'เครื่องหมายระดับน้ำปี 2567 ใกล้สุด 3 จุด'}
    </div>
    <div class="loc-list">${marksHtml}</div>
    ${poleHtml}
  `;
}

function dropPin(lat, lng, pan = false) {
  if (pinMarker) map.removeLayer(pinMarker);
  pinMarker = L.marker([lat, lng]).addTo(map);
  if (pan) map.setView([lat, lng], 15);
  renderLocationResult(lat, lng);
}

function initMap() {
  const baseLayers = createBaseLayers();
  const defaultLayer = Object.values(baseLayers)[0];

  map = L.map('risk-map', {
    center: NAN_CENTER,
    zoom: 13,
    layers: [defaultLayer],
  });

  L.control.layers(baseLayers, {}, { collapsed: true }).addTo(map);

  const legend = L.control({ position: 'bottomright' });
  legend.onAdd = () => {
    legendEl = L.DomUtil.create('div', 'map-legend');
    renderLegend();
    return legendEl;
  };
  legend.addTo(map);

  map.on('click', (e) => {
    dropPin(e.latlng.lat, e.latlng.lng, false);
  });

  updateOverlay();
}

function wireEvents() {
  document.querySelectorAll('.risk-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      currentMode = tab.dataset.mode;
      document.querySelectorAll('.risk-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.risk-panel').forEach((p) => {
        p.classList.toggle('active', p.id === `panel-${currentMode}`);
      });
      updateOverlay();
    });
  });

  document.getElementById('scenario-slider').addEventListener('input', (e) => {
    scenarioIdx = Number(e.target.value);
    updateOverlay();
  });

  document.querySelectorAll('#rp-chips [data-rp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRp = btn.dataset.rp;
      document.querySelectorAll('#rp-chips [data-rp]').forEach((b) => b.classList.toggle('active', b === btn));
      updateOverlay();
    });
  });

  document.querySelectorAll('#prob-chips [data-prob]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedProb = btn.dataset.prob;
      document.querySelectorAll('#prob-chips [data-prob]').forEach((b) => b.classList.toggle('active', b === btn));
      updateOverlay();
    });
  });

  document.getElementById('overlay-opacity').addEventListener('input', (e) => {
    overlayOpacity = Number(e.target.value);
    document.getElementById('opacity-val').textContent = `${Math.round(overlayOpacity * 100)}%`;
    if (rasterOverlay) rasterOverlay.setOpacity(overlayOpacity);
  });

  document.getElementById('btn-use-gps').addEventListener('click', () => {
    const isEn = getLang() === 'en';
    if (!navigator.geolocation) {
      alert(isEn ? 'Geolocation is not supported by your browser.' : 'เบราว์เซอร์ไม่รองรับ GPS');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => dropPin(pos.coords.latitude, pos.coords.longitude, true),
      () => {
        // Fallback to central Mueang Nan if permission denied
        dropPin(NAN_CENTER[0], NAN_CENTER[1], true);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  });

  window.addEventListener('langchange', () => {
    updateOverlay();
  });
}

async function boot() {
  initMap();
  wireEvents();

  const [marksRes, polesRes] = await Promise.all([
    fetch('assets/data/flood_marks_2024.geojson'),
    fetch('assets/data/flood_poles.geojson'),
  ]);
  const marksGeo = await marksRes.json();
  const polesGeo = await polesRes.json();
  floodMarks = marksGeo.features || [];
  floodPoles = polesGeo.features || [];
}

boot();
