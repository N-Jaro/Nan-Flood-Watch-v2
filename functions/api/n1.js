/**
 * Cloudflare Worker / Pages Function: GET /api/n1
 * Proxies & caches live water level for Station N.1 (Nan River) from ThaiWater API.
 * Uses Cloudflare edge fetch caching (10 min TTL) to prevent upstream 429 rate-limits.
 */
const THAIWATER_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/waterlevel_load';

// Station N.1 zero-gauge datum (confirmed from v1 elevation table: elev - n1 = 192.20 m MSL)
const N1_ZERO_MSL = 192.2;

function extractN1Reading(json) {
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

  const bankMsl = Number.parseFloat(match?.station?.min_bank);
  const datum = Number.isFinite(groundMsl) && groundMsl > 100 ? groundMsl : N1_ZERO_MSL;
  const criticalM =
    Number.isFinite(bankMsl) && bankMsl > 100
      ? Number((bankMsl - datum).toFixed(2))
      : 7.0;

  return {
    station: 'N.1',
    water_level_m: gaugeM,
    water_level_msl: Number.isFinite(rawMsl) ? rawMsl : null,
    critical_m: criticalM,
    updated_at: match.waterlevel_datetime || new Date().toISOString(),
    source: 'thaiwater-live',
  };
}

export async function onRequestGet(context) {
  const cache = caches.default;
  const cacheKey = new Request(context.request.url, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    const upstream = await fetch(THAIWATER_URL, {
      headers: {
        Accept: 'application/json',
        Referer: 'https://www.thaiwater.net/',
        Origin: 'https://www.thaiwater.net',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      cf: { cacheTtl: 600, cacheEverything: true },
    });

    if (!upstream.ok) {
      throw new Error(`Upstream HTTP ${upstream.status}`);
    }

    const json = await upstream.json();
    const reading = extractN1Reading(json);
    const payload = reading || {
      station: 'N.1',
      water_level_m: null,
      critical_m: 7.0,
      updated_at: new Date().toISOString(),
      source: 'station-not-found',
    };

    const response = new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=600',
        'Access-Control-Allow-Origin': '*',
      },
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    return new Response(
      JSON.stringify({
        station: 'N.1',
        water_level_m: null,
        critical_m: 7.0,
        error: String(err?.message || err),
        source: 'error',
      }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}
