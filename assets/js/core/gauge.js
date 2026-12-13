/**
 * Station N.1 live gauge client.
 * 1) Tries Cloudflare Worker `/api/n1` (cached 10 min at edge)
 * 2) Falls back to direct browser fetch of ThaiWater public API (uses resident's IP if edge is rate-limited)
 * 3) Falls back gracefully to reference demo reading when offline / local dev.
 */
const THAIWATER_PUBLIC_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/waterlevel_load';
const N1_ZERO_MSL = 192.2;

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

function parseThaiWaterN1(json) {
  const rows =
    (Array.isArray(json?.waterlevel_data?.data) && json.waterlevel_data.data) ||
    (Array.isArray(json?.data) && json.data) ||
    [];

  const match = rows.find((r) => {
    const st = r?.station || r || {};
    const code = String(st.tele_station_oldcode || st.old_code || '').trim().toUpperCase();
    const nameTh = String(st.tele_station_name?.th || st.station_name?.th || '');
    return code === 'N.1' || nameTh.includes('สะพานพัฒนาภาคเหนือ');
  });

  if (!match) return null;

  const rawM = Number.parseFloat(match.waterlevel_m);
  const rawMsl = Number.parseFloat(match.waterlevel_msl);
  const groundMsl = Number.parseFloat(match?.station?.ground_level);

  let gaugeM = null;
  if (Number.isFinite(rawM) && rawM >= 0 && rawM < 30) {
    gaugeM = rawM;
  } else if (Number.isFinite(rawMsl)) {
    const datum = Number.isFinite(groundMsl) && groundMsl > 100 ? groundMsl : N1_ZERO_MSL;
    gaugeM = Number((rawMsl - datum).toFixed(2));
  }

  if (!Number.isFinite(gaugeM)) return null;

  return {
    station: N1_THRESHOLDS.station,
    water_level_m: gaugeM,
    critical_m: N1_THRESHOLDS.critical_m,
    status: classifyN1Level(gaugeM),
    updated_at: match.waterlevel_datetime || new Date().toISOString(),
    source: 'thaiwater-live',
  };
}

export async function fetchN1Status() {
  // 1. Try Cloudflare Worker endpoint
  try {
    const res = await fetch('/api/n1', { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.water_level_m === 'number') {
        return { ...data, status: classifyN1Level(data.water_level_m) };
      }
    }
  } catch {
    // Fall through to direct browser fetch
  }

  // 2. Direct browser fallback (avoids datacenter IP rate-limits)
  try {
    const res = await fetch(THAIWATER_PUBLIC_URL, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const json = await res.json();
      const parsed = parseThaiWaterN1(json);
      if (parsed) return parsed;
    }
  } catch {
    // Fall through to local demo fallback
  }

  // 3. Offline / static fallback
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
