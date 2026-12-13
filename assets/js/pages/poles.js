import { initLayout } from '../core/layout.js';
import { getLang, t } from '../core/i18n.js';
import { fetchN1Status, classifyN1Level } from '../core/gauge.js';
import { NAN_CENTER, DEPTH_CLASSES, createBaseLayers } from '../core/map-core.js';

initLayout('poles');

let allPoles = [];
let datasetMeta = {};
let liveN1Level = 3.42;
let simN1Level = 7.5;
let activeBank = 'all';
let sortField = 'expected_depth';
let sortDir = 'desc';
let map = null;
let poleLayer = null;
let legendEl = null;
let openPopupEntry = null;
let activeModalPoleId = null;
const markerById = new Map();

function calcExpectedDepthM(pole, n1Level) {
  const diff = n1Level - Number(pole.n1_threshold_m || 7.0);
  return diff > 0 ? Number(diff.toFixed(2)) : 0;
}

function getDepthColor(depthM) {
  if (depthM <= 0) return '#64748b';
  const cm = depthM * 100;
  const cls = DEPTH_CLASSES.find((c) => cm <= c.max) || DEPTH_CLASSES[DEPTH_CLASSES.length - 1];
  return cls.color;
}

function bankLabel(bank) {
  const isEn = getLang() === 'en';
  if (bank === 'east') return isEn ? 'East Bank' : 'ฝั่งตะวันออก';
  return isEn ? 'West Bank' : 'ฝั่งตะวันตก';
}

function renderSampleNotice() {
  const mount = document.getElementById('sample-pole-notice');
  if (!mount) return;
  if (!datasetMeta?.sample) {
    mount.innerHTML = '';
    return;
  }
  const isEn = getLang() === 'en';
  mount.innerHTML = `
    <div class="notice-banner warn" role="status">
      <span style="font-size:1.1rem;">🚩</span>
      <div>
        <strong>${isEn ? 'Sample Pole Coordinates Active' : 'กำลังแสดงชุดข้อมูลหลักระดับน้ำตัวอย่าง'}</strong>
        <span>${isEn ? datasetMeta.note_en : datasetMeta.note_th}</span>
      </div>
    </div>
  `;
}

function renderLegendContent() {
  if (!legendEl) return;
  const isEn = getLang() === 'en';
  legendEl.innerHTML =
    `<h4>${isEn ? 'Expected Depth' : 'ความลึกคาดการณ์'}</h4>` +
    `<div class="legend-row"><span class="depth-dot" style="background:#64748b"></span><span>${isEn ? 'Dry (0 m)' : 'ยังไม่ท่วม (0 ม.)'}</span></div>` +
    DEPTH_CLASSES.map(
      (c) =>
        `<div class="legend-row"><span class="depth-dot" style="background:${c.color}"></span><span>${
          isEn ? c.label_en : c.label_th
        }</span></div>`
    ).join('');
}

function initMap() {
  const baseLayers = createBaseLayers();
  const defaultLayer = Object.values(baseLayers)[0];

  map = L.map('poles-map', {
    center: NAN_CENTER,
    zoom: 14,
    layers: [defaultLayer],
  });

  L.control.layers(baseLayers, {}, { collapsed: true }).addTo(map);
  poleLayer = L.layerGroup().addTo(map);

  const legend = L.control({ position: 'bottomright' });
  legend.onAdd = () => {
    legendEl = L.DomUtil.create('div', 'map-legend');
    renderLegendContent();
    return legendEl;
  };
  legend.addTo(map);

  map.on('popupclose', () => {
    openPopupEntry = null;
  });
}

function makePoleIcon(poleId, color) {
  return L.divIcon({
    className: 'pole-marker-wrap',
    html: `<span class="pole-pin" style="background:${color}">${poleId}</span>`,
    iconSize: [38, 26],
    iconAnchor: [19, 13],
  });
}

