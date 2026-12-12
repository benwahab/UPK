import { upkLiveShareUrl, upkPointUrl, whatsappShareUrl, type MapPoint } from "@upk/domain";
import { useEffect, useRef, useState } from "react";
import { getTrpcClient } from "../lib/trpc";

type Locale = "fr" | "en" | "ar";

const TEXT = {
  fr: {
    shareButton: "Partager",
    optionExact: "Ma position exacte",
    optionLive: "Position en direct (1 h)",
    close: "Fermer",
    whatsapp: "Partager sur WhatsApp",
    share: "Partager…",
    copy: "Copier le lien",
    copied: "Lien copié",
    live: "Partager en direct (1 h)",
    liveStarting: "Démarrage…",
    liveOn: "Partage en direct actif : votre position est mise à jour toutes les quelques secondes tant que UPK reste ouvert.",
    liveStop: "Arrêter le partage",
    liveStopped: "Partage arrêté.",
    liveError: "Impossible de démarrer le partage en direct. Vérifiez le GPS et la connexion.",
    liveWhatsapp: "Envoyer le lien live sur WhatsApp",
    myMessage: "Voici ma position exacte :",
    liveMessage: "Suivez ma position en direct :",
    placeMessage: "Voici l’endroit :",
  },
  en: {
    shareButton: "Share",
    optionExact: "My exact location",
    optionLive: "Live location (1 h)",
    close: "Close",
    whatsapp: "Share on WhatsApp",
    share: "Share…",
    copy: "Copy link",
    copied: "Link copied",
    live: "Share live (1 h)",
    liveStarting: "Starting…",
    liveOn: "Live sharing is on: your position updates every few seconds while UPK stays open.",
    liveStop: "Stop sharing",
    liveStopped: "Sharing stopped.",
    liveError: "Could not start live sharing. Check GPS and connection.",
    liveWhatsapp: "Send live link on WhatsApp",
    myMessage: "Here is my exact location:",
    liveMessage: "Follow my location live:",
    placeMessage: "Here is the place:",
  },
  ar: {
    shareButton: "مشاركة",
    optionExact: "موقعي بدقة",
    optionLive: "الموقع المباشر (ساعة)",
    close: "إغلاق",
    whatsapp: "مشاركة عبر واتساب",
    share: "مشاركة…",
    copy: "نسخ الرابط",
    copied: "تم نسخ الرابط",
    live: "مشاركة مباشرة (ساعة)",
    liveStarting: "جارٍ البدء…",
    liveOn: "المشاركة المباشرة مفعّلة: يُحدَّث موقعك كل بضع ثوانٍ طالما بقي UPK مفتوحًا.",
    liveStop: "إيقاف المشاركة",
    liveStopped: "تم إيقاف المشاركة.",
    liveError: "تعذّر بدء المشاركة المباشرة. تحقق من GPS والاتصال.",
    liveWhatsapp: "إرسال الرابط المباشر عبر واتساب",
    myMessage: "هذا موقعي بدقة:",
    liveMessage: "تابع موقعي مباشرة:",
    placeMessage: "هذا هو المكان:",
  },
} as const;

const buttonClass =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 text-sm font-semibold disabled:opacity-60";
const LIVE_UPDATE_MIN_MS = 5000;

type LiveState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "on"; id: string; key: string }
  | { status: "stopped" }
  | { status: "error" };

/**
 * Partage d'une position : WhatsApp, partage système, copie du lien (lien UPK),
 * et, pour « ma position », partage en direct (lien temporaire révocable).
 */
