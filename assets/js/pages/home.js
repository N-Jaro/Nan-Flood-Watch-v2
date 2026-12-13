import { initLayout } from '../core/layout.js';
import { fetchN1Status, N1_THRESHOLDS } from '../core/gauge.js';
import { getLang, t } from '../core/i18n.js';

initLayout('home');

let latestGauge = null;

async function loadGauge() {
  latestGauge = await fetchN1Status();
  renderGauge(latestGauge);
}

function renderGauge(g) {
  if (!g) return;
  const lang = getLang();
  const valEl = document.getElementById('n1-level-val');
  const pillEl = document.getElementById('n1-status-pill');
  const barEl = document.getElementById('n1-bar-fill');
  const updatedEl = document.getElementById('n1-updated-label');
  const sourceEl = document.getElementById('n1-source-note');

  const level = typeof g.water_level_m === 'number' ? g.water_level_m : null;
  valEl.textContent = level !== null ? level.toFixed(2) : '--.--';

  const statusMap = {
    normal: t('statusNormal'),
    watch: t('statusWatch'),
    warning: t('statusWarning'),
    critical: t('statusCritical'),
  };
  pillEl.className = `status-pill ${g.status || 'normal'}`;
  pillEl.textContent = statusMap[g.status] || statusMap.normal;

  const pct = level !== null ? Math.min(100, Math.max(4, (level / N1_THRESHOLDS.record_2024_m) * 100)) : 0;
  barEl.style.width = `${pct.toFixed(1)}%`;

  if (g.updated_at) {
    const dt = new Date(g.updated_at);
    const timeStr = Number.isNaN(dt.getTime())
      ? g.updated_at
      : dt.toLocaleString(lang === 'en' ? 'en-GB' : 'th-TH', {
          dateStyle: 'short',
          timeStyle: 'short',
        });
    updatedEl.textContent = (lang === 'en' ? 'Updated: ' : 'อัปเดต: ') + timeStr;
  }

  if (g.source === 'local-fallback') {
    sourceEl.textContent =
      lang === 'en'
        ? 'Local preview mode — live ThaiWater feed activates automatically on Cloudflare Pages (/api/n1).'
        : 'โหมดทดสอบในเครื่อง — ข้อมูลจริงจาก ThaiWater จะทำงานอัตโนมัติเมื่อดีพลอยบน Cloudflare Pages (/api/n1)';
  } else {
    sourceEl.textContent =
      lang === 'en'
        ? `Peak 2024 reference: N.1 = ${N1_THRESHOLDS.record_2024_m.toFixed(2)} m · Source: ThaiWater`
        : `สถิติน้ำท่วมสูงสุดปี 2567: N.1 = ${N1_THRESHOLDS.record_2024_m.toFixed(2)} ม. · แหล่งข้อมูล: ThaiWater`;
  }
}

loadGauge();
window.addEventListener('langchange', () => renderGauge(latestGauge));
