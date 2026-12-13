# Nan Flood Watch v2 — Agent & Team Handoff

**Last updated:** 2026-12-13  
**Workspace path:** `h:\projects\Nan-Flood-Watch-v2`  
**Reference v1 repo (untouched):** `h:\projects\Nan-Flood-Risk-info` (`origin`: `N-Jaro/Nan-Flood-Risk-info`, `upstream`: `k01058806-lab/Nan-Flood-Risk-info`)

---

## 1. Project Concept & Goal

Build a public urban flood warning and risk information portal for **Mueang Nan** inspired by Chiang Mai University's **CMFlood** (`https://watercenter.scmc.cmu.ac.th/cmflood/`), while fixing CMFlood's technical weaknesses and preserving Nan v1's advanced analytical features.

**Core idea:** Tie every flood-prone spot in Mueang Nan to a single reference river gauge — **Station N.1 (สะพานพัฒนาภาคเหนือ, Nan River)** — so residents can translate an official N.1 level/forecast into *"how deep will water be on my street?"*

---

## 2. Locked-In Architecture & Sustainability Decisions

The team explicitly chose **Option 1 — Pure Static HTML + Modular ES JavaScript** for maximum long-term sustainability ($0/month, zero framework rot, zero server patching, survives flood traffic spikes):

| Layer | Decision | Notes |
| --- | --- | --- |
| **Frontend** | Pure Static HTML + CSS + ES Modules (`<script type="module">`) | **Zero `npm` / zero build step.** Shared header/footer/notice injected by `assets/js/core/layout.js`. |
| **Hosting** | **Cloudflare Pages** (Free Tier) | Unlimited bandwidth, auto-deploy on `git push`, free HTTPS. Root output dir = `.`, build command = empty. |
| **Live Gauge API** | **Cloudflare Pages Function** (`functions/api/n1.js`) | Single 50-line proxy caching ThaiWater/RID Station N.1 readings (5 min TTL). No database, no server. |
| **Data Storage** | Static **GeoJSON / JSON / CSV** in `assets/data/` | Updated by running `scripts/prepare_marks.mjs` or editing `notice.json` in GitHub web UI. |
| **Large Media** | **Cloudflare R2** (planned for photos/videos/ZIPs) | Keep Git repo lean; do NOT commit 80+ MB of raw videos/PNGs/photos into v2 Git history. |
| **Mapping** | Leaflet 1.9.4 + `Leaflet.markercluster` | Use HTTPS ToS-compliant basemaps (CARTO, OSM, Esri). **Never** use raw `mt0-3.google.com` tiles. |
| **i18n** | Bilingual **TH / EN** (`assets/js/core/i18n.js`) | Persisted in `localStorage` (`nan_flood_lang`). Uses `data-th` / `data-en` and `data-i18n` attributes. |

---

## 3. Current State (What Is Already Built)

### Completed: Phase 1 (Core Shell + Live N.1 Home) & Phase 2 (Flood Marks Module)

```text
h:\projects\Nan-Flood-Watch-v2\
├── .agents/AGENTS.md               # Workspace rules for Antigravity
├── HANDOFF.md                      # This document
├── README.md                       # Dev & data-update instructions
├── index.html                      # Phase 1: Home hub + Live N.1 status widget + 4-step explainer
├── marks.html                      # Phase 2: Dedicated Flood Marks map + table + JPG certificate modal
├── functions/
│   └── api/
│       └── n1.js                   # Cloudflare Pages Function proxying ThaiWater Station N.1
├── scripts/
│   └── prepare_marks.mjs           # Zero-dep Node script: raw Epicollect CSV -> clean GeoJSON
└── assets/
    ├── css/style.css               # Civic Authority responsive design system
    ├── favicon_io/*                # Copied from v1
    ├── images/                     # logo.png, cu-logo.png, kku-logo.png, worchor-logo.png
    ├── data/
    │   ├── notice.json             # Editable emergency / data-validity banner (TH/EN)
    │   ├── nan_flood_mark_updated.csv      # Raw 1,185-row Epicollect5 export from v1
    │   └── flood_marks_2024.geojson        # Standardized 1,185-feature GeoJSON (generated)
    └── js/
        ├── core/
        │   ├── i18n.js             # TH/EN dictionary & DOM translator
        │   ├── layout.js           # Shared header, mobile drawer, notice banner, partner footer
        │   ├── gauge.js            # Station N.1 client (/api/n1 + local fallback) & thresholds
        │   └── map-core.js         # NAN_CENTER, 5 depth classes, CARTO/OSM/Esri basemaps
        └── pages/
            ├── home.js             # Live N.1 widget rendering & status classification
            └── marks.js            # Clustered Leaflet map, 5 depth chips, area/community/search
                                    # filters, KPI strip, sortable paginated table, filtered CSV
                                    # export, deep links (?code=NAN24_0001), html2canvas JPG card
```

