/**
 * Converts raw Epicollect5 flood-mark CSV into standardized GeoJSON
 * matching the unified Nan Flood Watch v2 schema.
 *
 * Usage:
 *   node scripts/prepare_marks.mjs [input.csv] [output.geojson] [eventId]
 */
import fs from 'node:fs';
import path from 'node:path';

const inputPath = process.argv[2] || 'assets/data/nan_flood_mark_updated.csv';
const outputPath = process.argv[3] || 'assets/data/flood_marks_2024.geojson';
const eventId = process.argv[4] || '2024-08';

function parseCSVLine(line) {
  const res = [];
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
      res.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res;
}

function getDepthClass(depthCm) {
  if (depthCm <= 50) return 1;
  if (depthCm <= 100) return 2;
  if (depthCm <= 150) return 3;
  if (depthCm <= 200) return 4;
  return 5;
}

const raw = fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
const features = [];

for (let i = 1; i < lines.length; i++) {
  const cols = parseCSVLine(lines[i]);
  const createdAt = (cols[0] || '').trim();
  const tambon = (cols[2] || '').trim();
  const community = (cols[3] || '').trim();
  const extraDetail = (cols[4] || '').trim();
  const depthCm = Number.parseFloat(cols[5]);
  const imageUrl = (cols[6] || '').trim();
  const lat = Number.parseFloat(cols[7]);
  const lng = Number.parseFloat(cols[8]);
  const accuracy = Number.parseFloat(cols[9]);
  const note = (cols[13] || '').trim();

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(depthCm)) {
    continue;
  }

  const seq = String(features.length + 1).padStart(4, '0');
  const code = `NAN24_${seq}`;
  const surveyDate = createdAt ? createdAt.slice(0, 10) : null;

  features.push({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
    },
    properties: {
      code,
      type: 'mark',
      event: eventId,
      depth_cm: Math.round(depthCm),
      depth_class: getDepthClass(depthCm),
      gauge_station: 'N.1',
      gauge_level_m: 8.85,
      tambon: tambon || '-',
      community: community || '-',
      province: 'น่าน',
      place_detail: [community, tambon, 'จ.น่าน'].filter(Boolean).join(' '),
      structure: extraDetail || 'เครื่องหมายระดับน้ำ',
      accuracy_m: Number.isFinite(accuracy) ? accuracy : null,
      photos: imageUrl ? [imageUrl] : [],
      survey_date: surveyDate,
      note: note || null,
    },
  });
}

const fc = {
  type: 'FeatureCollection',
  metadata: {
    event: eventId,
    gauge_station: 'N.1',
    gauge_peak_m: 8.85,
    generated_at: new Date().toISOString(),
    count: features.length,
  },
  features,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(fc), 'utf8');
console.log(`Generated ${outputPath} with ${features.length} features.`);
