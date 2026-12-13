import { initLayout } from '../core/layout.js';
import { fetchN1Status, classifyN1Level, N1_THRESHOLDS } from '../core/gauge.js';
import { getLang, t } from '../core/i18n.js';

initLayout('home');

let latestGauge = null;
let searchIndex = [];
let activeSuggestIdx = -1;
let currentSuggestions = [];

function renderGauge(g) {
  if (!g) return;
  const isEn = getLang() === 'en';
  const valEl = document.getElementById('n1-level-val');
  const pillEl = document.getElementById('n1-status-pill');
  const summaryEl = document.getElementById('n1-summary-line');
  const barEl = document.getElementById('n1-bar-fill');
  const updatedEl = document.getElementById('n1-updated-label');
  const sourceEl = document.getElementById('n1-source-note');

  const level = typeof g.water_level_m === 'number' ? g.water_level_m : null;
  valEl.textContent = level !== null ? level.toFixed(2) : '--.--';

  const status = g.status || 'normal';
  const heroEl = document.getElementById('n1-hero');
  if (heroEl) heroEl.className = `calm-status-hero tier-${status}`;

  const statusMap = {
    normal: t('statusNormal'),
    watch: t('statusWatch'),
    warning: t('statusWarning'),
    critical: t('statusCritical'),
  };
  pillEl.className = `status-pill ${status}`;
  pillEl.textContent = statusMap[status] || statusMap.normal;

  if (level !== null) {
    const diff = N1_THRESHOLDS.critical_m - level;
    if (diff >= 1.5) {
      summaryEl.textContent = isEn
        ? `${diff.toFixed(2)} m below bankfull (7.00 m) — Safe, normal river level`
        : `ต่ำกว่าตลิ่ง ${diff.toFixed(2)} ม. (ตลิ่ง 7.00 ม.) — สถานการณ์ปกติ`;
    } else if (diff >= 0) {
      summaryEl.textContent = isEn
        ? `Only ${diff.toFixed(2)} m below bankfull — Prepare belongings in low areas`
        : `เหลืออีก ${diff.toFixed(2)} ม. จะล้นตลิ่ง — เตรียมยกของขึ้นที่สูง`;
    } else {
      summaryEl.textContent = isEn
        ? `Overbank by +${Math.abs(diff).toFixed(2)} m — Flooding active, check shelters now`
        : `น้ำล้นตลิ่ง +${Math.abs(diff).toFixed(2)} ม. — หลีกเลี่ยงจุดเสี่ยงและเช็กศูนย์พักพิง`;
    }
  }

  const pct = level !== null ? Math.min(100, Math.max(4, (level / N1_THRESHOLDS.record_2024_m) * 100)) : 0;
  barEl.style.width = `${pct.toFixed(1)}%`;

  if (g.updated_at) {
    const dt = new Date(g.updated_at);
    const timeStr = Number.isNaN(dt.getTime())
      ? g.updated_at
      : dt.toLocaleString(isEn ? 'en-GB' : 'th-TH', {
          dateStyle: 'short',
          timeStyle: 'short',
        });
    updatedEl.textContent = (isEn ? 'Updated: ' : 'อัปเดต: ') + timeStr;
  }

  sourceEl.textContent =
    g.source === 'local-fallback'
      ? isEn
        ? '· Local preview'
        : '· โหมดทดสอบในเครื่อง'
      : isEn
        ? '· Source: ThaiWater'
        : '· แหล่งข้อมูล: ThaiWater';

  const input = document.getElementById('home-search-input');
  if (input) {
    input.placeholder = isEn
      ? 'e.g. Ban Si Bun Rueang, Wat Phumin...'
      : 'เช่น บ้านศรีบุญเรือง, วัดภูมินทร์...';
  }
}

