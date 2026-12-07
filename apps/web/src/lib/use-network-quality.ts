import { classifyNetwork, type NetworkQuality } from "@upk/domain";
import { useEffect, useState } from "react";

type ConnectionInfo = {
  effectiveType?: string;
  saveData?: boolean;
  downlink?: number;
  rtt?: number;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
};

function readConnection(): ConnectionInfo | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: ConnectionInfo }).connection;
}

/** Temps de réponse du serveur mesuré sur le chargement de la page (premier octet). */
function readObservedTtfb(): number | null {
  try {
    const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!entry || entry.responseStart <= 0) return null;
    return Math.max(0, entry.responseStart - entry.requestStart);
  } catch {
    return null;
  }
}

function measure(): NetworkQuality {
  const connection = readConnection();
  return classifyNetwork({
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    effectiveType: connection?.effectiveType,
    saveData: connection?.saveData,
    downlinkMbps: connection?.downlink,
    rttMs: connection?.rtt,
    observedTtfbMs: readObservedTtfb(),
  });
}

/**
 * Qualité du réseau en direct. Rend « fast » au rendu serveur et au premier
 * rendu client (pas d'écart d'hydratation), puis se met à jour.
 */
export function useNetworkQuality(): NetworkQuality {
  const [quality, setQuality] = useState<NetworkQuality>("fast");
  useEffect(() => {
    const update = () => setQuality(measure());
    update();
    const connection = readConnection();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    connection?.addEventListener?.("change", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      connection?.removeEventListener?.("change", update);
    };
  }, []);
  return quality;
}
