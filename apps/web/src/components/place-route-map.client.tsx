import type { Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createNavigationArrow, createPositionDot, createUpkMap, rotateNavigationArrow, type UpkMap } from "../lib/upk-basemap";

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
  /** Chaque incrément recadre la carte sur tout l'itinéraire. */
  overviewRequest?: number;
};

/** Zoom d'ouverture : le même que « Ma position », assez près pour lire les noms des lieux. */
const START_ZOOM = 16.5;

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
  overviewRequest = 0,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<UpkMap | null>(null);
  const [ready, setReady] = useState(false);
  const currentMarker = useRef<Marker | null>(null);
  const markerIsArrow = useRef(false);
  const routeBounds = useRef<import("maplibre-gl").LngLatBounds | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    void createUpkMap(element, { center: [origin.lng, origin.lat], zoom: 13 }, () => cancelled).then((upk) => {
      if (!upk || cancelled) {
        upk?.map.remove();
        return;
      }
      const { map, maplibre } = upk;
      // Le tracé est (ré)ajouté à chaque chargement de style (repli OpenStreetMap compris).
      const addRoute = () => {
        if (map.getSource("route")) return;
        map.addSource("route", {
          type: "geojson",
          data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } },
        });
        map.addLayer({
          id: "route-casing",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#ffffff", "line-width": 11, "line-opacity": 0.95 },
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#1769e0", "line-width": 8 },
        });
      };
      if (map.isStyleLoaded()) addRoute();
      map.on("style.load", addRoute);
      new maplibre.Marker().setLngLat([origin.lng, origin.lat]).setPopup(new maplibre.Popup({ offset: 24 }).setText(originLabel)).addTo(map);
      new maplibre.Marker({ color: "#d93025" }).setLngLat([destination.lng, destination.lat]).setPopup(new maplibre.Popup({ offset: 24 }).setText(destinationLabel)).addTo(map);
      const bounds = new maplibre.LngLatBounds();
      coordinates.forEach((coordinate) => bounds.extend(coordinate));
      routeBounds.current = bounds.isEmpty() ? null : bounds;
      // Ouverture sur le point de départ, au zoom où les noms des lieux sont lisibles ;
      // le bouton « tout l'itinéraire » permet de revoir l'ensemble.
      map.jumpTo({ center: [origin.lng, origin.lat], zoom: START_ZOOM });
      mapRef.current = upk;
      setReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.map.remove();
      mapRef.current = null;
      currentMarker.current = null;
      setReady(false);
    };
  }, [coordinates, origin.lat, origin.lng, destination.lat, destination.lng, originLabel, destinationLabel]);

  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk || !currentPosition) return;
    const point: [number, number] = [currentPosition.lng, currentPosition.lat];
    // Pendant la navigation, la position est une flèche orientée ; sinon un simple point.
    if (currentMarker.current && markerIsArrow.current !== followCurrentPosition) {
      currentMarker.current.remove();
      currentMarker.current = null;
    }
    if (currentMarker.current) currentMarker.current.setLngLat(point);
    else {
      markerIsArrow.current = followCurrentPosition;
      currentMarker.current = new upk.maplibre.Marker({ element: followCurrentPosition ? createNavigationArrow() : createPositionDot() }).setLngLat(point).addTo(upk.map);
    }
    if (followCurrentPosition) upk.map.easeTo({ center: point, duration: 500 });
  }, [ready, currentPosition?.lat, currentPosition?.lng, followCurrentPosition]);

  // La flèche pointe dans le sens du téléphone, même si la carte tourne ou ne tourne pas encore.
  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk || !followCurrentPosition) return;
    const apply = () => {
      const arrow = currentMarker.current?.getElement();
      if (!arrow || !markerIsArrow.current) return;
      const heading = upk.compass.currentHeading;
      rotateNavigationArrow(arrow, heading === null ? 0 : heading - upk.map.getBearing());
    };
    const stopListening = upk.compass.onHeading(apply);
    upk.map.on("rotate", apply);
    apply();
    return () => {
      stopListening();
      upk.map.off("rotate", apply);
    };
  }, [ready, followCurrentPosition, currentPosition?.lat, currentPosition?.lng]);

  // Navigation lancée : la boussole démarre et la carte suit la direction du téléphone.
  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk || !followCurrentPosition) return;
    // Pendant la navigation la carte suit toujours le cap : un pincement à deux doigts ne doit pas
    // la faire tourner à la main (cela coupait le suivi). Le zoom et le déplacement restent libres.
    upk.map.touchZoomRotate.disableRotation();
    upk.map.dragRotate.disable();
    void upk.compass.start({ follow: true });
    // Si la boussole s'est arrêtée (capteur lent ou coupé), elle est relancée tant que la navigation dure.
    // Le bouton de suivi reste au choix de la personne.
    const keepFollowing = window.setInterval(() => {
      if (!upk.compass.isActive) void upk.compass.start({ follow: true });
    }, 5000);
    return () => {
      window.clearInterval(keepFollowing);
      try {
        upk.map.touchZoomRotate.enableRotation();
        upk.map.dragRotate.enable();
        // Navigation arrêtée : la carte redevient fixe, nord en haut.
        upk.compass.release();
      } catch {
        // La carte peut déjà être détruite (fermeture de l'écran) : rien à rétablir.
      }
    };
  }, [ready, followCurrentPosition]);

  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk || recenterRequest === 0) return;
    const target = currentPosition ?? origin;
    upk.map.easeTo({ center: [target.lng, target.lat], zoom: Math.max(upk.map.getZoom(), START_ZOOM) });
  }, [ready, recenterRequest]);

  useEffect(() => {
    const upk = mapRef.current;
    const bounds = routeBounds.current;
    if (!ready || !upk || overviewRequest === 0 || !bounds) return;
    upk.map.fitBounds(bounds, { padding: 70, duration: 600 });
  }, [ready, overviewRequest]);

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
