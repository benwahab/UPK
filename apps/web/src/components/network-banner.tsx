import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { useNetworkQuality } from "../lib/use-network-quality";

/** Bandeau discret quand la connexion est faible ou coupée. Rien en connexion correcte. */
export function NetworkBanner({ locale }: { locale: Locale }) {
  const quality = useNetworkQuality();
  if (quality !== "offline" && quality !== "weak") return null;
  const offline = quality === "offline";
  return (
    <div
      role="status"
      data-testid="network-banner"
      className={
        "fixed inset-x-0 top-0 z-[60] px-4 py-2 text-center text-xs font-semibold " +
        (offline ? "bg-[#b3261e] text-white" : "bg-[#fff1d6] text-[#6b3f00]")
      }
    >
      {t(locale, offline ? "network.offline" : "network.weak")}
    </div>
  );
}