async function loadSearchIndex() {
  try {
    const [marksRes, polesRes, evacGeo] = await Promise.all([
      fetch('assets/data/flood_marks_2024.geojson').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('assets/data/flood_poles.geojson').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/evacuation')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (d?.configured ? d : null))
        .catch(() => null)
        .then((live) =>
          live || fetch('assets/data/evacuation_data.geojson').then((r) => (r.ok ? r.json() : null)).catch(() => null)
        ),
    ]);

    const items = [];

    // 1. Communities aggregated from 2024 Flood Marks
    if (marksRes?.features) {
      const byComm = new Map();
      for (const f of marksRes.features) {
        const p = f.properties;
        const comm = p.community || '';
        if (!comm) continue;
        if (!byComm.has(comm)) {
          byComm.set(comm, { comm, tambon: p.tambon || '', count: 0, sum: 0 });
        }
        const entry = byComm.get(comm);
        entry.count++;
        entry.sum += Number(p.depth_cm) || 0;
      }
      for (const c of byComm.values()) {
        const avg = Math.round(c.sum / c.count);
        items.push({
          kind: 'community',
          icon: '💧',
          title_th: c.comm,
          title_en: c.comm,
          sub_th: c.tambon,
          sub_en: c.tambon,
          meta_th: `${c.count} จุด · เฉลี่ย ${avg} ซม.`,
          meta_en: `${c.count} marks · avg ${avg} cm`,
          href: `marks.html?community=${encodeURIComponent(c.comm)}`,
          hay: `${c.comm} ${c.tambon}`.toLowerCase(),
        });
      }
    }

    // 2. Flood Warning Poles
    if (polesRes?.features) {
      for (const f of polesRes.features) {
        const p = f.properties;
        items.push({
          kind: 'pole',
          icon: '🚩',
          title_th: `${p.pole_id} · ${p.pole_name}`,
          title_en: `${p.pole_id} · ${p.pole_name_en || p.pole_name}`,
          sub_th: `${p.community || ''} · หลักระดับน้ำ`,
          sub_en: `${p.community || ''} · Flood Pole`,
          meta_th: `N.1 ≥ ${Number(p.n1_threshold_m).toFixed(1)} ม.`,
          meta_en: `N.1 ≥ ${Number(p.n1_threshold_m).toFixed(1)} m`,
          href: `poles.html?pole=${encodeURIComponent(p.pole_id)}`,
          hay: `${p.pole_id} ${p.pole_name} ${p.pole_name_en || ''} ${p.community || ''} ${p.tambon || ''}`.toLowerCase(),
        });
      }
    }

    // 3. Shelters, Hospitals & Road Hazards
    if (evacGeo?.features) {
      for (const f of evacGeo.features) {
        const p = f.properties;
        const icon = p.layer === 'hospital' ? '🏥' : p.layer === 'road_hazard' ? '⚠️' : '🏫';
        const kindTh = p.layer === 'hospital' ? 'โรงพยาบาล' : p.layer === 'road_hazard' ? 'จุดเสี่ยงถนนขาด' : 'ศูนย์พักพิง';
        const kindEn = p.layer === 'hospital' ? 'Hospital' : p.layer === 'road_hazard' ? 'Road Hazard' : 'Shelter';
        items.push({
          kind: p.layer,
          icon,
          title_th: p.name_th,
          title_en: p.name_en || p.name_th,
          sub_th: p.tambon ? `${kindTh} · ${p.tambon}` : kindTh,
          sub_en: p.tambon ? `${kindEn} · ${p.tambon}` : kindEn,
          meta_th: p.phone || kindTh,
          meta_en: p.phone || kindEn,
          href: 'evacuation.html',
          hay: `${p.id || ''} ${p.name_th || ''} ${p.name_en || ''} ${p.tambon || ''} ${kindTh} ${kindEn}`.toLowerCase(),
        });
      }
    }

    searchIndex = items;
  } catch {
    // Non-critical if offline; form submit still works
  }
}

function renderSuggestions(query) {
  const box = document.getElementById('home-search-suggest');
  if (!box) return;
  const q = query.trim().toLowerCase();
  if (!q || !searchIndex.length) {
    box.classList.remove('open');
    box.innerHTML = '';
    currentSuggestions = [];
    activeSuggestIdx = -1;
    return;
  }

  const isEn = getLang() === 'en';
  const scored = [];
  for (const item of searchIndex) {
    const idx = item.hay.indexOf(q);
    if (idx === -1) continue;
    // Rank title prefix matches highest, then substring matches
    const title = (isEn ? item.title_en : item.title_th).toLowerCase();
    const score = title.startsWith(q) ? 0 : idx === 0 ? 1 : 2;
    scored.push({ item, score });
  }
  scored.sort((a, b) => a.score - b.score);
  currentSuggestions = scored.slice(0, 7).map((s) => s.item);
  activeSuggestIdx = -1;

  if (!currentSuggestions.length) {
    box.classList.remove('open');
    box.innerHTML = '';
    return;
  }

  box.innerHTML = currentSuggestions
    .map(
      (item, i) => `
      <a href="${item.href}" class="suggest-item" role="option" data-suggest-idx="${i}">
        <div class="suggest-left">
          <span>${item.icon}</span>
          <div style="min-width:0;">
            <div class="suggest-title">${isEn ? item.title_en : item.title_th}</div>
            <div class="suggest-sub">${isEn ? item.sub_en : item.sub_th}</div>
          </div>
        </div>
        <span class="suggest-meta">${isEn ? item.meta_en : item.meta_th}</span>
      </a>
    `
    )
    .join('');
  box.classList.add('open');
}

function wireSmartSearch() {
  const input = document.getElementById('home-search-input');
  const box = document.getElementById('home-search-suggest');
  if (!input || !box) return;

  input.addEventListener('input', () => renderSuggestions(input.value));
  input.addEventListener('focus', () => {
    if (input.value.trim()) renderSuggestions(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (!box.classList.contains('open') || !currentSuggestions.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeSuggestIdx = (activeSuggestIdx + 1) % currentSuggestions.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeSuggestIdx = (activeSuggestIdx - 1 + currentSuggestions.length) % currentSuggestions.length;
    } else if (e.key === 'Escape') {
      box.classList.remove('open');
      return;
    } else if (e.key === 'Enter' && activeSuggestIdx >= 0) {
      e.preventDefault();
      window.location.href = currentSuggestions[activeSuggestIdx].href;
      return;
    } else {
      return;
    }

    box.querySelectorAll('.suggest-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === activeSuggestIdx);
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#home-search-form')) {
      box.classList.remove('open');
    }
  });
}

async function boot() {
  wireSmartSearch();

  const params = new URLSearchParams(window.location.search);
  const demoVal = Number.parseFloat(params.get('demo_n1'));
  if (Number.isFinite(demoVal)) {
    latestGauge = {
      station: N1_THRESHOLDS.station,
      water_level_m: demoVal,
      critical_m: N1_THRESHOLDS.critical_m,
      status: classifyN1Level(demoVal),
      updated_at: new Date().toISOString(),
      source: 'local-fallback',
    };
  } else {
    latestGauge = await fetchN1Status();
  }
  renderGauge(latestGauge);
  loadSearchIndex();
}

boot();
window.addEventListener('langchange', () => {
  renderGauge(latestGauge);
  const input = document.getElementById('home-search-input');
  if (input?.value.trim()) renderSuggestions(input.value);
});
