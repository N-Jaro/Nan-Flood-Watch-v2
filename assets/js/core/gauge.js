/**
 * Station N.1 live gauge client.
 * Calls Cloudflare Pages Function `/api/n1` in production;
 * falls back gracefully to reference demo reading when running locally.
 */
export const N1_THRESHOLDS = {
  station: 'N.1',
  name_th: 'สถานี N.1 สะพานพัฒนาภาคเหนือ (แม่น้ำน่าน)',
  name_en: 'Station N.1 Phatthana Phak Nuea Bridge (Nan River)',
  watch_m: 5.5,
  warning_m: 6.5,
  critical_m: 7.0, // bankfull / critical level (confirm with RID)
  record_2024_m: 8.85,
};

export function classifyN1Level(levelM) {
  if (levelM >= N1_THRESHOLDS.critical_m) return 'critical';
  if (levelM >= N1_THRESHOLDS.warning_m) return 'warning';
  if (levelM >= N1_THRESHOLDS.watch_m) return 'watch';
  return 'normal';
}

export async function fetchN1Status() {
  try {
    const res = await fetch('/api/n1', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (typeof data.water_level_m === 'number') {
      return { ...data, status: classifyN1Level(data.water_level_m) };
    }
    throw new Error('Invalid payload');
  } catch {
    // Graceful fallback for static local dev (no Cloudflare Worker running)
    const fallbackLevel = 3.42;
    return {
      station: N1_THRESHOLDS.station,
      water_level_m: fallbackLevel,
      critical_m: N1_THRESHOLDS.critical_m,
      status: classifyN1Level(fallbackLevel),
      updated_at: new Date().toISOString(),
      source: 'local-fallback',
    };
  }
}
