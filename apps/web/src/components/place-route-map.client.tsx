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
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const currentMarker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, {
      scrollWheelZoom: false,
      zoomControl: true,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    const line = L.polyline(coordinates.map(([lng, lat]) => [lat, lng] as [number, number]), {
      color: "#c1123f",
      weight: 6,
      opacity: 0.9,
    }).addTo(map);
    L.marker([origin.lat, origin.lng]).addTo(map).bindTooltip(originLabel);
    L.marker([destination.lat, destination.lng]).addTo(map).bindTooltip(destinationLabel);
    if (currentPosition) {
      currentMarker.current = L.circleMarker([currentPosition.lat, currentPosition.lng], {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#1677ff",
        fillOpacity: 1,
      }).addTo(map);
    }
    map.fitBounds(line.getBounds().pad(0.12));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      currentMarker.current = null;
    };
  }, [coordinates, origin.lat, origin.lng, destination.lat, destination.lng]);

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

  return (
    <div
      ref={container}
      role="region"
      aria-label={label}
      className="mt-4 h-[min(58vh,520px)] min-h-[300px] w-full overflow-hidden rounded-xl border border-[var(--upk-border)]"
    />
  );
}