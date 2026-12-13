import { initLayout } from '../core/layout.js';
import { fetchN1Status, classifyN1Level, N1_THRESHOLDS } from '../core/gauge.js';
import { getLang, t } from '../core/i18n.js';

initLayout('home');

let latestGauge = null;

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

async function boot() {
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
}

boot();
window.addEventListener('langchange', () => renderGauge(latestGauge));
