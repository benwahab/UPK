import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { useEffect, useRef } from "react";

L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

type Position = { lat: number; lng: number };

type Props = {
  coordinates: [number, number][];
  origin: Position;
  destination: Position;
  currentPosition?: Position;
  followCurrentPosition?: boolean;
  originLabel: string;
  destinationLabel: string;
  label: string;
  fullscreen?: boolean;
  recenterRequest?: number;
};

export default function PlaceRouteMap({
  coordinates,
  origin,
  destination,
  currentPosition,
  followCurrentPosition = false,
  originLabel,
  destinationLabel,
  label,
  fullscreen = false,
  recenterRequest = 0,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const currentMarker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, {
      scrollWheelZoom: false,
      zoomControl: false,
      preferCanvas: true,
    });
    const cartoApiKey = import.meta.env.VITE_CARTO_API_KEY;
    const cartoTilesUrl = `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png${cartoApiKey ? `?key=${encodeURIComponent(cartoApiKey)}` : ""}`;
    const tiles = L.tileLayer(cartoTilesUrl, {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: "abcd",
      maxZoom: 20,
      maxNativeZoom: 20,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
    });
    const diagnostic = document.createElement("div");
    diagnostic.setAttribute("role", "status");
    diagnostic.style.cssText = "position:absolute;z-index:1000;top:12px;left:50%;transform:translateX(-50%);max-width:calc(100% - 24px);padding:9px 12px;border-radius:8px;background:#fff;color:#7f1d1d;font:600 13px/1.4 system-ui,sans-serif;text-align:center;box-shadow:0 1px 8px #0003;display:none;pointer-events:none";
    container.current.appendChild(diagnostic);

    const showDiagnostic = (message: string) => {
      diagnostic.textContent = message;
      diagnostic.style.display = "block";
    };
    const hideDiagnostic = () => {
      diagnostic.style.display = "none";
      diagnostic.textContent = "";
    };

    if (!cartoApiKey) {
      showDiagnostic("Diagnostic UPK : la clé CARTO est absente de la version publiée.");
      console.error("[UPK map] VITE_CARTO_API_KEY is missing from the production bundle.");
    } else {
      tiles.on("tileerror", () => {
        showDiagnostic("Diagnostic UPK : CARTO ne renvoie pas les images. Vérification de la connexion ou de l'autorisation de la clé nécessaire.");
        console.error("[UPK map] CARTO tile request failed. The key value is intentionally not logged.");
      });
      tiles.on("tileload", hideDiagnostic);
    }
    tiles.addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    L.control.scale({ position: "bottomleft", metric: true, imperial: false, maxWidth: 120 }).addTo(map);
    const routeCoordinates = coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
    L.polyline(routeCoordinates, {
      color: "#ffffff",
      weight: 11,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(map);
    const line = L.polyline(routeCoordinates, {
      color: "#1769e0",
      weight: 8,
      opacity: 1,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(map);
    L.marker([origin.lat, origin.lng]).addTo(map).bindTooltip(originLabel);
    L.marker([destination.lat, destination.lng]).addTo(map).bindTooltip(destinationLabel);
    map.fitBounds(line.getBounds().pad(0.16));
    mapRef.current = map;
    const resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resizeObserver.observe(container.current);
    map.whenReady(() => map.invalidateSize({ pan: false }));
    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      currentMarker.current = null;
    };
  }, [coordinates, origin.lat, origin.lng, destination.lat, destination.lng, originLabel, destinationLabel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentPosition) return;
    const point: L.LatLngExpression = [currentPosition.lat, currentPosition.lng];
    if (currentMarker.current) currentMarker.current.setLatLng(point);
    else {
      currentMarker.current = L.circleMarker(point, {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#1677ff",
        fillOpacity: 1,
      }).addTo(map);
    }
    if (followCurrentPosition) map.panTo(point, { animate: true, duration: 0.5 });
  }, [currentPosition?.lat, currentPosition?.lng, followCurrentPosition]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const target = currentPosition
      ? [currentPosition.lat, currentPosition.lng] as L.LatLngExpression
      : [origin.lat, origin.lng] as L.LatLngExpression;
    map.setView(target, Math.max(map.getZoom(), 16), { animate: true });
  }, [recenterRequest, currentPosition?.lat, currentPosition?.lng, origin.lat, origin.lng]);

  return (
    <div
      ref={container}
      role="region"
      aria-label={label}
      className={fullscreen
        ? "upk-route-map absolute inset-0 h-full min-h-0 w-full overflow-hidden rounded-none border-0"
        : "upk-route-map mt-4 h-[min(72vh,700px)] min-h-[400px] w-full overflow-hidden rounded-xl border border-[var(--upk-border)]"}
    />
  );
}