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
  },
} as const;

const buttonClass =
  "flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--upk-primary)] px-5 text-sm font-bold text-[var(--upk-primary-fg)] shadow-sm transition active:scale-95 disabled:opacity-60";
const softButtonClass =
  "flex h-12 items-center justify-center gap-2 rounded-full border border-[var(--upk-border)] bg-[color-mix(in_srgb,var(--upk-primary)_10%,transparent)] px-5 text-sm font-bold text-[var(--upk-primary-text)] transition active:scale-95 disabled:opacity-60";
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
  floating = false,
}: {
  locale: Locale;
  point: MapPoint;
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
  const url = upkPointUrl(origin, locale, point);
  const message = `${t.myMessage}\n${url}`;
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
            <p className="text-sm font-bold">{label}</p>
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
            className="h-14 w-full rounded-full bg-[var(--upk-primary)] px-6 text-base font-bold text-[var(--upk-primary-fg)] shadow-xl transition active:scale-[.99]"
          >
            {t.shareButton}
          </button>
        )}
        {open && (
          <div
            className="relative grid gap-3 rounded-[20px] border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-[0_18px_40px_rgba(20,8,16,0.24)] [background-image:radial-gradient(circle_at_100%_0,color-mix(in_srgb,var(--upk-primary)_10%,transparent),transparent_55%)]"
            role="dialog"
            aria-label={t.shareButton}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t.close}
              className="absolute end-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--upk-muted)] text-lg leading-none text-[var(--upk-muted-fg)]"
            >
              ×
            </button>
            <div className="flex items-center gap-3 pe-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--upk-primary)_12%,transparent)] text-[var(--upk-primary-text)]" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
              </span>
              <span className="text-[1.1rem] font-extrabold leading-tight tracking-tight">{t.shareButton}</span>
            </div>
            <ChoiceRow label={t.optionExact} text={message} />
            {live.status === "on" ? (
              <div className="grid gap-2" role="status">
                <p className="text-sm text-[var(--upk-muted-fg)]">{t.liveOn}</p>
                <ChoiceRow label={t.optionLive} text={liveMessage} />
                <button type="button" onClick={() => void stopLive()} className={softButtonClass}>
                  {t.liveStop}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void shareLive().then(() => undefined)}
                disabled={live.status === "starting"}
                className={softButtonClass}
              >
                {live.status === "starting" ? t.liveStarting : t.optionLive}
              </button>
            )}
            {live.status === "stopped" && <p className="text-sm" role="status">{t.liveStopped}</p>}
            {live.status === "error" && <p className="text-sm text-red-700" role="alert">{t.liveError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
