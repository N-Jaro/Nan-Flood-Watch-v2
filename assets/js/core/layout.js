/**
 * Shared Header, Footer, and Notice Banner injector
 * Keeps all pages DRY with zero build step.
 */
import { getLang, toggleLang, t, applyDomI18n } from './i18n.js';

const NAV_ITEMS = [
  { id: 'home', href: 'index.html', key: 'navHome', soon: false },
  { id: 'marks', href: 'marks.html', key: 'navMarks', soon: false },
  { id: 'poles', href: 'poles.html', key: 'navPoles', soon: false },
  { id: 'risk', href: 'risk.html', key: 'navRisk', soon: false },
  { id: 'simulation', href: 'simulation.html', key: 'navSim', soon: false },
  { id: 'evac', href: 'evacuation.html', key: 'navEvac', soon: false },
  { id: 'about', href: 'about.html', key: 'navAbout', soon: false },
];

export function initLayout(activePage = 'home') {
  document.documentElement.lang = getLang();
  renderHeader(activePage);
  renderFooter();
  loadNoticeBanner();
  applyDomI18n();

  window.addEventListener('langchange', () => {
    renderHeader(activePage);
    renderFooter();
    loadNoticeBanner();
    applyDomI18n();
  });
}

function renderHeader(activePage) {
  const mount = document.getElementById('site-header');
  if (!mount) return;

  const lang = getLang();
  const navHtml = NAV_ITEMS.map((item) => {
    const cls = item.id === activePage ? 'active' : '';
    const badge = item.soon ? `<span class="nav-badge">${t('soon')}</span>` : '';
    const titleAttr = item.soon ? 'title="Planned in next phase"' : '';
    return `<li><a href="${item.href}" class="${cls}" ${titleAttr}>${t(item.key)}${badge}</a></li>`;
  }).join('');

  mount.className = 'site-header';
  mount.innerHTML = `
    <div class="container header-inner">
      <a class="brand" href="index.html">
        <img src="assets/images/logo.png" alt="Nan Flood Watch Logo" />
        <div>
          <span class="brand-title">${t('siteTitle')}</span>
          <span class="brand-sub">${t('siteSub')}</span>
        </div>
      </a>
      <ul class="nav-links" id="main-nav-links">${navHtml}</ul>
      <div class="header-actions">
        <button type="button" class="lang-toggle" id="btn-lang-toggle" aria-label="Switch language">
          ${lang === 'th' ? 'EN' : 'ไทย'}
        </button>
        <button type="button" class="nav-hamburger" id="btn-nav-menu" aria-label="Menu">☰</button>
      </div>
    </div>
  `;

  document.getElementById('btn-lang-toggle')?.addEventListener('click', toggleLang);
  document.getElementById('btn-nav-menu')?.addEventListener('click', () => {
    document.getElementById('main-nav-links')?.classList.toggle('open');
  });
}

function renderFooter() {
  const mount = document.getElementById('site-footer');
  if (!mount) return;

  mount.className = 'site-footer';
  mount.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div>
          <strong>${t('footerTitle')}</strong>
          <div style="font-size:0.82rem;color:#94a3b8;margin-top:4px;">
            ${t('footerSub')}
          </div>
        </div>
        <div class="partner-logos">
          <a href="https://www.nrct.go.th/" target="_blank" rel="noopener" aria-label="NRCT">
            <img src="assets/images/worchor-logo.png" alt="NRCT" />
          </a>
          <a href="https://www.chula.ac.th/" target="_blank" rel="noopener" aria-label="Chulalongkorn University">
            <img src="assets/images/cu-logo.png" alt="Chulalongkorn University" />
          </a>
          <a href="https://www.kku.ac.th/" target="_blank" rel="noopener" aria-label="Khon Kaen University">
            <img src="assets/images/kku-logo.png" alt="Khon Kaen University" />
          </a>
        </div>
      </div>
      <div class="footer-copy">${t('footerCopy')}</div>
    </div>
  `;
}

async function loadNoticeBanner() {
  const mount = document.getElementById('notice-mount');
  if (!mount) return;
  try {
    let data = null;
    try {
      const liveRes = await fetch('/api/notice', { headers: { Accept: 'application/json' } });
      if (liveRes.ok) {
        const liveData = await liveRes.json();
        if (liveData?.configured) data = liveData;
      }
    } catch {
      // Fall back to local static notice.json
    }

    if (!data) {
      const res = await fetch('assets/data/notice.json', { cache: 'no-cache' });
      if (!res.ok) return;
      data = await res.json();
    }

    if (!data.active) {
      mount.innerHTML = '';
      return;
    }
    const lang = getLang();
    const copy = data[lang] || data.th;
    const cls = data.level === 'warn' ? 'notice-banner warn' : 'notice-banner';
    mount.innerHTML = `
      <div class="${cls}" role="status">
        <span style="font-size:1.15rem;">${data.level === 'warn' ? '🚨' : 'ℹ️'}</span>
        <div>
          <strong>${copy.title}</strong>
          <span>${copy.message}</span>
        </div>
      </div>
    `;
  } catch {
    // Non-critical if notice file missing
  }
}
