import { initLayout } from '../core/layout.js';
import { fetchN1Status, N1_THRESHOLDS } from '../core/gauge.js';
import { DEPTH_CLASSES } from '../core/map-core.js';
import { getLang, t } from '../core/i18n.js';

initLayout('home');

let latestGauge = null;
let allMarks = [];
let communityStats = new Map();
let selectedCommunity = '';

const TIER_ADVICE = {
  normal: {
    th: '✅ สถานการณ์ปกติ: เหมาะสำหรับตรวจสอบประวัติระดับน้ำหน้าบ้านและบันทึกจุดศูนย์พักพิงใกล้เคียงไว้ล่วงหน้า',
    en: '✅ Normal level: Good time to check your street’s 2024 flood depth and bookmark your nearest shelter.',
  },
  watch: {
    th: '⚠️ ระดับเฝ้าระวัง: ติดตามประกาศสถานี N.1 อย่างใกล้ชิด เตรียมย้ายยานพาหนะและของมีค่าขึ้นที่สูงในพื้นที่ลุ่มต่ำ',
    en: '⚠️ Watch level: Monitor Station N.1 closely; prepare to move vehicles and valuables in low-lying areas.',
  },
  warning: {
    th: '🟠 ระดับเตือนภัย: ใกล้ล้นตลิ่ง เตรียมยกของขึ้นชั้น 2 ชาร์จแบตสำรอง และตรวจสอบเส้นทางอพยพที่ยังไม่ถูกน้ำตัดขาด',
    en: '🟠 Warning level: Approaching bankfull — move belongings upstairs, charge power banks, and review evacuation routes.',
  },
  critical: {
    th: '🚨 ระดับวิกฤต (ล้นตลิ่ง): น้ำเริ่มไหลเข้าพื้นที่ลุ่มต่ำริมฝั่ง หลีกเลี่ยงจุดถนนขาดและอพยพไปยังศูนย์พักพิงใกล้ที่สุดทันที',
    en: '🚨 Critical (Overbank): Flooding active in low-lying zones — avoid flood-cut roads and move to nearest open shelter.',
  },
};

function renderGauge(g) {
  if (!g) return;
  const lang = getLang();
  const isEn = lang === 'en';
  const valEl = document.getElementById('n1-level-val');
  const pillEl = document.getElementById('n1-status-pill');
  const barEl = document.getElementById('n1-bar-fill');
  const headroomEl = document.getElementById('n1-headroom-box');
  const adviceEl = document.getElementById('n1-advice-box');
  const updatedEl = document.getElementById('n1-updated-label');
  const sourceEl = document.getElementById('n1-source-note');

  const level = typeof g.water_level_m === 'number' ? g.water_level_m : null;
  valEl.textContent = level !== null ? level.toFixed(2) : '--.--';

  const status = g.status || 'normal';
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
    if (diff >= 0) {
      headroomEl.innerHTML = isEn
        ? `<strong>${diff.toFixed(2)} m</strong> below bankfull (7.00 m)`
        : `ต่ำกว่าตลิ่ง <strong>${diff.toFixed(2)} ม.</strong> (ตลิ่ง 7.00 ม.)`;
    } else {
      headroomEl.innerHTML = isEn
        ? `<strong style="color:#fca5a5;">+${Math.abs(diff).toFixed(2)} m</strong> ABOVE bankfull!`
        : `<strong style="color:#fca5a5;">สูงกว่าตลิ่ง +${Math.abs(diff).toFixed(2)} ม.</strong>`;
    }
  }

  const pct = level !== null ? Math.min(100, Math.max(4, (level / N1_THRESHOLDS.record_2024_m) * 100)) : 0;
  barEl.style.width = `${pct.toFixed(1)}%`;

  const advice = TIER_ADVICE[status] || TIER_ADVICE.normal;
  adviceEl.textContent = isEn ? advice.en : advice.th;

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

  if (g.source === 'local-fallback') {
    sourceEl.textContent = isEn ? 'Local preview (/api/n1)' : 'โหมดทดสอบในเครื่อง (/api/n1)';
  } else {
    sourceEl.textContent = isEn ? 'Source: ThaiWater' : 'แหล่งข้อมูล: ThaiWater';
  }
}

function buildCommunityIndex() {
  communityStats.clear();
  for (const f of allMarks) {
    const p = f.properties;
    const key = p.community || 'ไม่ระบุ';
    if (!communityStats.has(key)) {
      communityStats.set(key, {
        community: key,
        tambon: p.tambon || '',
        count: 0,
        sum: 0,
        max: 0,
        deep: 0,
        classes: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      });
    }
    const s = communityStats.get(key);
    s.count++;
    s.sum += p.depth_cm;
    if (p.depth_cm > s.max) s.max = p.depth_cm;
    if (p.depth_cm > 150) s.deep++;
    s.classes[p.depth_class] = (s.classes[p.depth_class] || 0) + 1;
  }
}

function populateCommunitySelect() {
  const select = document.getElementById('home-community-select');
  if (!select) return;
  const isEn = getLang() === 'en';
  const sorted = [...communityStats.values()].sort((a, b) => b.count - a.count);

  if (!selectedCommunity && sorted.length) {
    selectedCommunity = sorted[0].community;
  }

  select.innerHTML = sorted
    .map(
      (s) =>
        `<option value="${s.community}" ${s.community === selectedCommunity ? 'selected' : ''}>${s.community} (${s.count} ${isEn ? 'marks' : 'จุด'}) · ${s.tambon}</option>`
    )
    .join('');

  renderCommunityResult();
}

