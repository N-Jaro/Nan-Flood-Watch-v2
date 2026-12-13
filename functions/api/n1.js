/**
 * Cloudflare Pages Function: GET /api/n1
 * Proxies & caches live water level for Station N.1 (Nan River) from ThaiWater API.
 * Zero server maintenance; runs on Cloudflare free tier (100k req/day).
 *
 * Update THAIWATER_STATION_CODE once exact station code is confirmed by the team.
 */
const THAIWATER_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/waterlevel_load';

export async function onRequestGet(context) {
  const cache = caches.default;
  const cacheKey = new Request(context.request.url, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    const upstream = await fetch(THAIWATER_URL, {
      headers: { Accept: 'application/json', 'User-Agent': 'NanFloodWatch/2.0' },
    });
    if (!upstream.ok) throw new Error(`Upstream HTTP ${upstream.status}`);
    const json = await upstream.json();
    const rows = Array.isArray(json?.data) ? json.data : [];

    // Locate Nan N.1 station (RID code N.1 / สะพานพัฒนาภาคเหนือ)
    const match = rows.find((r) => {
      const code = String(r?.station?.tele_station_oldcode || '').toUpperCase();
      const name = String(r?.station?.tele_station_name?.th || '');
      return code === 'N.1' || name.includes('สะพานพัฒนาภาคเหนือ');
    });

    const level = match ? Number.parseFloat(match.waterlevel_msl ?? match.waterlevel_m) : null;
    const payload = {
      station: 'N.1',
      water_level_m: Number.isFinite(level) ? level : null,
      critical_m: 7.0,
      updated_at: match?.waterlevel_datetime || new Date().toISOString(),
      source: match ? 'thaiwater-live' : 'station-not-found',
    };

    const response = new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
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
        error: String(err?.message || err),
        source: 'error',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
}
