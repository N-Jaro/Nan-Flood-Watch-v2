import { initLayout } from '../core/layout.js';
import { getLang } from '../core/i18n.js';
import { NAN_CENTER, createBaseLayers } from '../core/map-core.js';

initLayout('evac');

let allFeatures = [];
let datasetMeta = {};
let activeLayers = new Set(['shelter', 'hospital', 'road_hazard']);
let map = null;
let markerLayer = null;
let userPin = null;
let lastLookupCoords = null;
const markerById = new Map();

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

function statusBadge(status) {
  const isEn = getLang() === 'en';
  const mapObj = {
    open: { bg: '#16a34a', th: 'เปิดให้บริการ', en: 'Open' },
    standby: { bg: '#2563eb', th: 'เตรียมพร้อม', en: 'Standby' },
    full: { bg: '#ea580c', th: 'เต็ม', en: 'Full' },
    closed: { bg: '#64748b', th: 'ปิด', en: 'Closed' },
  };
  const info = mapObj[status] || mapObj.standby;
  return `<span class="depth-pill" style="background:${info.bg}">${isEn ? info.en : info.th}</span>`;
}

function severityBadge(sev) {
  const isEn = getLang() === 'en';
  const mapObj = {
    impassable: { bg: '#dc2626', th: 'รถเล็กผ่านไม่ได้', en: 'Impassable' },
    high_vehicle_only: { bg: '#ea580c', th: 'เฉพาะรถยกสูง', en: 'High Vehicle Only' },
    caution: { bg: '#d97706', th: 'เฝ้าระวังน้ำข้ามถนน', en: 'Caution' },
  };
  const info = mapObj[sev] || mapObj.caution;
  return `<span class="depth-pill" style="background:${info.bg}">${isEn ? info.en : info.th}</span>`;
}

