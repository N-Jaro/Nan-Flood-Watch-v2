/**
 * Cloudflare Worker Endpoint: GET /api/notice
 * Reads a 1-row published Google Sheet CSV (NOTICE_CSV_URL) so officers can
 * publish emergency flood announcements in real-time (60s edge cache).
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

export async function onRequestGet(context) {
  const { env, request } = context;
  const noticeUrl = env?.NOTICE_CSV_URL;

  if (!noticeUrl) {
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
    const res = await fetch(noticeUrl, {
      headers: { Accept: 'text/csv,text/plain,*/*' },
      cf: { cacheTtl: 60, cacheEverything: true },
    });
    if (!res.ok) throw new Error(`Notice sheet HTTP ${res.status}`);

    const raw = (await res.text()).replace(/^\uFEFF/, '');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return new Response(JSON.stringify({ configured: true, active: false }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' },
      });
    }

    const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const vals = splitCsvLine(lines[1]);
    const row = {};
    headers.forEach((h, i) => {
      row[h] = (vals[i] ?? '').trim();
    });

    const activeStr = String(row.active || '').toLowerCase();
    const active = ['true', '1', 'yes', 'on'].includes(activeStr);
    const payload = {
      configured: true,
      active,
      level: row.level === 'warn' ? 'warn' : 'info',
      th: { title: row.title_th || '', message: row.message_th || '' },
      en: { title: row.title_en || row.title_th || '', message: row.message_en || row.message_th || '' },
      source: 'google-sheets-live',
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
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
}
