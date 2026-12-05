import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { useEffect, useRef } from "react";

L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

type Props = {
  coordinates: [number, number][];
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  label: string;
};

export default function PlaceRouteMap({ coordinates, origin, destination, label }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    const line = L.polyline(coordinates.map(([lng, lat]) => [lat, lng] as [number, number]), {
      color: "#c1123f",
      weight: 5,
      opacity: 0.85,
    }).addTo(map);
    L.marker([origin.lat, origin.lng]).addTo(map);
    L.marker([destination.lat, destination.lng]).addTo(map);
    map.fitBounds(line.getBounds().pad(0.12));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [coordinates, origin.lat, origin.lng, destination.lat, destination.lng]);

  return <div ref={container} role="region" aria-label={label} className="mt-4 h-[360px] w-full overflow-hidden rounded-xl border border-[var(--upk-border)]" />;
}