### Verification Done So Far
- All 8 `.js` / `.mjs` files passed `node --check` with zero syntax errors.
- Local HTTP server verified `200 OK` on `index.html`, `marks.html`, `style.css`, `notice.json`, `flood_marks_2024.geojson` (1,185 features), `home.js`, `marks.js`, and `logo.png`.
- **Interactive Chrome visual QA (Desktop 1280×800 & Mobile 390×844) PASSED:**
  - Verified layout, mobile drawer, TH/EN toggle, filtering, deep links (`?code=NAN24_0001`), and `html2canvas` JPG export with Epicollect5 field photos (`access-control-allow-origin: *`, 0 CORS/console errors).
  - Fixed QA findings: switched default basemap from watermarked CARTO to OpenStreetMap (+ Esri Streets/Satellite), fixed mobile popup/legend overlap and modal button wrap, closed TH→EN i18n gaps (legend, open popup, footer, cert modal), added `Escape` modal close, and fixed duplicate `<h1>` on `index.html`.
- **Not yet done:**
  - No git commit made yet (`git init -b main` was run; files are currently untracked).

---

## 4. Remaining Implementation Roadmap (Next Phases)

### Immediate Polish (Before/During Phase 3)
- [x] Visually test `index.html` and `marks.html` on `http://localhost:8092`.
- [x] Verify `html2canvas` JPG export with Epicollect5 photo URLs (passed: Epicollect5 sends `access-control-allow-origin: *`; note `x-ratelimit-limit: 10`, still worth R2 mirror later under high traffic).
- [ ] Make initial git commit on `main` and connect to a new GitHub repo + Cloudflare Pages.
- [ ] Confirm exact **Station N.1** ThaiWater `tele_station_oldcode` & official Watch / Warning / Critical thresholds (`assets/js/core/gauge.js` & `functions/api/n1.js`).
- [ ] Add observed 2024 flood-extent polygon overlay toggle (GeoJSON/KML) and peak hydrograph link to `marks.html` once team provides the polygon.

### Phase 3: Flood Poles Module (`poles.html` + `assets/js/pages/poles.js`) — COMPLETED (Sample Dataset)
- [x] Update `NAV_ITEMS` in `assets/js/core/layout.js` and Home card in `index.html` to link to `poles.html`.
- [x] Schema (`assets/data/flood_poles.geojson`): `pole_id` (`E01`–`E06`, `W01`–`W06`), `pole_name`, `bank` (`east`/`west`), `lat`, `lng`, `base_level_msl`, `max_flood_level_msl`, `n1_threshold_m`, `photos[]` (12 sample poles ready to swap with real survey data).
- [x] Features: left explainer + SVG diagram, right Leaflet map grouped by river bank with custom pole badges, full-width searchable/sortable table, detail/photo modal with simulated water-level SVG, Google Maps directions, deep link (`?pole=E01`).
- [x] **Upgrade over CMFlood:** Live/slider N.1 what-if depth calculation per pole (*"Expected depth at N.1 = X.XX m"*), verified in Chrome (desktop & mobile).

