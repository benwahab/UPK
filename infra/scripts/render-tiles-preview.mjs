// Aperçu des tuiles UPK : rend deux vues de Niamey à partir de niger.pmtiles.
// Usage : node render-tiles-preview.mjs <niger.pmtiles> <dossier-sortie>
// Aperçu de contrôle uniquement : les polices viennent des polices de démonstration MapLibre.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const [pmtilesPath, outDir] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const maplibreDist = path.dirname(require.resolve("maplibre-gl/dist/maplibre-gl.js"));
const pmtilesDist = path.dirname(require.resolve("pmtiles/dist/pmtiles.js"));
fs.mkdirSync(outDir, { recursive: true });

const style = {
  version: 8,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: { upk: { type: "vector", url: "pmtiles://http://localhost:8765/niger.pmtiles", attribution: "© OpenStreetMap contributors © OpenMapTiles" } },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#f4f1ea" } },
    { id: "landcover", type: "fill", source: "upk", "source-layer": "landcover", paint: { "fill-color": "#dfe8d0", "fill-opacity": 0.7 } },
    { id: "park", type: "fill", source: "upk", "source-layer": "park", paint: { "fill-color": "#cfe3bf" } },
    { id: "landuse", type: "fill", source: "upk", "source-layer": "landuse", paint: { "fill-color": "#e8e4da" } },
    { id: "water", type: "fill", source: "upk", "source-layer": "water", paint: { "fill-color": "#a9d3f0" } },
    { id: "waterway", type: "line", source: "upk", "source-layer": "waterway", paint: { "line-color": "#a9d3f0", "line-width": 2 } },
    { id: "building", type: "fill", source: "upk", "source-layer": "building", minzoom: 14, paint: { "fill-color": "#d9d3c7", "fill-outline-color": "#c6bfb0" } },
    { id: "road-minor-casing", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "minor", "service", "track", "path"], paint: { "line-color": "#d8d2c4", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 17, 9] } },
    { id: "road-minor", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "minor", "service", "track", "path"], paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.8, 17, 7] } },
    { id: "road-major-casing", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "primary", "secondary", "tertiary", "trunk", "motorway"], paint: { "line-color": "#d4a24c", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 17, 18] } },
    { id: "road-major", type: "line", source: "upk", "source-layer": "transportation", filter: ["in", "class", "primary", "secondary", "tertiary", "trunk", "motorway"], paint: { "line-color": "#fde7a8", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 17, 14] } },
    { id: "road-names", type: "symbol", source: "upk", "source-layer": "transportation_name", minzoom: 14, layout: { "symbol-placement": "line", "text-field": "{name}", "text-font": ["Open Sans Semibold"], "text-size": 12 }, paint: { "text-color": "#444", "text-halo-color": "#fff", "text-halo-width": 1.5 } },
    { id: "poi", type: "symbol", source: "upk", "source-layer": "poi", minzoom: 15, layout: { "text-field": "{name}", "text-font": ["Open Sans Semibold"], "text-size": 11, "text-offset": [0, 0.8] }, paint: { "text-color": "#5a4a7a", "text-halo-color": "#fff", "text-halo-width": 1.5 } },
    { id: "place", type: "symbol", source: "upk", "source-layer": "place", layout: { "text-field": "{name}", "text-font": ["Open Sans Semibold"], "text-size": ["interpolate", ["linear"], ["zoom"], 8, 12, 14, 18] }, paint: { "text-color": "#222", "text-halo-color": "#fff", "text-halo-width": 2 } },
  ],
};

const page = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/maplibre/maplibre-gl.css"><style>html,body,#map{margin:0;height:100%;width:100%}</style></head>
<body><div id="map"></div>
<script src="/maplibre/maplibre-gl.js"></script><script src="/pmtiles/pmtiles.js"></script>
<script>
const protocol = new pmtiles.Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);
const params = new URLSearchParams(location.search);
window.map = new maplibregl.Map({container:"map", style:${JSON.stringify(style)},
  center:[Number(params.get("lng")), Number(params.get("lat"))], zoom:Number(params.get("z")), fadeDuration:0, attributionControl:true});
window.map.on("idle", () => { window.__idle = true; });
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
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
  { name: "niamey-quartier", lat: 13.5116, lng: 2.1254, z: 15 },
  { name: "niamey-rue", lat: 13.5127, lng: 2.1098, z: 17 },
  { name: "niger-pays", lat: 16.5, lng: 8.0, z: 5 },
];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
for (const v of views) {
  const p = await context.newPage();
  p.on("pageerror", (e) => console.error("pageerror", e.message));
  await p.goto(`http://localhost:8765/?lat=${v.lat}&lng=${v.lng}&z=${v.z}`);
  await p.waitForFunction(() => window.__idle === true, null, { timeout: 60000 }).catch(() => console.warn("pas d'état idle pour", v.name));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(outDir, `${v.name}.png`) });
  console.log("écrit", v.name);
  await p.close();
}
await browser.close();
server.close();
