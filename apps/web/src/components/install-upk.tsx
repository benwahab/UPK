import { useEffect, useState } from "react";

type Locale = "fr" | "en" | "ar";

type InstallEvent = Event & { prompt: () => Promise<void> };

const TEXT = {
  fr: {
    title: "Continuez avec UPK",
    body: "Trouvez des lieux et des itinéraires au Niger, sans compte. Ajoutez UPK à votre écran d’accueil pour l’ouvrir en un geste.",
    install: "Installer UPK",
    ios: "Sur iPhone : touchez Partager puis « Sur l’écran d’accueil ».",
    open: "Ouvrir UPK",
  },
  en: {
    title: "Keep going with UPK",
    body: "Find places and directions in Niger, no account needed. Add UPK to your home screen to open it in one tap.",
    install: "Install UPK",
    ios: "On iPhone: tap Share then “Add to Home Screen”.",
    open: "Open UPK",
  },
  ar: {
    title: "تابع مع UPK",
    body: "اعثر على الأماكن والمسارات في النيجر دون حساب. أضف UPK إلى شاشتك الرئيسية لفتحه بلمسة واحدة.",
    install: "تثبيت UPK",
    ios: "على آيفون: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».",
    open: "فتح UPK",
  },
} as const;

/**
 * Invitation à installer UPK (application web installable) pour la personne
 * qui reçoit un lien de position. Aucune boutique d'applications : l'installation
 * passe par le navigateur ; ailleurs, on propose simplement d'ouvrir UPK.
 */
export function InstallUpk({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;
  return (
    <aside className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4" data-testid="install-upk">
      <h2 className="text-base font-semibold">{t.title}</h2>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t.body}</p>
      <div className="mt-3 grid gap-2">
        {installEvent ? (
          <button
            type="button"
            onClick={() => void installEvent.prompt().then(() => setInstallEvent(null))}
            className="h-11 rounded-xl bg-[var(--upk-primary)] text-sm font-semibold text-[var(--upk-primary-fg)]"
          >
            {t.install}
          </button>
        ) : isIos ? (
          <p className="text-sm">{t.ios}</p>
        ) : null}
        <a
          href={`/${locale}`}
          className="flex h-11 items-center justify-center rounded-xl border border-[var(--upk-border)] text-sm font-semibold"
        >
          {t.open}
        </a>
      </div>
    </aside>
  );
}