export function LocationShare({
  locale,
  point,
  kind,
  name,
  link,
  floating = false,
}: {
  locale: Locale;
  point: MapPoint;
  kind: "me" | "place";
  name?: string;
  /** Lien à partager ; par défaut la page UPK du point exact. */
  link?: string;
  /** Posé en bas d'une carte plein écran. */
  floating?: boolean;
}) {
  const t = TEXT[locale];
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState<LiveState>({ status: "idle" });
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);
  const liveRef = useRef<LiveState>(live);
  liveRef.current = live;

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = link ?? upkPointUrl(origin, locale, point);
  const message = `${kind === "me" ? t.myMessage : t.placeMessage}${name ? ` ${name}` : ""}\n${url}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(
    () => () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    },
    [],
  );

  async function share(text: string) {
    try {
      await navigator.share({ text });
    } catch {
      // Partage annulé par la personne : rien à faire.
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t.copy, value);
    }
  }

  async function startLive(): Promise<string | null> {
    setLive({ status: "starting" });
    let startedId: string | null = null;
    try {
      const first = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15_000,
          maximumAge: 0,
        }),
      );
      const session = await getTrpcClient().liveShare.start.mutate({
        lat: first.coords.latitude,
        lng: first.coords.longitude,
        accuracy: first.coords.accuracy,
      });
      lastSent.current = Date.now();
      setLive({ status: "on", id: session.id, key: session.key });
      startedId = session.id;
      watchId.current = navigator.geolocation.watchPosition(
        (position) => {
          const current = liveRef.current;
          if (current.status !== "on" || Date.now() - lastSent.current < LIVE_UPDATE_MIN_MS) return;
          lastSent.current = Date.now();
          getTrpcClient()
            .liveShare.update.mutate({
              id: current.id,
              key: current.key,
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              accuracy: position.coords.accuracy,
            })
            .catch(() => {
              // Lien expiré ou réseau coupé : la prochaine position réessaiera.
            });
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
      );
    } catch {
      setLive({ status: "error" });
    }
    return startedId;
  }

  async function stopLive() {
    const current = live;
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setLive({ status: "stopped" });
    if (current.status === "on") {
      try {
        await getTrpcClient().liveShare.stop.mutate({ id: current.id, key: current.key });
      } catch {
        // Le lien expirera de lui-même au bout d'une heure.
      }
    }
  }

  const liveUrl = live.status === "on" ? upkLiveShareUrl(origin, locale, live.id) : "";
  const liveMessage = `${t.liveMessage}\n${liveUrl}`;

  const [open, setOpen] = useState(false);

  async function shareLive() {
    if (live.status === "on") return;
    const id = await startLive();
    // Une fois le lien créé, le menu de partage du téléphone s'ouvre directement.
    if (id && canShare) await share(`${t.liveMessage}\n${upkLiveShareUrl(origin, locale, id)}`);
  }

  function ChoiceRow({ label, text, onBeforeShare }: { label: string; text: string; onBeforeShare?: () => Promise<boolean> }) {
    return (
      <div className="grid gap-2">
        {canShare ? (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              void (async () => {
                if (onBeforeShare && !(await onBeforeShare())) return;
                await share(text);
              })();
            }}
          >
            {label}
          </button>
        ) : (
          <>
            <p className="text-sm font-semibold">{label}</p>
            <div className="grid grid-cols-2 gap-2">
              <a href={whatsappShareUrl(text)} target="_blank" rel="noopener noreferrer" className={buttonClass}>
                {t.whatsapp}
              </a>
              <button type="button" onClick={() => void copy(text.split("\n").pop() ?? text)} className={buttonClass}>
                {copied ? t.copied : t.copy}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={floating ? "pointer-events-none absolute inset-x-0 bottom-0 z-[1000] p-4" : "mt-3"}
      data-testid="location-share"
    >
      <div className="pointer-events-auto mx-auto w-full max-w-md">
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-12 w-full rounded-xl bg-[var(--upk-primary)] px-4 text-base font-semibold text-[var(--upk-primary-fg)] shadow-lg"
          >
            {t.shareButton}
          </button>
        )}
        {open && (
          <div className="grid gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-2xl" role="dialog" aria-label={t.shareButton}>
            {kind === "me" ? (
              <>
                <ChoiceRow label={t.optionExact} text={message} />
                {live.status === "on" ? (
                  <div className="grid gap-2" role="status">
                    <p className="text-sm">{t.liveOn}</p>
                    <ChoiceRow label={t.optionLive} text={liveMessage} />
                    <button type="button" onClick={() => void stopLive()} className={buttonClass}>
                      {t.liveStop}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void shareLive().then(() => undefined)}
                    disabled={live.status === "starting"}
                    className={buttonClass}
                  >
                    {live.status === "starting" ? t.liveStarting : t.optionLive}
                  </button>
                )}
              </>
            ) : (
              <ChoiceRow label={t.shareButton} text={message} />
            )}
            {live.status === "stopped" && <p className="text-sm" role="status">{t.liveStopped}</p>}
            {live.status === "error" && <p className="text-sm text-red-700" role="alert">{t.liveError}</p>}
            <button type="button" onClick={() => setOpen(false)} className="h-10 text-sm text-[var(--upk-muted-fg)]">
              {t.close}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
