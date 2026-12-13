/**
 * Cloudflare Worker Endpoint: GET /api/evacuation
 * Reads live published Google Sheet CSVs (SHELTERS_CSV_URL & ROADS_CSV_URL),
 * converts them to GeoJSON on the fly, and caches at Cloudflare edge for 60s.
 * Falls back cleanly ({ configured: false }) when env vars are not set.
 */

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseCsvText(raw) {
  const clean = String(raw || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (vals[i] ?? '').trim();
    });
    return obj;
  });
}

function isRowActive(val) {
  if (val === undefined || val === '') return true;
  const v = String(val).trim().toLowerCase();
  return !['false', '0', 'no', 'off', 'inactive'].includes(v);
}

async function fetchCsv(url) {
  if (!url) return [];
  const res = await fetch(url, {
    headers: { Accept: 'text/csv,text/plain,*/*' },
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!res.ok) throw new Error(`Sheet HTTP ${res.status}`);
  return parseCsvText(await res.text());
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const sheltersUrl = env?.SHELTERS_CSV_URL;
  const roadsUrl = env?.ROADS_CSV_URL;

  if (!sheltersUrl && !roadsUrl) {
    return new Response(JSON.stringify({ configured: false }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  const cache = caches.default;
  const cacheKey = new Request(request.url, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    const [shelterRows, roadRows] = await Promise.all([
      fetchCsv(sheltersUrl),
      fetchCsv(roadsUrl),
    ]);

    const features = [];

    for (const row of shelterRows) {
      if (!isRowActive(row.active)) continue;
      const lat = Number(row.lat);
      const lng = Number(row.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          layer: row.type === 'hospital' ? 'hospital' : 'shelter',
          id: row.id || `SH_${features.length + 1}`,
          type: row.type || 'shelter',
          name_th: row.name_th || row.name || '',
          name_en: row.name_en || row.name_th || '',
          tambon: row.tambon || '',
          status: (row.status || 'standby').toLowerCase(),
          capacity: Number(row.capacity) || 0,
          occupancy: Number(row.occupancy) || 0,
          phone: row.phone || '',
          facilities: row.facilities
            ? row.facilities.split('|').map((s) => s.trim()).filter(Boolean)
            : [],
          notes: row.notes || '',
        },
      });
    }

    for (const row of roadRows) {
      if (!isRowActive(row.active)) continue;
      const lat = Number(row.lat);
      const lng = Number(row.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          layer: 'road_hazard',
          id: row.id || `RD_${features.length + 1}`,
          name_th: row.name_th || row.name || '',
          name_en: row.name_en || row.name_th || '',
          severity: (row.severity || 'caution').toLowerCase(),
          n1_cut_m: Number(row.n1_cut_m) || null,
          detour_th: row.detour_th || '',
          detour_en: row.detour_en || row.detour_th || '',
        },
      });
    }

    const payload = {
      type: 'FeatureCollection',
      configured: true,
      metadata: {
        sample: false,
        source: 'google-sheets-live',
        updated_at: new Date().toISOString(),
      },
      features,
    };

    const response = new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        'Access-Control-Allow-Origin': '*',
      },
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    return new Response(
      JSON.stringify({ configured: false, error: String(err?.message || err) }),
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