function buildPopupHtml(f) {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const isEn = getLang() === 'en';
  const depthM = calcExpectedDepthM(p, simN1Level);
  const color = getDepthColor(depthM);
  const name = isEn && p.pole_name_en ? p.pole_name_en : p.pole_name;
  const depthText =
    depthM > 0
      ? `${depthM.toFixed(2)} ${isEn ? 'm' : 'ม.'}`
      : isEn
        ? 'Dry (0 m)'
        : 'ยังไม่ท่วม';
  const gmaps = `https://maps.google.com/?q=${lat},${lng}`;

  return `
    <div class="mark-popup">
      <h4>${p.pole_id} <span class="depth-pill" style="background:${color}">${depthText}</span></h4>
      <div class="meta">${name}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px;">
        <div><strong>${isEn ? 'Bank' : 'ฝั่งแม่น้ำ'}:</strong> ${bankLabel(p.bank)} · ${p.community}</div>
        <div><strong>${isEn ? 'Floods at N.1 ≥' : 'เริ่มท่วมเมื่อ N.1 ≥'}</strong> ${Number(p.n1_threshold_m).toFixed(2)} ${isEn ? 'm' : 'ม.'}</div>
        <div><strong>${isEn ? 'Simulated N.1' : 'ระดับ N.1 จำลอง'}:</strong> ${simN1Level.toFixed(2)} ${isEn ? 'm' : 'ม.'}</div>
      </div>
      <div class="popup-actions">
        <button type="button" class="btn btn-primary btn-sm" data-open-pole="${p.pole_id}">${isEn ? 'Pole Details' : 'ดูรายละเอียดหลัก'}</button>
        <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">${t('btnDirections')}</a>
        <button type="button" class="btn btn-outline btn-sm" data-copy-pole="${p.pole_id}">${t('btnShare')}</button>
      </div>
    </div>
  `;
}

