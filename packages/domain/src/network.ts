/**
 * Qualité du réseau : quatre niveaux (UPK Maps, phase 1).
 *
 * La classification ne repose pas seulement sur l'API Network Information du
 * navigateur (absente de Safari et de Firefox, et parfois fausse) : elle tient
 * aussi compte des temps de réponse et des échecs réellement observés.
 */
export type NetworkQuality = "fast" | "medium" | "weak" | "offline";

export type NetworkSignals = {
  /** `navigator.onLine`. `false` suffit pour conclure « hors connexion ». */
  online: boolean;
  /** `connection.effectiveType` : slow-2g, 2g, 3g ou 4g. */
  effectiveType?: string | null;
  /** `connection.saveData` : l'utilisateur demande d'économiser ses données. */
  saveData?: boolean | null;
  /** Débit estimé en Mb/s (`connection.downlink`). */
  downlinkMbps?: number | null;
  /** Latence estimée en ms (`connection.rtt`). */
  rttMs?: number | null;
  /** Temps de réponse réellement mesuré (premier octet), en ms. */
  observedTtfbMs?: number | null;
  /** Échecs ou délais dépassés récents, parmi les dernières requêtes. */
  recentFailures?: number;
  recentRequests?: number;
};

const FAILURE_RATE_WEAK = 0.4;
const TTFB_WEAK_MS = 2500;
const TTFB_MEDIUM_MS = 900;

export function classifyNetwork(signals: NetworkSignals): NetworkQuality {
  if (!signals.online) return "offline";

  const type = signals.effectiveType ?? undefined;
  const requests = signals.recentRequests ?? 0;
  const failureRate = requests >= 3 ? (signals.recentFailures ?? 0) / requests : 0;

  // Les signaux réels (échecs, lenteur mesurée) l'emportent sur le déclaratif.
  if (failureRate >= FAILURE_RATE_WEAK) return "weak";
  if (signals.observedTtfbMs != null && signals.observedTtfbMs >= TTFB_WEAK_MS) return "weak";

  if (signals.saveData === true) return "weak";
  if (type === "slow-2g" || type === "2g") return "weak";
  if (signals.downlinkMbps != null && signals.downlinkMbps > 0 && signals.downlinkMbps < 0.4) return "weak";
  if (signals.rttMs != null && signals.rttMs >= 1500) return "weak";

  if (type === "3g") return "medium";
  if (signals.downlinkMbps != null && signals.downlinkMbps > 0 && signals.downlinkMbps < 1.5) return "medium";
  if (signals.rttMs != null && signals.rttMs >= 600) return "medium";
  if (signals.observedTtfbMs != null && signals.observedTtfbMs >= TTFB_MEDIUM_MS) return "medium";
  if (failureRate > 0) return "medium";

  return "fast";
}

/** Vrai si les médias lourds (vidéo, grandes images) ne doivent pas se charger seuls : tout réseau qui n'est pas rapide (3G comprise), décision de Ben du 2026-12-30. */
export function shouldHoldHeavyMedia(quality: NetworkQuality): boolean {
  return quality !== "fast";
}

/** Attente avant une nouvelle tentative : 0,8 s, 1,6 s, 3,2 s… plafonnée à 8 s, avec ±25 % d'aléa. */
export function backoffDelayMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(8_000, 800 * 2 ** Math.max(0, attempt));
  return Math.round(base * (0.75 + random() * 0.5));
}
