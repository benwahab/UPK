// Aperçu des tuiles UPK : rend deux vues de Niamey à partir de niger.pmtiles.
// Usage : node render-tiles-preview.mjs <niger.pmtiles> <dossier-sortie>
// Aperçu de contrôle uniquement : les polices viennent des polices de démonstration MapLibre.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const [pmtilesPath, outDir] = process.argv.slice(2);
const maplibreDist = path.join(process.cwd(), "node_modules/maplibre-gl/dist");
const pmtilesDist = path.join(process.cwd(), "node_modules/pmtiles/dist");
fs.mkdirSync(outDir, { recursive: true });

const PALETTES = {
  classique: { bg: "#f4f1ea", land: "#dfe8d0", park: "#cfe3bf", landuse: "#e8e4da", water: "#a9d3f0", building: "#d9d3c7", buildingLine: "#c6bfb0", minorCase: "#d8d2c4", minor: "#ffffff", majorCase: "#d4a24c", major: "#fde7a8", road: "#444444", poi: "#5a4a7a", place: "#222222", halo: "#ffffff" },
  clair: { bg: "#ffffff", land: "#f1f5ee", park: "#e3efdb", landuse: "#f7f7f5", water: "#cfe6f7", building: "#ebebe8", buildingLine: "#dcdcd6", minorCase: "#e4e4e0", minor: "#ffffff", majorCase: "#9aa0a6", major: "#ffffff", road: "#202124", poi: "#1a56a6", place: "#000000", halo: "#ffffff" },
  sable: { bg: "#f6ead7", land: "#efe0c3", park: "#d9dfb4", landuse: "#f1e2c8", water: "#9fc9d6", building: "#e2c9a0", buildingLine: "#cfae7c", minorCase: "#d9bd90", minor: "#fff8ea", majorCase: "#b5562b", major: "#f0a35e", road: "#5a3418", poi: "#7a2e12", place: "#3b1d0a", halo: "#fff6e6" },
  sombre: { bg: "#16181d", land: "#1b2026", park: "#1b2a22", landuse: "#1a1d23", water: "#13304a", building: "#272b33", buildingLine: "#323744", minorCase: "#2c313b", minor: "#3a404c", majorCase: "#6b4f1d", major: "#c58b2a", road: "#cfd3da", poi: "#e7b8ff", place: "#ffffff", halo: "#16181d" },
  gsombre: { poiCircles: true, bg: "#212c3d", land: "#243044", park: "#1f3b36", landuse: "#273349", water: "#0f2236", building: "#2b3850", buildingLine: "#2b3850", minorCase: "#1a2332", minor: "#34435c", majorCase: "#1a2332", major: "#46587a", road: "#9fb3d1", poi: "#b9c6dc", place: "#e8eef9", halo: "#212c3d" },
  gclair: { poiCircles: true, bg: "#f2efe9", land: "#e9ece2", park: "#c9e8bd", landuse: "#ece9e1", water: "#a3ccff", building: "#e3dfd6", buildingLine: "#e3dfd6", minorCase: "#e0dcd2", minor: "#ffffff", majorCase: "#f0c36d", major: "#fff1c4", road: "#5f6368", poi: "#3c4043", place: "#202124", halo: "#ffffff" },
  upk: { bg: "#fbf8f9", land: "#f2f3ef", park: "#e2eed9", landuse: "#f6f1f3", water: "#bfdcf1", building: "#ece3e6", buildingLine: "#ddd0d5", minorCase: "#e8dde1", minor: "#ffffff", majorCase: "#e0476a", major: "#ffd3dc", road: "#3a2a30", poi: "#c4143f", place: "#1c0f14", halo: "#ffffff" },
};