### Phase 4: Interactive Hazard Maps, "My Location" Lookup & v1 Migration (`risk.html`, `analysis.html`, `damage.html`, `simulation.html`)
Existing assets available in `h:\projects\Nan-Flood-Risk-info\assets\`:
- Scenario overlays: `images/N1_H010_T1.png` … `N1_H150_T40.png`
- Probability & return period maps: `images/Prob_030m.png` … `Prob_500m.png`, `images/TR_010y.png` … `TR_500y.png`
- Validation & video: `data/Flood_mark_Obs-Sim.csv`, `video/Sim_Flood_Nan_All.mp4` (16 MB — host on R2, not Git)
- Buildings: `data/Nan_Building.geojson` (8.17 MB) & `data/Nan_Building_Damage.geojson` (8.87 MB) — **optimize** (simplify via Mapshaper/TopoJSON or convert to FlatGeobuf/PMTiles) before porting so mobile loads fast.

Features built in Phase 4 (`risk.html` + `assets/js/pages/risk.js`):
- [x] Unified **N.1 Overbank Scenario Slider** (`+0.10 m` to `+1.50 m` / `N.1 = 7.10–8.50 m`, 20-hr duration) + **Return Period (`10y–500y`)** + **Depth Probability (`0.3m–5.0m`)** tabs with opacity control and live legend (19 v1 model rasters copied to `assets/images/hazard/`).
- [x] **"Check My Location" tool** (click map or GPS) returning nearest 3 surveyed 2024 flood marks, nearest reference pole + expected depth at selected N.1 level, and deep links to `marks.html` / `poles.html`.
- [x] **Open Data & Hazard Raster Download Center** (GeoJSON, CSV, and model PNG downloads).
- [x] **Typhoon Wipha 2025 Simulation (`simulation.html` + `assets/js/pages/simulation.js`):** 3-tab module with interactive timeline video player (`Sim_Flood_Nan_All.mp4`, 23–24 Jul 2025), modeled max flood map (`Sim_Flood_Nan_All_Max.png` + 46 clickable validation points), and Chart.js Obs-vs-Sim scatter validation (`Flood_mark_Obs-Sim.csv`).
- [ ] *(Optional later)* Host full 49-file duration matrix (`T1`–`T40`), move 16 MB simulation video to Cloudflare R2 if repo size grows, and add simplified building damage layer (`Nan_Building_Damage.geojson`).

### Phase 5: Evacuation & Shelters (`evacuation.html`) + Governance (`about.html`) — COMPLETED (Officer Templates Ready)
- [x] Officer data schemas & ready-to-fill CSV templates (`docs/DATA_COLLECTION_SCHEMA.md`, `assets/data/templates/shelters_template.csv`, `road_hazards_template.csv`, `flood_poles_template.csv`) + zero-dep converter (`scripts/prepare_evacuation.mjs`).
- [x] Interactive layers (`evacuation.html` + `assets/js/pages/evacuation.js`): shelters (capacity, contact, status), hospitals, flood-cut road danger points + detours, 1-tap emergency hotlines (`1784`, `1669`, `191`, Nan Municipality).
- [x] **"Nearest Shelter" lookup** from user GPS/map click + Google Maps turn-by-turn handoff.
- [x] Consolidated `about.html` (methodology, dataset freshness registry, officer CSV template downloads).
- [x] **Homepage Overview Upgrade (`index.html` + `home.js`):** Upgraded from module launcher to resident-first situational dashboard (actionable N.1 headroom + 4-tier bar + tier advice, instant "Check My Community" lookup wired to `marks.html?community=...`, 1-tap emergency & shelter bar, 2024 stacked depth distribution + Top 6 deepest communities horizontal bar chart, compact 5-tool strip).

---

## 5. Quick Commands for Next Session

**Start local dev server (required for `fetch()`):**
```powershell
npx http-server h:\projects\Nan-Flood-Watch-v2 -p 8092 -c-1
```
Open: `http://localhost:8092/index.html` and `http://localhost:8092/marks.html`.

**Regenerate Flood Marks GeoJSON after a new CSV export:**
```powershell
cd h:\projects\Nan-Flood-Watch-v2
node scripts/prepare_marks.mjs assets/data/nan_flood_mark_updated.csv assets/data/flood_marks_2024.geojson 2024-08
```

**Suggested first prompt when opening a new Antigravity window in `h:\projects\Nan-Flood-Watch-v2`:**
> "Read `HANDOFF.md` and `.agents/AGENTS.md`, then let's review Phase 1–2 and start Phase 3 (or Phase 4)."