function getFilteredPoles() {
  const q = (document.getElementById('pole-search')?.value || '').trim().toLowerCase();
  return allPoles.filter((f) => {
    const p = f.properties;
    if (activeBank !== 'all' && p.bank !== activeBank) return false;
    if (q) {
      const hay = `${p.pole_id} ${p.pole_name} ${p.pole_name_en || ''} ${p.community} ${p.tambon}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function updateSliderUI() {
  const slider = document.getElementById('n1-slider');
  const valEl = document.getElementById('sim-n1-val');
  const pill = document.getElementById('sim-status-pill');
  const status = classifyN1Level(simN1Level);
  const statusKey = {
    normal: 'statusNormal',
    watch: 'statusWatch',
    warning: 'statusWarning',
    critical: 'statusCritical',
  }[status];

  if (slider) slider.value = simN1Level.toFixed(2);
  if (valEl) valEl.textContent = simN1Level.toFixed(2);
  if (pill) {
    pill.className = `status-pill ${status}`;
    pill.textContent = t(statusKey);
  }
}

function renderAll() {
  const list = getFilteredPoles();
  const isEn = getLang() === 'en';
  updateSliderUI();

  // KPIs
  let flooded = 0;
  let maxDepth = 0;
  for (const f of list) {
    const d = calcExpectedDepthM(f.properties, simN1Level);
    if (d > 0) flooded++;
    if (d > maxDepth) maxDepth = d;
  }
  document.getElementById('pole-kpi-total').textContent = list.length;
  document.getElementById('pole-kpi-flooded').textContent = `${flooded} / ${list.length}`;
  document.getElementById('pole-kpi-max').textContent = `${maxDepth.toFixed(2)} ${isEn ? 'm' : 'ม.'}`;
  document.getElementById('pole-kpi-n1').textContent = `${simN1Level.toFixed(2)} ${isEn ? 'm' : 'ม.'}`;

  // Map markers
  const openCode = openPopupEntry?.feature?.properties?.pole_id || null;
  poleLayer.clearLayers();
  markerById.clear();

  const isNarrow = window.innerWidth < 480;
  const popupOpts = {
    maxWidth: isNarrow ? 235 : 280,
    autoPanPaddingTopLeft: L.point(isNarrow ? 48 : 20, isNarrow ? 56 : 20),
    autoPanPaddingBottomRight: L.point(isNarrow ? 16 : 20, isNarrow ? 30 : 20),
  };

  list.forEach((f) => {
    const p = f.properties;
    const [lng, lat] = f.geometry.coordinates;
    const depthM = calcExpectedDepthM(p, simN1Level);
    const color = getDepthColor(depthM);
    const m = L.marker([lat, lng], { icon: makePoleIcon(p.pole_id, color) });
    m.bindPopup(() => buildPopupHtml(f), popupOpts);
    m.on('popupopen', () => {
      openPopupEntry = { marker: m, feature: f };
    });
    m.addTo(poleLayer);
    markerById.set(p.pole_id, { marker: m, feature: f });
  });

  if (openCode && markerById.has(openCode)) {
    markerById.get(openCode).marker.openPopup();
  }

  // Table
  const sorted = [...list].sort((a, b) => {
    let av;
    let bv;
    if (sortField === 'expected_depth') {
      av = calcExpectedDepthM(a.properties, simN1Level);
      bv = calcExpectedDepthM(b.properties, simN1Level);
    } else {
      av = a.properties[sortField];
      bv = b.properties[sortField];
    }
    const cmp =
      typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), 'th');
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const tbody = document.getElementById('poles-tbody');
  tbody.innerHTML = sorted
    .map((f) => {
      const p = f.properties;
      const [lng, lat] = f.geometry.coordinates;
      const depthM = calcExpectedDepthM(p, simN1Level);
      const color = getDepthColor(depthM);
      const name = isEn && p.pole_name_en ? p.pole_name_en : p.pole_name;
      const depthLabel =
        depthM > 0
          ? `${depthM.toFixed(2)} ${isEn ? 'm' : 'ม.'}`
          : isEn
            ? 'Dry'
            : 'ไม่ท่วม';
      const gmaps = `https://maps.google.com/?q=${lat},${lng}`;
      return `
        <tr>
          <td><a href="?pole=${p.pole_id}" data-locate-pole="${p.pole_id}"><strong>${p.pole_id}</strong></a></td>
          <td>${name}</td>
          <td><span class="tag">${bankLabel(p.bank)}</span></td>
          <td>${Number(p.n1_threshold_m).toFixed(2)} ${isEn ? 'm' : 'ม.'}</td>
          <td><span class="depth-pill" style="background:${color}">${depthLabel}</span></td>
          <td style="font-size:0.8rem;color:var(--text-muted);">${Number(p.base_level_msl).toFixed(2)} / ${Number(p.max_flood_level_msl).toFixed(2)}</td>
          <td>
            <button type="button" class="btn btn-outline btn-sm" data-open-pole="${p.pole_id}">🚩</button>
            <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🧭</a>
          </td>
        </tr>
      `;
    })
    .join('');

  if (activeModalPoleId && document.getElementById('pole-modal')?.classList.contains('open')) {
    openPoleModal(activeModalPoleId);
  }
}

function focusPoleById(poleId) {
  const entry = markerById.get(poleId);
  if (!entry) return;
  const [lng, lat] = entry.feature.geometry.coordinates;
  map.setView([lat, lng], 16, { animate: false });
  entry.marker.openPopup();
  document.getElementById('poles-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function buildPoleGaugeSvg(depthM) {
  const maxScale = 2.5;
  const fillRatio = Math.min(1, Math.max(0, depthM / maxScale));
  const waterH = Math.round(fillRatio * 140);
  const waterY = 155 - waterH;
  const color = getDepthColor(depthM);

  return `
    <svg viewBox="0 0 180 180" style="width:100%;max-width:190px;margin:0 auto;display:block;" aria-label="Simulated pole water depth">
      <rect x="0" y="0" width="180" height="180" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
      ${waterH > 0 ? `<rect x="8" y="${waterY}" width="164" height="${waterH}" fill="${color}" fill-opacity="0.22" />` : ''}
      ${waterH > 0 ? `<line x1="8" y1="${waterY}" x2="172" y2="${waterY}" stroke="${color}" stroke-width="2.5" stroke-dasharray="5 3" />` : ''}
      <rect x="74" y="15" width="32" height="140" rx="4" fill="#ffffff" stroke="#334155" stroke-width="2" />
      <rect x="75" y="16" width="30" height="28" fill="#9333ea" />
      <rect x="75" y="44" width="30" height="28" fill="#dc2626" />
      <rect x="75" y="72" width="30" height="28" fill="#f97316" />
      <rect x="75" y="100" width="30" height="28" fill="#eab308" />
      <rect x="75" y="128" width="30" height="26" fill="#16a34a" />
      <line x1="20" y1="155" x2="160" y2="155" stroke="#475569" stroke-width="3" />
      <text x="90" y="172" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">
        ${depthM > 0 ? `Water: ${depthM.toFixed(2)} m` : 'Dry (0.00 m)'}
      </text>
    </svg>
  `;
}

function openPoleModal(poleId) {
  const f = allPoles.find((x) => x.properties.pole_id === poleId);
  if (!f) return;
  activeModalPoleId = poleId;
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const isEn = getLang() === 'en';
  const depthM = calcExpectedDepthM(p, simN1Level);
  const color = getDepthColor(depthM);
  const name = isEn && p.pole_name_en ? p.pole_name_en : p.pole_name;

  document.getElementById('pole-modal-title').textContent = `${p.pole_id} · ${name}`;
  document.getElementById('pole-modal-gmaps').href = `https://maps.google.com/?q=${lat},${lng}`;

  const visual = p.photos?.[0]
    ? `<img src="${p.photos[0]}" alt="${p.pole_id}" class="cert-photo" />`
    : buildPoleGaugeSvg(depthM);

  document.getElementById('pole-modal-body').innerHTML = `
    <div class="cert-body">
      <div>${visual}</div>
      <div>
        <div class="cert-depth-box" style="border-color:${color};">
          <div style="font-size:0.78rem;color:var(--text-muted);">
            ${isEn ? `Expected Depth at N.1 = ${simN1Level.toFixed(2)} m` : `ความลึกคาดการณ์ที่ N.1 = ${simN1Level.toFixed(2)} ม.`}
          </div>
          <div class="cert-depth-num" style="color:${color};">
            ${depthM > 0 ? `${depthM.toFixed(2)} ${isEn ? 'm' : 'ม.'}` : isEn ? 'Dry' : 'ไม่ท่วม'}
          </div>
        </div>
        <div class="cert-info">
          <div><strong>${isEn ? 'Pole ID' : 'รหัสหลัก'}:</strong> ${p.pole_id} (${bankLabel(p.bank)})</div>
          <div><strong>${isEn ? 'Community' : 'ชุมชน'}:</strong> ${p.community} · ${p.tambon}</div>
          <div><strong>${isEn ? 'Floods at N.1 ≥' : 'เริ่มท่วมเมื่อ N.1 ≥'}</strong> ${Number(p.n1_threshold_m).toFixed(2)} ${isEn ? 'm' : 'ม.'}</div>
          <div><strong>${isEn ? 'Base Elevation' : 'ระดับฐานหลัก'}:</strong> ${Number(p.base_level_msl).toFixed(2)} m MSL</div>
          <div><strong>${isEn ? '2024 Peak Level' : 'ระดับน้ำท่วมสูงสุดปี 67'}:</strong> ${Number(p.max_flood_level_msl).toFixed(2)} m MSL</div>
          <div><strong>${isEn ? 'Coordinates' : 'พิกัด'}:</strong> ${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('pole-modal').classList.add('open');
}

function wireEvents() {
  document.getElementById('n1-slider').addEventListener('input', (e) => {
    simN1Level = Number(e.target.value);
    renderAll();
  });

  document.getElementById('btn-preset-live').addEventListener('click', () => {
    simN1Level = liveN1Level;
    renderAll();
  });
  document.getElementById('btn-preset-bankfull').addEventListener('click', () => {
    simN1Level = 7.0;
    renderAll();
  });
  document.getElementById('btn-preset-2024').addEventListener('click', () => {
    simN1Level = 8.85;
    renderAll();
  });

  document.querySelectorAll('#bank-filters [data-bank]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeBank = btn.dataset.bank;
      document.querySelectorAll('#bank-filters [data-bank]').forEach((b) => {
        b.classList.toggle('active', b.dataset.bank === activeBank);
      });
      renderAll();
    });
  });

  document.getElementById('pole-search').addEventListener('input', renderAll);

  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const f = th.dataset.sort;
      if (sortField === f) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      else {
        sortField = f;
        sortDir = f === 'expected_depth' ? 'desc' : 'asc';
      }
      renderAll();
    });
  });

  const closeModal = () => {
    document.getElementById('pole-modal')?.classList.remove('open');
    activeModalPoleId = null;
  };
  document.getElementById('btn-close-pole-modal').addEventListener('click', closeModal);
  document.getElementById('pole-modal').addEventListener('click', (e) => {
    if (e.target.id === 'pole-modal') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-open-pole]');
    if (openBtn) {
      openPoleModal(openBtn.dataset.openPole);
      return;
    }
    const locBtn = e.target.closest('[data-locate-pole]');
    if (locBtn) {
      e.preventDefault();
      const id = locBtn.dataset.locatePole;
      history.replaceState(null, '', `?pole=${encodeURIComponent(id)}`);
      focusPoleById(id);
      return;
    }
    const copyBtn = e.target.closest('[data-copy-pole]');
    if (copyBtn) {
      const id = copyBtn.dataset.copyPole;
      const url = `${window.location.origin}${window.location.pathname}?pole=${encodeURIComponent(id)}`;
      navigator.clipboard?.writeText(url);
      copyBtn.textContent = t('copied');
      setTimeout(() => {
        copyBtn.textContent = t('btnShare');
      }, 1500);
    }
  });

  window.addEventListener('langchange', () => {
    const searchEl = document.getElementById('pole-search');
    if (searchEl) {
      searchEl.placeholder =
        getLang() === 'en'
          ? 'Search pole ID (E01, W02) or community...'
          : 'ค้นหารหัส (E01, W02) หรือชื่อชุมชน...';
    }
    renderSampleNotice();
    renderLegendContent();
    renderAll();
  });
}

async function boot() {
  initMap();
  wireEvents();

  const [polesRes, n1Data] = await Promise.all([
    fetch('assets/data/flood_poles.geojson'),
    fetchN1Status(),
  ]);

  const geo = await polesRes.json();
  allPoles = geo.features || [];
  datasetMeta = geo.metadata || {};
  liveN1Level = Number(n1Data.water_level_m || 3.42);
  // Start slider at 7.50m (or live level if higher) so residents immediately see useful depth differences
  simN1Level = Math.max(7.5, liveN1Level);

  renderSampleNotice();
  renderAll();

  const params = new URLSearchParams(window.location.search);
  const poleId = params.get('pole');
  if (poleId) {
    setTimeout(() => focusPoleById(poleId), 250);
  }
}

boot();
