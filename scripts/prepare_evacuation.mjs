#!/usr/bin/env node
/**
 * Zero-dependency CSV -> GeoJSON converter for Phase 5 Evacuation & Shelters.
 * Usage:
 *   node scripts/prepare_evacuation.mjs <shelters.csv> <road_hazards.csv> <out.geojson> [--sample]
 */
import fs from 'node:fs';

const [, , sheltersCsv, roadsCsv, outPath, flag] = process.argv;
if (!sheltersCsv || !roadsCsv || !outPath) {
  console.error('Usage: node scripts/prepare_evacuation.mjs <shelters.csv> <road_hazards.csv> <out.geojson> [--sample]');
  process.exit(1);
}

function parseCsv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h.trim()] = (vals[i] ?? '').trim();
    });
    return obj;
  });
}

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

const features = [];

for (const row of parseCsv(sheltersCsv)) {
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng, lat] },
    properties: {
      layer: row.type === 'hospital' ? 'hospital' : 'shelter',
      id: row.id,
      type: row.type || 'shelter',
      name_th: row.name_th,
      name_en: row.name_en || row.name_th,
      tambon: row.tambon || '',
      status: row.status || 'standby',
      capacity: Number(row.capacity) || 0,
      occupancy: Number(row.occupancy) || 0,
      phone: row.phone || '',
      facilities: row.facilities ? row.facilities.split('|').map((s) => s.trim()).filter(Boolean) : [],
      notes: row.notes || '',
    },
  });
}

for (const row of parseCsv(roadsCsv)) {
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng, lat] },
    properties: {
      layer: 'road_hazard',
      id: row.id,
      name_th: row.name_th,
      name_en: row.name_en || row.name_th,
      severity: row.severity || 'caution',
      n1_cut_m: Number(row.n1_cut_m) || null,
      detour_th: row.detour_th || '',
      detour_en: row.detour_en || row.detour_th || '',
    },
  });
}

const geojson = {
  type: 'FeatureCollection',
  metadata: {
    sample: flag === '--sample',
    updated_at: new Date().toISOString().slice(0, 10),
    note_th:
      'กำลังแสดงข้อมูลตัวอย่างศูนย์พักพิงและจุดเสี่ยงถนนขาด สามารถกรอกแบบฟอร์ม CSV และรันสคริปต์เพื่ออัปเดตข้อมูลจริงจากเจ้าหน้าที่ได้ทันที',
    note_en:
      'Displaying sample shelters & flood-cut road points. Officers can fill the CSV templates and run prepare_evacuation.mjs to publish official data.',
  },
  features,
};

fs.writeFileSync(outPath, JSON.stringify(geojson, null, 2) + '\n', 'utf8');
console.log(`Wrote ${features.length} features to ${outPath}`);