function buildStyle(c) {
  const label = (extra) => ({ "text-font": ["Open Sans Semibold"], ...extra });
  return {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: { upk: { type: "vector", url: "pmtiles://http://localhost:8765/niger.pmtiles", attribution: "© OpenStreetMap contributors © OpenMapTiles" } },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": c.bg } },
      { id: "landcover", type: "fill", source: "upk", "source-layer": "landcover", paint: { "fill-color": c.land, "fill-opacity": 0.8 } },
      { id: "park", type: "fill", source: "upk", "source-layer": "park", paint: { "fill-color": c.park } },
      { id: "landuse", type: "fill", source: "upk", "source-layer": "landuse", paint: { "fill-color": c.landuse } },
      { id: "water", type: "fill", source: "upk", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "waterway", type: "line", source: "upk", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": 2 } },
      { id: "building", type: "fill", source: "upk", "source-layer": "building", minzoom: 14, paint: { "fill-color": c.building, "fill-outline-color": c.buildingLine } },
      { id: "road-minor-casing", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "minor", "service", "track", "path"], paint: { "line-color": c.minorCase, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 17, 9] } },
      { id: "road-minor", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "minor", "service", "track", "path"], paint: { "line-color": c.minor, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.8, 17, 7] } },
      { id: "road-major-casing", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "primary", "secondary", "tertiary", "trunk", "motorway"], paint: { "line-color": c.majorCase, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 17, 18] } },
      { id: "road-major", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "primary", "secondary", "tertiary", "trunk", "motorway"], paint: { "line-color": c.major, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 17, 14] } },
      { id: "road-names", type: "symbol", source: "upk", "source-layer": "transportation_name", minzoom: 14, layout: label({ "symbol-placement": "line", "text-field": "{name}", "text-size": 12 }), paint: { "text-color": c.road, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      ...(c.poiCircles ? [{ id: "poi-dot", type: "circle", source: "upk", "source-layer": "poi", minzoom: 14, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 4, 17, 9], "circle-stroke-width": 2, "circle-stroke-color": "#ffffff", "circle-color": ["match", ["get", "class"], ["restaurant", "fast_food", "cafe", "bar", "food_court", "ice_cream"], "#f29900", ["shop", "grocery", "clothing_store", "convenience", "supermarket", "marketplace", "mall", "department_store"], "#4285f4", ["lodging", "hotel", "hostel", "guest_house"], "#d56ad0", ["place_of_worship", "museum", "attraction", "monument", "castle"], "#7b8aa3", ["school", "college", "library", "kindergarten", "university"], "#1e88e5", ["hospital", "pharmacy", "doctors", "dentist", "clinic", "veterinary"], "#e5484d", ["bank", "atm", "post"], "#2e9e5b", ["fuel", "car_repair", "parking", "car"], "#3d8bfd", "#8e99a8"] } }] : []),
      { id: "poi", type: "symbol", source: "upk", "source-layer": "poi", minzoom: 15, layout: label({ "text-field": "{name}", "text-size": 11, "text-offset": [0, 0.8] }), paint: { "text-color": c.poi, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      { id: "place", type: "symbol", source: "upk", "source-layer": "place", layout: label({ "text-field": "{name}", "text-size": ["interpolate", ["linear"], ["zoom"], 8, 12, 14, 18] }), paint: { "text-color": c.place, "text-halo-color": c.halo, "text-halo-width": 2 } },
    ],
  };
}

const page = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/maplibre/maplibre-gl.css"><style>html,body,#map{margin:0;height:100%;width:100%}</style></head>
<body><div id="map"></div>
<script src="/maplibre/maplibre-gl.js"></script><script src="/pmtiles/pmtiles.js"></script>
<script>
const protocol = new pmtiles.Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);
const params = new URLSearchParams(location.search);
window.map = new maplibregl.Map({container:"map", style:"/style.json?name=" + params.get("style"),
  center:[Number(params.get("lng")), Number(params.get("lat"))], zoom:Number(params.get("z")), fadeDuration:0, attributionControl:true});
window.map.on("idle", () => { window.__idle = true; });
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/style.json") {
    const palette = PALETTES[url.searchParams.get("name")] ?? PALETTES.classique;
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify(buildStyle(palette)));
  }
  if (url.pathname === "/") { res.setHeader("content-type", "text/html"); return res.end(page); }
  if (url.pathname === "/niger.pmtiles") {
    const size = fs.statSync(pmtilesPath).size;
    const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
    res.setHeader("accept-ranges", "bytes");
    res.setHeader("access-control-allow-origin", "*");
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : size - 1;
      res.writeHead(206, { "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1, "content-type": "application/octet-stream" });
      return fs.createReadStream(pmtilesPath, { start, end }).pipe(res);
    }
    res.writeHead(200, { "content-length": size });
    return fs.createReadStream(pmtilesPath).pipe(res);
  }
  const map = { "/maplibre/": maplibreDist, "/pmtiles/": pmtilesDist };
  for (const [prefix, dir] of Object.entries(map)) {
    if (url.pathname.startsWith(prefix)) {
      const file = path.join(dir, path.basename(url.pathname));
      if (fs.existsSync(file)) { res.setHeader("content-type", file.endsWith(".css") ? "text/css" : "text/javascript"); return fs.createReadStream(file).pipe(res); }
    }
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(8765, r));

const views = [
  { name: "niamey-quartier", lat: 13.5116, lng: 2.1254, z: 15, style: "classique" },
  { name: "niamey-rue", lat: 13.5127, lng: 2.1098, z: 17, style: "classique" },
  { name: "niger-pays", lat: 16.5, lng: 8.0, z: 5, style: "classique" },
  ...["gsombre", "gclair"].flatMap((style) => [
    { name: `style-${style}-quartier`, lat: 13.5116, lng: 2.1254, z: 15, style },
    { name: `style-${style}-centre`, lat: 13.5128, lng: 2.1105, z: 14.5, style },
    { name: `style-${style}-rue`, lat: 13.5127, lng: 2.1098, z: 17, style },
  ]),
  ...["clair", "sable", "sombre", "upk"].flatMap((style) => [
    { name: `style-${style}-quartier`, lat: 13.5116, lng: 2.1254, z: 15, style },
    { name: `style-${style}-rue`, lat: 13.5127, lng: 2.1098, z: 17, style },
  ]),
];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
for (const v of views) {
  const p = await context.newPage();
  p.on("pageerror", (e) => console.error("pageerror", e.message));
  await p.goto(`http://localhost:8765/?lat=${v.lat}&lng=${v.lng}&z=${v.z}&style=${v.style}`);
  await p.waitForFunction(() => window.__idle === true, null, { timeout: 60000 }).catch(() => console.warn("pas d'état idle pour", v.name));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(outDir, `${v.name}.png`) });
  console.log("écrit", v.name);
  await p.close();
}
await browser.close();
server.close();
