# Workspace Rules — Nan Flood Watch v2

## 1. Cold-Start Context
- Always read `HANDOFF.md` at the repo root before planning or editing features to understand completed phases, data schemas, and v1 reference assets (`h:\projects\Nan-Flood-Risk-info`).

## 2. Architecture Constraints (Option 1 — Pure Static + Modular JS)
- Keep **zero build step** and **zero backend/database**.
- Use native ES modules (`<script type="module">`) split cleanly into `assets/js/core/` (shared) and `assets/js/pages/` (per-page).
- Never duplicate header, footer, or notice-banner HTML across pages — always call `initLayout('<pageId>')` from `assets/js/core/layout.js`.
- Support bilingual **TH / EN** via `data-th` / `data-en` and `assets/js/core/i18n.js`.
- Only use HTTPS, ToS-compliant basemaps (CARTO, OSM, Esri, GISTDA). Never use raw `mt0-3.google.com` tile URLs.
- Keep heavy binary media (videos, large ZIPs, bulk photos) out of Git history (use Cloudflare R2 in production).

## 3. Local Testing Requirement
- Always serve this site over a local HTTP server (never `file://`), because `fetch()` loads local `.json` / `.geojson` files:
  ```powershell
  npx http-server . -p 8092 -c-1
  ```
