# Nan Flood Watch v2 (ระบบเตือนภัยและข้อมูลน้ำท่วมเขตเมือง จังหวัดน่าน)

Pure Static HTML + Modular ES JavaScript + Cloudflare Pages Functions. Zero build step, zero database, `$0/month` hosting.

## Local Development

Serve locally over HTTP (required for `fetch()` to load GeoJSON/JSON):

```powershell
python -m http.server 8080
# or
npx http-server . -p 8080
```

Open `http://localhost:8080/`.

## Updating Flood Marks Data

Export CSV from Epicollect5 / GIS into `assets/data/`, then run:

```powershell
node scripts/prepare_marks.mjs assets/data/nan_flood_mark_updated.csv assets/data/flood_marks_2024.geojson 2024-08
```

## Updating Emergency / Data Validity Notice

Edit `assets/data/notice.json` directly (even via GitHub web UI) and commit — Cloudflare Pages redeploys automatically in ~30 seconds.

## Live Station N.1 API Proxy

`functions/api/n1.js` runs automatically on Cloudflare Pages at `/api/n1` and proxies + caches Station N.1 readings (with graceful fallback when running purely locally).
