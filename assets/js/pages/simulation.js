import { initLayout } from '../core/layout.js';
import { getLang } from '../core/i18n.js';
import { NAN_CENTER, createBaseLayers } from '../core/map-core.js';

initLayout('simulation');

const HAZARD_BOUNDS = [
  [18.74969577, 100.7501915],
  [18.816439, 100.8059337],
];

// Swap to Cloudflare R2 URL if hosting video externally in production
const SIM_START = new Date(2025, 6, 23, 12, 0); // 23 Jul 2025 12:00
const SIM_END = new Date(2025, 6, 24, 4, 39); // 24 Jul 2025 04:39
const SIM_DURATION_MS = SIM_END.getTime() - SIM_START.getTime();

let simMap = null;
let maxOverlay = null;
let valLayer = null;
let chartInstance = null;
let validationPoints = [];

function formatSimDate(d) {
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

function formatSimTime(d) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function initVideoPlayer() {
  const video = document.getElementById('sim-video');
  const playBtn = document.getElementById('btn-sim-play');
  const seek = document.getElementById('sim-seek');
  const dateEl = document.getElementById('sim-cur-date');
  const timeEl = document.getElementById('sim-cur-time');
  const fsBtn = document.getElementById('btn-sim-fs');
  if (!video) return;

  let isSeeking = false;

  const syncPlayIcon = () => {
    playBtn.textContent = video.paused ? '▶' : '⏸';
  };

  playBtn.addEventListener('click', () => {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
    syncPlayIcon();
  });

  video.addEventListener('play', syncPlayIcon);
  video.addEventListener('pause', syncPlayIcon);

  seek.addEventListener('pointerdown', () => {
    isSeeking = true;
  });

  video.addEventListener('timeupdate', () => {
    if (isSeeking || !video.duration || !isFinite(video.duration)) return;
    const frac = video.currentTime / video.duration;
    seek.value = (frac * 100).toFixed(1);
    const d = new Date(SIM_START.getTime() + frac * SIM_DURATION_MS);
    dateEl.textContent = formatSimDate(d);
    timeEl.textContent = formatSimTime(d);
  });

  seek.addEventListener('input', () => {
    const frac = Number(seek.value) / 100;
    const d = new Date(SIM_START.getTime() + frac * SIM_DURATION_MS);
    dateEl.textContent = formatSimDate(d);
    timeEl.textContent = formatSimTime(d);
  });

  seek.addEventListener('change', () => {
    if (video.duration && isFinite(video.duration)) {
      video.currentTime = video.duration * (Number(seek.value) / 100);
    }
    isSeeking = false;
  });

  fsBtn.addEventListener('click', () => {
    const stage = document.getElementById('sim-video-stage');
    if (!document.fullscreenElement) {
      stage?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });
}

function initMaxMap() {
  if (simMap) {
    simMap.invalidateSize();
    return;
  }
  const baseLayers = createBaseLayers();
  const defaultLayer = Object.values(baseLayers)[0];

  simMap = L.map('sim-max-map', {
    center: NAN_CENTER,
    zoom: 13,
    layers: [defaultLayer],
  });

  L.control.layers(baseLayers, {}, { collapsed: true }).addTo(simMap);

  maxOverlay = L.imageOverlay('assets/images/hazard/Sim_Flood_Nan_All_Max.png', HAZARD_BOUNDS, {
    opacity: 0.75,
  }).addTo(simMap);

  valLayer = L.layerGroup().addTo(simMap);
  renderValidationMarkers();
}

function renderValidationMarkers() {
  if (!valLayer) return;
  valLayer.clearLayers();
  const isEn = getLang() === 'en';

  validationPoints.forEach((pt, idx) => {
    const diff = pt.sim - pt.obs;
    const absErr = Math.abs(diff);
    const color = absErr <= 0.5 ? '#16a34a' : absErr <= 1.0 ? '#eab308' : '#dc2626';
    const m = L.circleMarker([pt.lat, pt.lng], {
      radius: 6,
      fillColor: color,
      color: '#ffffff',
      weight: 1.5,
      fillOpacity: 0.9,
    });
    m.bindPopup(`
      <div class="mark-popup" style="min-width:170px;">
        <h4>${isEn ? `Point #${idx + 1}` : `จุดตรวจวัด #${idx + 1}`}</h4>
        <div style="font-size:0.8rem;">
          <div><strong>${isEn ? 'Observed' : 'ค่าจริง (Obs)'}:</strong> ${pt.obs.toFixed(2)} m</div>
          <div><strong>${isEn ? 'Simulated' : 'แบบจำลอง (Sim)'}:</strong> ${pt.sim.toFixed(2)} m</div>
          <div><strong>${isEn ? 'Diff (Sim − Obs)' : 'ผลต่าง'}:</strong> ${diff >= 0 ? '+' : ''}${diff.toFixed(2)} m</div>
        </div>
      </div>
    `);
    m.addTo(valLayer);
  });
}

function renderScatterChart() {
  const ctx = document.getElementById('obs-sim-chart');
  if (!ctx || typeof window.Chart !== 'function') return;

  const isEn = getLang() === 'en';
  const maxVal = Math.max(
    4.5,
    ...validationPoints.map((p) => Math.max(p.obs, p.sim))
  );
  const axisMax = Math.ceil(maxVal * 2) / 2;

  if (chartInstance) chartInstance.destroy();

  chartInstance = new window.Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: isEn ? 'Validation Points (Obs vs Sim)' : 'จุดตรวจวัด (ค่าจริง vs แบบจำลอง)',
          data: validationPoints.map((p) => ({ x: p.obs, y: p.sim })),
          backgroundColor: 'rgba(37, 99, 235, 0.78)',
          borderColor: '#1d4ed8',
          pointRadius: 5,
          pointHoverRadius: 7,
        },
        {
          label: '1:1 Line (Perfect Fit)',
          type: 'line',
          data: [
            { x: 0, y: 0 },
            { x: axisMax, y: axisMax },
          ],
          borderColor: '#dc2626',
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          min: 0,
          max: axisMax,
          title: {
            display: true,
            text: isEn ? 'Observed Flood Depth (m)' : 'ความลึกน้ำท่วมจริงจากภาคสนาม (ม.)',
          },
        },
        y: {
          min: 0,
          max: axisMax,
          title: {
            display: true,
            text: isEn ? 'Simulated Flood Depth (m)' : 'ความลึกน้ำท่วมจากแบบจำลอง (ม.)',
          },
        },
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: (c) => `Obs: ${c.parsed.x.toFixed(2)} m · Sim: ${c.parsed.y.toFixed(2)} m`,
          },
        },
      },
    },
  });
}

function switchTab(tabId) {
  document.querySelectorAll('.sim-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.simTab === tabId);
  });
  document.querySelectorAll('.sim-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `sim-panel-${tabId}`);
  });

  if (tabId === 'map') {
    setTimeout(() => initMaxMap(), 60);
  } else if (tabId === 'scatter') {
    setTimeout(() => renderScatterChart(), 60);
  }
}

async function loadValidationCsv() {
  const res = await fetch('assets/data/Flood_mark_Obs-Sim.csv');
  const text = await res.text();
  const lines = text.trim().split(/\r?\n/).slice(1);
  validationPoints = lines
    .map((line) => {
      const [lat, lng, obs, sim] = line.split(',').map(Number);
      if (!isFinite(lat) || !isFinite(lng) || !isFinite(obs) || !isFinite(sim)) return null;
      return { lat, lng, obs, sim };
    })
    .filter(Boolean);

  const note = document.getElementById('scatter-count-note');
  if (note) {
    note.textContent = `n = ${validationPoints.length} validation points (Flood_mark_Obs-Sim.csv)`;
  }
}

function wireEvents() {
  document.querySelectorAll('.sim-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.simTab;
      history.replaceState(null, '', `#${id}`);
      switchTab(id);
    });
  });

  document.getElementById('sim-map-opacity')?.addEventListener('input', (e) => {
    if (maxOverlay) maxOverlay.setOpacity(Number(e.target.value));
  });

  document.getElementById('toggle-val-points')?.addEventListener('change', (e) => {
    if (!simMap || !valLayer) return;
    if (e.target.checked) valLayer.addTo(simMap);
    else simMap.removeLayer(valLayer);
  });

  window.addEventListener('langchange', () => {
    renderValidationMarkers();
    if (document.getElementById('sim-panel-scatter')?.classList.contains('active')) {
      renderScatterChart();
    }
  });
}

async function boot() {
  initVideoPlayer();
  wireEvents();
  await loadValidationCsv();

  const hash = window.location.hash.replace('#', '');
  if (['video', 'map', 'scatter'].includes(hash)) {
    switchTab(hash);
  }
}

boot();
