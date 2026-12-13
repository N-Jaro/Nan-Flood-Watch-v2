# Nan Flood Watch v2 — Officer Data Collection Guide & Schemas
# คู่มือโครงสร้างข้อมูลสำหรับการจัดเก็บโดยเจ้าหน้าที่ (Phase 3 & Phase 5)

All CSV templates live in `assets/data/templates/` (UTF-8 encoded — open cleanly in Excel or Google Sheets).  
Fill in rows, save as `.csv`, and run the converter scripts to update the live portal with zero code changes.

---

## 1. Shelters & Hospitals (`shelters_template.csv`)
Used by: `evacuation.html` (map pins, Nearest Shelter lookup, 1-tap phone & Google Maps).

| Column | Required | Type / Values | Example | Notes |
| --- | --- | --- | --- | --- |
| `id` | Yes | String (unique) | `SH01`, `HP01` | Prefix `SH` for shelter, `HP` for hospital |
| `type` | Yes | `shelter` \| `hospital` \| `command` | `shelter` | Controls map icon & filter |
| `name_th` | Yes | String | `โรงเรียนสตรีศรีน่าน` | Official Thai name |
| `name_en` | No | String | `Satri Si Nan School` | English name (falls back to Thai if blank) |
| `tambon` | Yes | String | `เทศบาลเมืองน่าน` | Sub-district / Municipality |
| `lat` | Yes | Decimal degrees (WGS84) | `18.7848` | Google Maps latitude |
| `lng` | Yes | Decimal degrees (WGS84) | `100.7705` | Google Maps longitude |
| `status` | Yes | `open` \| `standby` \| `full` \| `closed` | `standby` | Live operational status |
| `capacity` | No | Integer (people) | `300` | Max capacity |
| `occupancy` | No | Integer (people) | `0` | Current evacuees (optional) |
| `phone` | No | String | `054-710-xxx` | Direct contact phone (enables 1-tap call) |
| `facilities` | No | Pipe-separated tags | `food\|medical\|wheelchair\|pets` | Supported: `food`, `water`, `medical`, `wheelchair`, `pets`, `parking`, `power` |
| `notes` | No | String | `พื้นที่สูง น้ำไม่ท่วมปี 2567` | Free-text note for residents |

---

## 2. Flood-Cut Roads & Danger Points (`road_hazards_template.csv`)
Used by: `evacuation.html` (warning pins showing roads impassable during floods).

| Column | Required | Type / Values | Example | Notes |
| --- | --- | --- | --- | --- |
| `id` | Yes | String (unique) | `RD01` | Unique hazard ID |
| `name_th` | Yes | String | `ถนนสุมนเทวราช หน้าวัดภูมินทร์` | Road / junction name |
| `name_en` | No | String | `Sumon Thewarat Rd (Wat Phumin)` | English name |
| `severity` | Yes | `impassable` \| `high_vehicle_only` \| `caution` | `impassable` | `impassable` = small cars cannot pass |
| `n1_cut_m` | No | Decimal (m at N.1) | `7.10` | Station N.1 level where road becomes flood-cut |
| `lat` | Yes | Decimal degrees (WGS84) | `18.7812` | Latitude |
| `lng` | Yes | Decimal degrees (WGS84) | `100.7728` | Longitude |
| `detour_th` | No | String | `เลี่ยงใช้ถนนมหายศ` | Recommended detour |
| `detour_en` | No | String | `Detour via Mahayot Rd` | English detour |

---

## 3. Flood Warning Poles (`flood_poles_template.csv`)
Used by: `poles.html` (map badges, N.1 What-If depth calculator, directory table).

| Column | Required | Type / Values | Example | Notes |
| --- | --- | --- | --- | --- |
| `pole_id` | Yes | String (unique) | `E01`, `W01` | `E` = East bank, `W` = West bank |
| `pole_name` | Yes | String | `เชิงสะพานพัฒนาภาคเหนือ (ฝั่งตะวันออก)` | Thai location name |
| `pole_name_en` | No | String | `Phatthana Phak Nuea Bridge (East)` | English location name |
| `bank` | Yes | `east` \| `west` | `east` | River bank grouping |
| `tambon` | Yes | String | `ต.ภูเพียง` | Sub-district / Municipality |
| `community` | Yes | String | `บ้านท่าน้าว` | Community / village |
| `lat` | Yes | Decimal degrees (WGS84) | `18.7862` | Latitude |
| `lng` | Yes | Decimal degrees (WGS84) | `100.7775` | Longitude |
| `base_level_msl` | Yes | Decimal (m MSL) | `198.85` | Ground elevation at pole base |
| `max_flood_level_msl` | No | Decimal (m MSL) | `201.30` | Recorded 2024 peak water level |
| `n1_threshold_m` | Yes | Decimal (m at N.1) | `6.40` | Station N.1 level when water reaches pole base |
| `photo_url` | No | HTTPS URL | `https://...` | Field photo of the pole (optional) |

---

## 4. Converting Filled CSVs to Live GeoJSON

```powershell
# Convert filled shelters + road hazards CSVs into assets/data/evacuation_data.geojson
node scripts/prepare_evacuation.mjs assets/data/templates/shelters_template.csv assets/data/templates/road_hazards_template.csv assets/data/evacuation_data.geojson
```
