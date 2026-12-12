import {
  googleMapsAndroidIntentUrl,
  googleMapsDirectionsUrl,
  googleMapsPointUrl,
  isAndroidUserAgent,
  whatsappShareUrl,
  type MapPoint,
} from "@upk/domain";
import { useState } from "react";

type Locale = "fr" | "en" | "ar";

const TEXT = {
  fr: {
    whatsapp: "Partager sur WhatsApp",
    share: "Partager…",
    copy: "Copier le lien",
    copied: "Lien copié",
    maps: "Ouvrir dans Google Maps",
    mapsHint: "Si Google Maps n’est pas installé, le Play Store s’ouvre pour le télécharger.",
    myMessage: "Voici ma position exacte :",
    placeMessage: "Voici l’endroit :",
  },
  en: {
    whatsapp: "Share on WhatsApp",
    share: "Share…",
    copy: "Copy link",
    copied: "Link copied",
    maps: "Open in Google Maps",
    mapsHint: "If Google Maps is not installed, the Play Store opens so you can download it.",
    myMessage: "Here is my exact location:",
    placeMessage: "Here is the place:",
  },
  ar: {
    whatsapp: "مشاركة عبر واتساب",
    share: "مشاركة…",
    copy: "نسخ الرابط",
    copied: "تم نسخ الرابط",
    maps: "فتح في خرائط Google",
    mapsHint: "إذا لم يكن تطبيق خرائط Google مثبّتًا، يُفتح متجر Play لتنزيله.",
    myMessage: "هذا موقعي بدقة:",
    placeMessage: "هذا هو المكان:",
  },
} as const;

const buttonClass =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 text-sm font-semibold";

/**
 * Partage d'une position (la mienne ou celle d'un lieu) : WhatsApp, partage
 * système, copie du lien, et ouverture dans Google Maps (Play Store en secours).
 */
export function LocationShare({
  locale,
  point,
  kind,
  name,
}: {
  locale: Locale;
  point: MapPoint;
  kind: "me" | "place";
  name?: string;
}) {
  const t = TEXT[locale];
  const [copied, setCopied] = useState(false);
  const link = googleMapsPointUrl(point);
  const message = `${kind === "me" ? t.myMessage : t.placeMessage}${name ? ` ${name}` : ""}\n${link}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function share() {
    try {
      await navigator.share({ text: message });
    } catch {
      // Partage annulé par la personne : rien à faire.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t.copy, link);
    }
  }

  function openMaps(event: React.MouseEvent<HTMLAnchorElement>) {
    // Sur Android, l'intent ouvre l'application ou, à défaut, le Play Store.
    if (isAndroidUserAgent(navigator.userAgent)) {
      event.preventDefault();
      window.location.href = googleMapsAndroidIntentUrl(point);
    }
  }

  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2" data-testid="location-share">
      <a href={whatsappShareUrl(message)} target="_blank" rel="noopener noreferrer" className={buttonClass}>
        {t.whatsapp}
      </a>
      {canShare && (
        <button type="button" onClick={() => void share()} className={buttonClass}>
          {t.share}
        </button>
      )}
      <button type="button" onClick={() => void copy()} className={buttonClass}>
        {copied ? t.copied : t.copy}
      </button>
      <a
        href={kind === "place" ? googleMapsDirectionsUrl(point) : link}
        onClick={openMaps}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClass}
      >
        {t.maps}
      </a>
      <p className="text-xs text-[var(--upk-muted-fg)] sm:col-span-2">{t.mapsHint}</p>
    </div>
  );
}