function renderCommunityResult() {
  const box = document.getElementById('home-community-result');
  const openBtn = document.getElementById('btn-home-open-community');
  if (!box) return;
  const s = communityStats.get(selectedCommunity);
  if (!s) return;

  const isEn = getLang() === 'en';
  const avg = Math.round(s.sum / s.count);
  const deepPct = Math.round((s.deep / s.count) * 100);

  const barHtml = DEPTH_CLASSES.map((c) => {
    const cnt = s.classes[c.id] || 0;
    const pct = (cnt / s.count) * 100;
    if (pct <= 0) return '';
    return `<span style="width:${pct.toFixed(1)}%;background:${c.color};" title="${isEn ? c.label_en : c.label_th}: ${cnt}"></span>`;
  }).join('');

  box.innerHTML = `
    <div class="comm-stats-row">
      <div>
        <span class="kpi-label">${isEn ? 'Marks' : 'จุดสำรวจ'}</span>
        <strong>${s.count}</strong>
      </div>
      <div>
        <span class="kpi-label">${isEn ? 'Avg Depth' : 'เฉลี่ย'}</span>
        <strong>${avg} cm</strong>
      </div>
      <div>
        <span class="kpi-label">${isEn ? 'Max Depth' : 'สูงสุด'}</span>
        <strong style="color:#dc2626;">${s.max} cm</strong>
      </div>
      <div>
        <span class="kpi-label">&gt;150 cm</span>
        <strong>${deepPct}%</strong>
      </div>
    </div>
    <div class="stacked-bar" style="height:10px;margin-top:0.55rem;">${barHtml}</div>
  `;

  if (openBtn) {
    openBtn.href = `marks.html?community=${encodeURIComponent(s.community)}`;
  }
}

function renderCityOverview() {
  const n = allMarks.length;
  if (!n) return;
  const isEn = getLang() === 'en';

  let sum = 0;
  let max = 0;
  let deep = 0;
  const clsCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  for (const f of allMarks) {
    const d = f.properties.depth_cm;
    sum += d;
    if (d > max) max = d;
    if (d > 150) deep++;
    clsCounts[f.properties.depth_class] = (clsCounts[f.properties.depth_class] || 0) + 1;
  }

  document.getElementById('ov-total').textContent = n.toLocaleString();
  document.getElementById('ov-avg').textContent = `${Math.round(sum / n)} cm`;
  document.getElementById('ov-max').textContent = `${max} cm`;
  document.getElementById('ov-deep').textContent = `${Math.round((deep / n) * 100)}%`;

  // Stacked 5-color depth distribution bar
  document.getElementById('ov-stacked-bar').innerHTML = DEPTH_CLASSES.map((c) => {
    const cnt = clsCounts[c.id] || 0;
    const pct = (cnt / n) * 100;
    return `<span style="width:${pct.toFixed(1)}%;background:${c.color};" title="${isEn ? c.label_en : c.label_th}: ${cnt} (${Math.round(pct)}%)"></span>`;
  }).join('');

  document.getElementById('ov-stacked-legend').innerHTML = DEPTH_CLASSES.map((c) => {
    const cnt = clsCounts[c.id] || 0;
    const pct = Math.round((cnt / n) * 100);
    return `
      <div class="stacked-legend-item">
        <span class="depth-dot" style="background:${c.color}"></span>
        <span>${isEn ? c.label_en : c.label_th}</span>
        <strong>${cnt} (${pct}%)</strong>
      </div>
    `;
  }).join('');

  // Top 6 deepest communities (>= 10 marks)
  const top6 = [...communityStats.values()]
    .filter((s) => s.count >= 10)
    .map((s) => ({ ...s, avg: Math.round(s.sum / s.count) }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 6);

  const maxAvg = Math.max(250, ...top6.map((x) => x.avg));
  document.getElementById('ov-top-communities').innerHTML = top6
    .map((s) => {
      const pct = Math.round((s.avg / maxAvg) * 100);
      const color = s.avg > 200 ? '#9333ea' : s.avg > 150 ? '#dc2626' : '#f97316';
      return `
        <a class="hbar-row" href="marks.html?community=${encodeURIComponent(s.community)}">
          <div class="hbar-head">
            <strong>${s.community}</strong>
            <span>${isEn ? `avg ${s.avg} cm · max ${s.max} cm (${s.count})` : `เฉลี่ย ${s.avg} ซม. · สูงสุด ${s.max} ซม. (${s.count} จุด)`}</span>
          </div>
          <div class="hbar-track">
            <div class="hbar-fill" style="width:${pct}%;background:${color};"></div>
          </div>
        </a>
      `;
    })
    .join('');
}

async function boot() {
  document.getElementById('home-community-select')?.addEventListener('change', (e) => {
    selectedCommunity = e.target.value;
    renderCommunityResult();
  });

  const [gaugeData, marksRes] = await Promise.all([
    fetchN1Status(),
    fetch('assets/data/flood_marks_2024.geojson'),
  ]);

  latestGauge = gaugeData;
  renderGauge(latestGauge);

  const geo = await marksRes.json();
  allMarks = geo.features || [];
  buildCommunityIndex();
  populateCommunitySelect();
  renderCityOverview();
}

boot();

window.addEventListener('langchange', () => {
  renderGauge(latestGauge);
  populateCommunitySelect();
  renderCityOverview();
});
