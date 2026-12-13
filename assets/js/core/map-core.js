/**
 * Shared Leaflet map helpers & ToS-compliant HTTPS basemaps
 */
export const NAN_CENTER = [18.7785, 100.7735];

export const DEPTH_CLASSES = [
  { id: 1, min: 0, max: 50, color: '#16a34a', label_th: '0–50 ซม.', label_en: '0–50 cm' },
  { id: 2, min: 50, max: 100, color: '#eab308', label_th: '50–100 ซม.', label_en: '50–100 cm' },
  { id: 3, min: 100, max: 150, color: '#f97316', label_th: '100–150 ซม.', label_en: '100–150 cm' },
  { id: 4, min: 150, max: 200, color: '#dc2626', label_th: '150–200 ซม.', label_en: '150–200 cm' },
  { id: 5, min: 200, max: Infinity, color: '#9333ea', label_th: '> 200 ซม.', label_en: '> 200 cm' },
];

export function getDepthClassInfo(cls) {
  return DEPTH_CLASSES.find((d) => d.id === Number(cls)) || DEPTH_CLASSES[0];
}

export function createBaseLayers() {
  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  });

  const esriStreets = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri',
    }
  );

  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri',
    }
  );

  return {
    'แผนที่ถนน (OSM)': osm,
    'แผนที่ถนน (Esri)': esriStreets,
    'ภาพถ่ายดาวเทียม (Esri)': satellite,
  };
}
