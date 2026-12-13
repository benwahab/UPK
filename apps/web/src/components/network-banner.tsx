import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useState } from "react";
import { useNetworkQuality } from "../lib/use-network-quality";

/** Durée d'affichage du bandeau « connexion faible » avant qu'il disparaisse seul. */
const WEAK_BANNER_MS = 10_000;

/**
 * Bandeau discret quand la connexion est faible ou coupée. Rien en connexion correcte.
 * « Faible » disparaît seul après 10 s ; « hors connexion » reste tant que la coupure dure.
 * Le bandeau ne capte jamais les touches : les boutons dessous restent utilisables.
 */
export function NetworkBanner({ locale }: { locale: Locale }) {
  const quality = useNetworkQuality();
  const [weakDismissed, setWeakDismissed] = useState(false);

  useEffect(() => {
    if (quality !== "weak") {
      setWeakDismissed(false);
      return;
    }
    const timer = window.setTimeout(() => setWeakDismissed(true), WEAK_BANNER_MS);
    return () => window.clearTimeout(timer);
  }, [quality]);

  if (quality !== "offline" && quality !== "weak") return null;
  if (quality === "weak" && weakDismissed) return null;
  const offline = quality === "offline";
  return (
    <div
      role="status"
      data-testid="network-banner"
      className={
        "pointer-events-none fixed inset-x-0 top-0 z-[60] px-4 py-2 text-center text-xs font-semibold " +
        (offline ? "bg-[#b3261e] text-white" : "bg-[#fff1d6] text-[#6b3f00]")
      }
    >
      {t(locale, offline ? "network.offline" : "network.weak")}
    </div>
  );
}
