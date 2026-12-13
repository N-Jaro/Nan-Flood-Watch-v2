import { initLayout } from '../core/layout.js';
import { getLang, t } from '../core/i18n.js';
import { NAN_CENTER, DEPTH_CLASSES, getDepthClassInfo, createBaseLayers } from '../core/map-core.js';

initLayout('marks');

// State
let allFeatures = [];
let filteredFeatures = [];
let activeClasses = new Set([1, 2, 3, 4, 5]);
let sortField = 'depth_cm';
let sortDir = 'desc';
let currentPage = 1;
let pageSize = 25;
let currentCertFeature = null;

// Map & marker index
let map = null;
let clusterGroup = null;
let legendEl = null;
let openPopupEntry = null;
const markerByCode = new Map();

function renderLegendContent() {
  if (!legendEl) return;
  const lang = getLang();
  legendEl.innerHTML =
    `<h4>${lang === 'en' ? 'Flood Depth' : 'ระดับความลึกน้ำ'}</h4>` +
    DEPTH_CLASSES.map(
      (c) =>
        `<div class="legend-row"><span class="depth-dot" style="background:${c.color}"></span><span>${
          lang === 'en' ? c.label_en : c.label_th
        }</span></div>`
    ).join('');
}

function initMap() {
  const baseLayers = createBaseLayers();
  const defaultLayer = Object.values(baseLayers)[0];

  map = L.map('marks-map', {
    center: NAN_CENTER,
    zoom: 13,
    layers: [defaultLayer],
  });

  L.control.layers(baseLayers, {}, { collapsed: true }).addTo(map);

  clusterGroup = L.markerClusterGroup({
    chunkedLoading: true,
    maxClusterRadius: 48,
    spiderfyOnMaxZoom: true,
  });
  map.addLayer(clusterGroup);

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

function makeCircleIcon(color) {
  return L.divIcon({
    className: 'custom-depth-dot',
    html: `<span style="display:block;width:14px;height:14px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.45);"></span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function buildPopupHtml(f) {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const cls = getDepthClassInfo(p.depth_class);
  const img = p.photos?.[0]
    ? `<img src="${p.photos[0]}" alt="${p.code}" loading="lazy" />`
    : '';
  const gmaps = `https://maps.google.com/?q=${lat},${lng}`;

  return `
    <div class="mark-popup">
      <h4>${p.code} <span class="depth-pill" style="background:${cls.color}">${p.depth_cm} cm</span></h4>
      <div class="meta">${p.community} · ${p.tambon}</div>
      ${img}
      <div class="popup-actions">
        <button type="button" class="btn btn-primary btn-sm" data-open-cert="${p.code}">${t('btnPhoto')}</button>
        <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">${t('btnDirections')}</a>
        <button type="button" class="btn btn-outline btn-sm" data-copy-link="${p.code}">${t('btnShare')}</button>
      </div>
    </div>
  `;
}

function renderDepthChips() {
  const container = document.getElementById('depth-chips');
  const lang = getLang();
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  allFeatures.forEach((f) => {
    counts[f.properties.depth_class] = (counts[f.properties.depth_class] || 0) + 1;
  });

  container.innerHTML = DEPTH_CLASSES.map((c) => {
    const isActive = activeClasses.has(c.id);
    const label = lang === 'en' ? c.label_en : c.label_th;
    return `
      <button type="button" class="depth-chip ${isActive ? 'active' : 'inactive'}" data-class="${c.id}">
        <span class="depth-dot" style="background:${c.color}"></span>
        <span>${label} (${counts[c.id]})</span>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.depth-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.class);
      if (activeClasses.has(id)) {
        if (activeClasses.size > 1) activeClasses.delete(id);
      } else {
        activeClasses.add(id);
      }
      renderDepthChips();
      applyFilters();
    });
  });
}

function populateAreaDropdown() {
  const areaSelect = document.getElementById('filter-area');
  const areas = [...new Set(allFeatures.map((f) => f.properties.tambon))].sort();
  areaSelect.innerHTML =
    `<option value="">${t('allAreas')}</option>` +
    areas.map((a) => `<option value="${a}">${a}</option>`).join('');
  populateCommunityDropdown('');
}

function populateCommunityDropdown(selectedArea) {
  const commSelect = document.getElementById('filter-community');
  const subset = selectedArea
    ? allFeatures.filter((f) => f.properties.tambon === selectedArea)
    : allFeatures;
  const comms = [...new Set(subset.map((f) => f.properties.community))].sort();
  commSelect.innerHTML =
    `<option value="">${t('allCommunities')}</option>` +
    comms.map((c) => `<option value="${c}">${c}</option>`).join('');
}

function applyFilters() {
  const area = document.getElementById('filter-area').value;
  const comm = document.getElementById('filter-community').value;
  const q = document.getElementById('filter-search').value.trim().toLowerCase();

  filteredFeatures = allFeatures.filter((f) => {
    const p = f.properties;
    if (!activeClasses.has(p.depth_class)) return false;
    if (area && p.tambon !== area) return false;
    if (comm && p.community !== comm) return false;
    if (q) {
      const hay = `${p.code} ${p.tambon} ${p.community} ${p.place_detail}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  currentPage = 1;
  updateKpis();
  renderMarkers();
  renderTable();
}

function updateKpis() {
  const n = filteredFeatures.length;
  document.getElementById('kpi-count').textContent = n.toLocaleString();
  if (!n) {
    document.getElementById('kpi-avg').textContent = '--';
    document.getElementById('kpi-max').textContent = '--';
    document.getElementById('kpi-deep').textContent = '0';
    return;
  }
  let sum = 0;
  let max = 0;
  let deep = 0;
  for (const f of filteredFeatures) {
    const d = f.properties.depth_cm;
    sum += d;
    if (d > max) max = d;
    if (d > 150) deep++;
  }
  document.getElementById('kpi-avg').textContent = `${Math.round(sum / n)} cm`;
  document.getElementById('kpi-max').textContent = `${max} cm`;
  document.getElementById('kpi-deep').textContent = `${deep.toLocaleString()} (${Math.round((deep / n) * 100)}%)`;
}

function renderMarkers() {
  clusterGroup.clearLayers();
  markerByCode.clear();
  openPopupEntry = null;

  const isNarrow = window.innerWidth < 480;
  const popupOpts = {
    maxWidth: isNarrow ? 235 : 280,
    autoPanPaddingTopLeft: L.point(isNarrow ? 48 : 20, isNarrow ? 56 : 20),
    autoPanPaddingBottomRight: L.point(isNarrow ? 16 : 20, isNarrow ? 120 : 20),
  };

  const markers = filteredFeatures.map((f) => {
    const [lng, lat] = f.geometry.coordinates;
    const cls = getDepthClassInfo(f.properties.depth_class);
    const m = L.marker([lat, lng], { icon: makeCircleIcon(cls.color) });
    m.bindPopup(() => buildPopupHtml(f), popupOpts);
    m.on('popupopen', () => {
      openPopupEntry = { marker: m, feature: f };
    });
    markerByCode.set(f.properties.code, { marker: m, feature: f });
    return m;
  });

  clusterGroup.addLayers(markers);
}

function renderTable() {
  const sorted = [...filteredFeatures].sort((a, b) => {
    const av = a.properties[sortField];
    const bv = b.properties[sortField];
    const cmp =
      typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), 'th');
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * pageSize;
  const slice = sorted.slice(start, start + pageSize);

  const tbody = document.getElementById('marks-tbody');
  tbody.innerHTML = slice
    .map((f) => {
      const p = f.properties;
      const [lng, lat] = f.geometry.coordinates;
      const cls = getDepthClassInfo(p.depth_class);
      const gmaps = `https://maps.google.com/?q=${lat},${lng}`;
      return `
        <tr>
          <td><a href="?code=${p.code}" data-locate="${p.code}"><strong>${p.code}</strong></a></td>
          <td>${p.tambon}</td>
          <td>${p.community}</td>
          <td><span class="depth-pill" style="background:${cls.color}">${p.depth_cm}</span></td>
          <td style="font-size:0.78rem;color:var(--text-muted);">${lat.toFixed(5)}, ${lng.toFixed(5)}</td>
          <td>
            <button type="button" class="btn btn-outline btn-sm" data-open-cert="${p.code}">📷</button>
            <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🧭</a>
          </td>
        </tr>
      `;
    })
    .join('');

  document.getElementById('table-info').textContent =
    sorted.length === 0
      ? '0'
      : `${start + 1}–${Math.min(start + pageSize, sorted.length)} / ${sorted.length.toLocaleString()}`;
  document.getElementById('page-indicator').textContent = `${currentPage} / ${totalPages}`;
  document.getElementById('btn-prev').disabled = currentPage <= 1;
  document.getElementById('btn-next').disabled = currentPage >= totalPages;
}

function focusMarkByCode(code) {
  const entry = markerByCode.get(code);
  if (!entry) return;
  const [lng, lat] = entry.feature.geometry.coordinates;
  clusterGroup.zoomToShowLayer(entry.marker, () => {
    map.setView([lat, lng], Math.max(map.getZoom(), 17));
    entry.marker.openPopup();
  });
  document.getElementById('marks-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function openCertModal(code) {
  const f = allFeatures.find((x) => x.properties.code === code);
  if (!f) return;
  currentCertFeature = f;
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const isEn = getLang() === 'en';

  const imgEl = document.getElementById('cert-photo');
  imgEl.src = p.photos?.[0] || 'assets/images/logo.png';
  document.getElementById('cert-depth').textContent = `${p.depth_cm} cm`;
  document.getElementById('cert-info').innerHTML = `
    <div><strong>Code:</strong> ${p.code}</div>
    <div><strong>${isEn ? 'Area' : 'พื้นที่'}:</strong> ${p.tambon}</div>
    <div><strong>${isEn ? 'Community' : 'ชุมชน'}:</strong> ${p.community}</div>
    <div><strong>${isEn ? 'Coordinates' : 'พิกัด'}:</strong> ${lat.toFixed(6)}, ${lng.toFixed(6)}</div>
    <div><strong>${isEn ? 'Survey Date' : 'วันที่สำรวจ'}:</strong> ${p.survey_date || '-'}</div>
    <div><strong>${isEn ? 'Reference' : 'อ้างอิง'}:</strong> Station ${p.gauge_station} = ${p.gauge_level_m} m</div>
  `;

  document.getElementById('cert-modal').classList.add('open');
}

function exportFilteredCsv() {
  const headers = ['code', 'event', 'tambon', 'community', 'depth_cm', 'depth_class', 'lat', 'lng', 'survey_date', 'photo_url'];
  const rows = filteredFeatures.map((f) => {
    const p = f.properties;
    const [lng, lat] = f.geometry.coordinates;
    return [
      p.code,
      p.event,
      p.tambon,
      p.community,
      p.depth_cm,
      p.depth_class,
      lat,
      lng,
      p.survey_date || '',
      p.photos?.[0] || '',
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(',');
  });
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nan_flood_marks_filtered_${filteredFeatures.length}.csv`;
  a.click();
}

function wireEvents() {
  document.getElementById('filter-area').addEventListener('change', (e) => {
    populateCommunityDropdown(e.target.value);
    applyFilters();
  });
  document.getElementById('filter-community').addEventListener('change', applyFilters);
  document.getElementById('filter-search').addEventListener('input', applyFilters);

  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    document.getElementById('filter-area').value = '';
    populateCommunityDropdown('');
    document.getElementById('filter-search').value = '';
    activeClasses = new Set([1, 2, 3, 4, 5]);
    renderDepthChips();
    applyFilters();
  });

  document.getElementById('page-size').addEventListener('change', (e) => {
    pageSize = Number(e.target.value);
    currentPage = 1;
    renderTable();
  });

  document.getElementById('btn-prev').addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      renderTable();
    }
  });
  document.getElementById('btn-next').addEventListener('click', () => {
    currentPage++;
    renderTable();
  });

  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const f = th.dataset.sort;
      if (sortField === f) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      else {
        sortField = f;
        sortDir = f === 'depth_cm' ? 'desc' : 'asc';
      }
      renderTable();
    });
  });

  document.getElementById('btn-export-csv').addEventListener('click', exportFilteredCsv);

  // Delegated click handler for popups & table buttons
  document.addEventListener('click', (e) => {
    const certBtn = e.target.closest('[data-open-cert]');
    if (certBtn) {
      openCertModal(certBtn.dataset.openCert);
      return;
    }
    const locBtn = e.target.closest('[data-locate]');
    if (locBtn) {
      e.preventDefault();
      const code = locBtn.dataset.locate;
      history.replaceState(null, '', `?code=${encodeURIComponent(code)}`);
      focusMarkByCode(code);
      return;
    }
    const copyBtn = e.target.closest('[data-copy-link]');
    if (copyBtn) {
      const code = copyBtn.dataset.copyLink;
      const url = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(code)}`;
      navigator.clipboard?.writeText(url);
      copyBtn.textContent = t('copied');
      setTimeout(() => {
        copyBtn.textContent = t('btnShare');
      }, 1500);
    }
  });

  // Modal close & html2canvas JPG export
  const closeModal = () => document.getElementById('cert-modal')?.classList.remove('open');
  document.getElementById('btn-close-modal').addEventListener('click', closeModal);
  document.getElementById('cert-modal').addEventListener('click', (e) => {
    if (e.target.id === 'cert-modal') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  document.getElementById('btn-download-jpg').addEventListener('click', async () => {
    const node = document.getElementById('cert-capture');
    if (!node || typeof window.html2canvas !== 'function') return;
    const canvas = await window.html2canvas(node, { useCORS: true, scale: 2, backgroundColor: '#ffffff' });
    const a = document.createElement('a');
    a.download = `${currentCertFeature?.properties?.code || 'nan_flood_mark'}.jpg`;
    a.href = canvas.toDataURL('image/jpeg', 0.92);
    a.click();
  });

  window.addEventListener('langchange', () => {
    const prevArea = document.getElementById('filter-area').value;
    const prevComm = document.getElementById('filter-community').value;
    renderDepthChips();
    renderLegendContent();
    populateAreaDropdown();
    if (prevArea) {
      document.getElementById('filter-area').value = prevArea;
      populateCommunityDropdown(prevArea);
    }
    if (prevComm) {
      document.getElementById('filter-community').value = prevComm;
    }
    if (openPopupEntry?.marker?.isPopupOpen()) {
      openPopupEntry.marker.setPopupContent(buildPopupHtml(openPopupEntry.feature));
    }
    if (currentCertFeature && document.getElementById('cert-modal')?.classList.contains('open')) {
      openCertModal(currentCertFeature.properties.code);
    }
  });
}

async function boot() {
  initMap();
  wireEvents();

  const res = await fetch('assets/data/flood_marks_2024.geojson');
  const geo = await res.json();
  allFeatures = geo.features || [];

  renderDepthChips();
  populateAreaDropdown();

  // Deep link support (?code=NAN24_0001 or ?community=... or ?area=... or ?q=...)
  const params = new URLSearchParams(window.location.search);
  const areaParam = params.get('area');
  const commParam = params.get('community');
  const qParam = params.get('q');
  if (areaParam) {
    document.getElementById('filter-area').value = areaParam;
    populateCommunityDropdown(areaParam);
  }
  if (commParam) {
    document.getElementById('filter-community').value = commParam;
  }
  if (qParam) {
    document.getElementById('filter-search').value = qParam;
  }

  applyFilters();

  const code = params.get('code');
  if (code) {
    setTimeout(() => focusMarkByCode(code), 300);
  }
}

boot();
