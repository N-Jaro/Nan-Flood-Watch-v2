/**
 * Minimal TH / EN i18n helper (persisted in localStorage)
 */
const STORAGE_KEY = 'nan_flood_lang';

const DICT = {
  th: {
    siteTitle: 'ระบบเตือนภัยน้ำท่วมเมืองน่าน',
    siteSub: 'Nan Urban Flood Warning & Information',
    navHome: 'หน้าหลัก',
    navMarks: 'เครื่องหมายระดับน้ำ',
    navPoles: 'หลักระดับน้ำ',
    navRisk: 'แผนที่เสี่ยงภัย',
    navSim: 'จำลองพายุวิภา',
    navEvac: 'เส้นทางอพยพ',
    navAbout: 'เกี่ยวกับโครงการ',
    soon: 'เร็วๆ นี้',
    footerTitle: 'ความร่วมมือด้านข้อมูลและวิจัย',
    footerSub: 'สถานีวัดน้ำ N.1 (สะพานพัฒนาภาคเหนือ) · เมืองน่าน',
    footerCopy: 'โครงการระบบข้อมูลและเฝ้าระวังน้ำท่วมเขตเมือง จังหวัดน่าน (Nan Flood Watch v2)',
    statusNormal: 'ปกติ',
    statusWatch: 'เฝ้าระวัง',
    statusWarning: 'เตือนภัย',
    statusCritical: 'วิกฤต (ล้นตลิ่ง)',
    btnPhoto: 'ดูการ์ด / รูปภาพ',
    btnDirections: 'นำทาง',
    btnShare: 'คัดลอกลิงก์',
    copied: 'คัดลอกลิงก์แล้ว!',
    allAreas: 'ทุกพื้นที่ (ทั้งหมด)',
    allCommunities: 'ทุกชุมชน / หมู่บ้าน',
  },
  en: {
    siteTitle: 'Nan Urban Flood Watch',
    siteSub: 'Flood Warning & Risk Information System',
    navHome: 'Home',
    navMarks: 'Flood Marks',
    navPoles: 'Flood Poles',
    navRisk: 'Hazard Maps',
    navSim: 'Wipha Sim',
    navEvac: 'Evacuation',
    navAbout: 'About',
    soon: 'Soon',
    footerTitle: 'Research & Institutional Partners',
    footerSub: 'Station N.1 (Phatthana Phak Nuea Bridge) · Mueang Nan',
    footerCopy: 'Nan Urban Flood Warning & Risk Information System (Nan Flood Watch v2)',
    statusNormal: 'Normal',
    statusWatch: 'Watch',
    statusWarning: 'Warning',
    statusCritical: 'Critical (Overbank)',
    btnPhoto: 'Card / Photo',
    btnDirections: 'Directions',
    btnShare: 'Copy Link',
    copied: 'Link copied!',
    allAreas: 'All Administrative Areas',
    allCommunities: 'All Communities',
  },
};

export function getLang() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'en' ? 'en' : 'th';
}

export function setLang(lang) {
  localStorage.setItem(STORAGE_KEY, lang === 'en' ? 'en' : 'th');
  document.documentElement.lang = getLang();
  window.dispatchEvent(new CustomEvent('langchange', { detail: { lang: getLang() } }));
}

export function toggleLang() {
  setLang(getLang() === 'th' ? 'en' : 'th');
}

export function t(key) {
  const lang = getLang();
  return (DICT[lang] && DICT[lang][key]) || DICT.th[key] || key;
}

export function applyDomI18n(root = document) {
  const lang = getLang();
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-th][data-en]').forEach((el) => {
    el.textContent = lang === 'en' ? el.getAttribute('data-en') : el.getAttribute('data-th');
  });
}