function makeEvacIcon(layer) {
  const cfg = {
    shelter: { emoji: '🏫', bg: '#2563eb' },
    hospital: { emoji: '🏥', bg: '#dc2626' },
    road_hazard: { emoji: '⚠️', bg: '#d97706' },
  }[layer] || { emoji: '📍', bg: '#0f172a' };

  return L.divIcon({
    className: 'evac-pin-wrap',
    html: `<span class="evac-pin" style="background:${cfg.bg}">${cfg.emoji}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function renderSampleNotice() {
  const mount = document.getElementById('sample-evac-notice');
  if (!mount) return;
  const isEn = getLang() === 'en';
  if (datasetMeta?.source === 'google-sheets-live') {
    mount.innerHTML = `
      <div class="notice-banner" role="status" style="background:#ecfdf5;border-color:#bbf7d0;color:#166534;">
        <span style="font-size:1.05rem;">🟢</span>
        <div>
          <strong>${isEn ? 'Live Officer Operations Feed Active' : 'เชื่อมต่อข้อมูลเรียลไทม์จากเจ้าหน้าที่แล้ว'}</strong>
          <span>${isEn ? 'Updated automatically from Google Sheets (60-second edge refresh).' : 'อัปเดตสถานะศูนย์พักพิงและจุดถนนขาดอัตโนมัติจาก Google Sheets ทุก 60 วินาที'}</span>
        </div>
      </div>
    `;
    return;
  }
  if (!datasetMeta?.sample) {
    mount.innerHTML = '';
    return;
  }
  mount.innerHTML = `
    <div class="notice-banner warn" role="status">
      <span style="font-size:1.1rem;">📋</span>
      <div>
        <strong>${isEn ? 'Sample Evacuation Dataset Active (Officer Templates Ready)' : 'กำลังแสดงข้อมูลตัวอย่าง (พร้อมแบบฟอร์มสำหรับเจ้าหน้าที่)'}</strong>
        <span>${isEn ? datasetMeta.note_en : datasetMeta.note_th}</span>
      </div>
    </div>
  `;
}

function buildPopupHtml(f) {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const isEn = getLang() === 'en';
  const name = isEn && p.name_en ? p.name_en : p.name_th;
  const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  if (p.layer === 'road_hazard') {
    const detour = isEn && p.detour_en ? p.detour_en : p.detour_th;
    return `
      <div class="mark-popup">
        <h4>⚠️ ${name}</h4>
        <div style="margin-bottom:6px;">${severityBadge(p.severity)}</div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px;">
          ${p.n1_cut_m ? `<div><strong>${isEn ? 'Flood-cut at N.1 ≥' : 'เริ่มตัดขาดที่ N.1 ≥'}</strong> ${Number(p.n1_cut_m).toFixed(2)} ${isEn ? 'm' : 'ม.'}</div>` : ''}
          ${detour ? `<div><strong>${isEn ? 'Detour' : 'ทางเลี่ยง'}:</strong> ${detour}</div>` : ''}
        </div>
        <div class="popup-actions">
          <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🧭 Google Maps</a>
        </div>
      </div>
    `;
  }

  const telHref = p.phone ? `tel:${p.phone.replace(/[^0-9+]/g, '')}` : '';
  return `
    <div class="mark-popup">
      <h4>${p.layer === 'hospital' ? '🏥' : '🏫'} ${name}</h4>
      <div style="margin-bottom:6px;">${statusBadge(p.status)}</div>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px;">
        <div><strong>${isEn ? 'Area' : 'พื้นที่'}:</strong> ${p.tambon || '-'}</div>
        ${p.capacity ? `<div><strong>${isEn ? 'Capacity' : 'รองรับ'}:</strong> ${p.capacity.toLocaleString()} ${isEn ? 'people' : 'คน'}</div>` : ''}
        ${p.phone ? `<div><strong>${isEn ? 'Phone' : 'โทร'}:</strong> ${p.phone}</div>` : ''}
        ${p.notes ? `<div style="margin-top:3px;">${p.notes}</div>` : ''}
      </div>
      <div class="popup-actions">
        <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">${isEn ? '🧭 Navigate Here' : '🧭 นำทางไปจุดนี้'}</a>
        ${telHref ? `<a href="${telHref}" class="btn btn-outline btn-sm">📞 ${isEn ? 'Call' : 'โทร'}</a>` : ''}
      </div>
    </div>
  `;
}

function renderMarkers() {
  markerLayer.clearLayers();
  markerById.clear();

  const isNarrow = window.innerWidth < 480;
  const popupOpts = {
    maxWidth: isNarrow ? 235 : 280,
    autoPanPaddingTopLeft: L.point(isNarrow ? 48 : 20, isNarrow ? 56 : 20),
    autoPanPaddingBottomRight: L.point(isNarrow ? 16 : 20, isNarrow ? 30 : 20),
  };

  allFeatures.forEach((f) => {
    const p = f.properties;
    if (!activeLayers.has(p.layer)) return;
    const [lng, lat] = f.geometry.coordinates;
    const m = L.marker([lat, lng], { icon: makeEvacIcon(p.layer) });
    m.bindPopup(() => buildPopupHtml(f), popupOpts);
    m.addTo(markerLayer);
    markerById.set(p.id, { marker: m, feature: f });
  });
}

function renderTables() {
  const isEn = getLang() === 'en';
  const q = (document.getElementById('evac-search')?.value || '').trim().toLowerCase();

  const shelters = allFeatures.filter((f) => {
    const p = f.properties;
    if (p.layer === 'road_hazard') return false;
    if (!q) return true;
    return `${p.id} ${p.name_th} ${p.name_en} ${p.tambon}`.toLowerCase().includes(q);
  });

  document.getElementById('shelters-tbody').innerHTML = shelters
    .map((f) => {
      const p = f.properties;
      const [lng, lat] = f.geometry.coordinates;
      const name = isEn && p.name_en ? p.name_en : p.name_th;
      const typeLabel =
        p.layer === 'hospital'
          ? isEn ? '🏥 Hospital' : '🏥 โรงพยาบาล'
          : isEn ? '🏫 Shelter' : '🏫 ศูนย์พักพิง';
      const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
      const tel = p.phone ? `<a href="tel:${p.phone.replace(/[^0-9+]/g, '')}">${p.phone}</a>` : '-';
      const capText = p.capacity
        ? p.occupancy > 0
          ? `${p.occupancy.toLocaleString()} / ${p.capacity.toLocaleString()}`
          : p.capacity.toLocaleString()
        : '-';
      return `
        <tr>
          <td><a href="#" data-locate-evac="${p.id}"><strong>${p.id}</strong></a></td>
          <td>${name}</td>
          <td>${typeLabel}</td>
          <td>${statusBadge(p.status)}</td>
          <td>${capText}</td>
          <td>${tel}</td>
          <td>
            <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🧭</a>
          </td>
        </tr>
      `;
    })
    .join('');

  const roads = allFeatures.filter((f) => f.properties.layer === 'road_hazard');
  document.getElementById('roads-tbody').innerHTML = roads
    .map((f) => {
      const p = f.properties;
      const name = isEn && p.name_en ? p.name_en : p.name_th;
      const detour = isEn && p.detour_en ? p.detour_en : p.detour_th;
      return `
        <tr>
          <td><a href="#" data-locate-evac="${p.id}"><strong>${p.id}</strong></a></td>
          <td>${name}</td>
          <td>${severityBadge(p.severity)}</td>
          <td>${p.n1_cut_m ? `${Number(p.n1_cut_m).toFixed(2)} ${isEn ? 'm' : 'ม.'}` : '-'}</td>
          <td style="white-space:normal;min-width:220px;">${detour || '-'}</td>
          <td>
            <button type="button" class="btn btn-outline btn-sm" data-locate-evac="${p.id}">📍</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderNearestShelters(lat, lng) {
  lastLookupCoords = { lat, lng };
  const box = document.getElementById('nearest-shelter-box');
  if (!box) return;
  const isEn = getLang() === 'en';

  const candidates = allFeatures
    .filter((f) => f.properties.layer !== 'road_hazard' && f.properties.status !== 'closed')
    .map((f) => {
      const [flng, flat] = f.geometry.coordinates;
      return { f, dist: haversineM(lat, lng, flat, flng) };
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3);

  const itemsHtml = candidates
    .map(({ f, dist }) => {
      const p = f.properties;
      const [flng, flat] = f.geometry.coordinates;
      const name = isEn && p.name_en ? p.name_en : p.name_th;
      const distStr = dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} ${isEn ? 'm' : 'ม.'}`;
      const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${flat},${flng}`;
      return `
        <div class="loc-item" style="align-items:flex-start;flex-direction:column;gap:0.4rem;">
          <div style="display:flex;justify-content:space-between;width:100%;gap:0.5rem;align-items:center;">
            <strong>${p.layer === 'hospital' ? '🏥' : '🏫'} ${name}</strong>
            <span class="tag live">${distStr}</span>
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;width:100%;align-items:center;justify-content:space-between;">
            <span style="font-size:0.75rem;color:var(--text-muted);">${p.phone || p.tambon}</span>
            <div style="display:flex;gap:0.35rem;">
              <button type="button" class="btn btn-outline btn-sm" data-locate-evac="${p.id}">📍</button>
              <a href="${gmaps}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">${isEn ? '🧭 Go' : '🧭 นำทาง'}</a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  box.innerHTML = `
    <div style="margin-bottom:0.5rem;">
      <strong style="font-size:0.9rem;">${isEn ? '3 Nearest Shelters / Hospitals' : 'ศูนย์พักพิง / โรงพยาบาลใกล้สุด 3 แห่ง'}</strong>
      <div style="font-size:0.74rem;color:var(--text-muted);">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
    </div>
    <div class="loc-list">${itemsHtml}</div>
  `;
}

function dropUserPin(lat, lng, pan = false) {
  if (userPin) map.removeLayer(userPin);
  userPin = L.marker([lat, lng]).addTo(map);
  if (pan) map.setView([lat, lng], 14);
  renderNearestShelters(lat, lng);
}

function initMap() {
  const baseLayers = createBaseLayers();
  const defaultLayer = Object.values(baseLayers)[0];

  map = L.map('evac-map', {
    center: NAN_CENTER,
    zoom: 13,
    layers: [defaultLayer],
  });

  L.control.layers(baseLayers, {}, { collapsed: true }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);

  map.on('click', (e) => {
    dropUserPin(e.latlng.lat, e.latlng.lng, false);
  });
}

function wireEvents() {
  document.querySelectorAll('#evac-layer-toggles [data-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer;
      if (activeLayers.has(layer)) {
        if (activeLayers.size > 1) activeLayers.delete(layer);
      } else {
        activeLayers.add(layer);
      }
      btn.classList.toggle('active', activeLayers.has(layer));
      btn.classList.toggle('inactive', !activeLayers.has(layer));
      renderMarkers();
    });
  });

  document.getElementById('evac-search')?.addEventListener('input', renderTables);

  document.getElementById('btn-evac-gps')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      dropUserPin(NAN_CENTER[0], NAN_CENTER[1], true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => dropUserPin(pos.coords.latitude, pos.coords.longitude, true),
      () => dropUserPin(NAN_CENTER[0], NAN_CENTER[1], true),
      { enableHighAccuracy: true, timeout: 6000 }
    );
  });

  document.addEventListener('click', (e) => {
    const loc = e.target.closest('[data-locate-evac]');
    if (!loc) return;
    e.preventDefault();
    const id = loc.dataset.locateEvac;
    const entry = markerById.get(id);
    if (!entry) return;
    const [lng, lat] = entry.feature.geometry.coordinates;
    map.setView([lat, lng], 15, { animate: false });
    entry.marker.openPopup();
    document.getElementById('evac-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  window.addEventListener('langchange', () => {
    const searchEl = document.getElementById('evac-search');
    if (searchEl) {
      searchEl.placeholder =
        getLang() === 'en' ? 'Search shelter name or area...' : 'ค้นหาชื่อศูนย์พักพิงหรือตำบล...';
    }
    renderSampleNotice();
    renderMarkers();
    renderTables();
    if (lastLookupCoords) {
      renderNearestShelters(lastLookupCoords.lat, lastLookupCoords.lng);
    }
  });
}

async function loadEvacuationGeoJson() {
  try {
    const liveRes = await fetch('/api/evacuation', { headers: { Accept: 'application/json' } });
    if (liveRes.ok) {
      const liveGeo = await liveRes.json();
      if (liveGeo?.configured && Array.isArray(liveGeo.features)) {
        return liveGeo;
      }
    }
  } catch {
    // Fall back to static GeoJSON locally or if live sheet unavailable
  }
  const res = await fetch('assets/data/evacuation_data.geojson', { cache: 'no-cache' });
  return res.json();
}

async function boot() {
  initMap();
  wireEvents();

  const geo = await loadEvacuationGeoJson();
  allFeatures = geo.features || [];
  datasetMeta = geo.metadata || {};

  renderSampleNotice();
  renderMarkers();
  renderTables();
  const searchEl = document.getElementById('evac-search');
  if (searchEl && getLang() === 'en') {
    searchEl.placeholder = 'Search shelter name or area...';
  }
}

boot();
