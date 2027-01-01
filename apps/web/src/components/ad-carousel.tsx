import { shouldHoldHeavyMedia } from "@upk/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNetworkQuality } from "../lib/use-network-quality";


type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string; priority?: boolean };

type StreamPlayer = {
  addEventListener: (event: "play" | "playing" | "pause" | "timeupdate" | "ended" | "error", listener: () => void) => void;
  play: () => Promise<void>;
  pause: () => void;
  paused?: boolean;
  muted: boolean;
  controls: boolean;
};
declare global {
  interface Window {
    Stream?: (iframe: HTMLIFrameElement) => StreamPlayer;
  }
}

let fallbackDeviceId: string | undefined;
function getDeviceId() {
  try {
    const key = "upk-ad-device-id";
    let value = localStorage.getItem(key);
    if (!value) {
      value = crypto.randomUUID();
      localStorage.setItem(key, value);
    }
    return value;
  } catch {
    fallbackDeviceId ??= crypto.randomUUID();
    return fallbackDeviceId;
  }
}
/** Miniature légère (largeur 480) de la vidéo, affichée avant le premier affichage des images. */
function videoPosterUrl(uid: string) {
  return `https://videodelivery.net/${encodeURIComponent(uid)}/thumbnails/thumbnail.jpg?time=1s&width=480`;
}

function optimizedImageUrl(src: string, width: number) {
  const absoluteSource = new URL(src, "https://universpk.com").toString();
  return `/cdn-cgi/image/width=${width},quality=auto,format=auto,fit=scale-down/${absoluteSource}`;
}
function recordAdEvent(adId: string, eventType: "impression" | "play") {
  const eventId = crypto.randomUUID();
  void fetch("/api/partners?ad-event=1", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ adId, eventId, deviceId: getDeviceId(), eventType }),
    keepalive: true,
  }).catch(() => undefined);
}
function buildWeightedRotation(ads: Ad[]) {
  const remaining = ads.map((ad) => ({ ad, count: Math.min(5, Math.max(1, Math.round(ad.weight ?? 1))) }));
  const rotation: Ad[] = [];
  let previous = "";
  while (remaining.some((item) => item.count > 0)) {
    const candidates = remaining
      .filter((item) => item.count > 0 && (item.ad.id !== previous || remaining.filter((other) => other.count > 0).length === 1))
      .sort((a, b) => b.count - a.count);
    const selected = candidates[0] ?? remaining.find((item) => item.count > 0);
    if (!selected) break;
    rotation.push(selected.ad);
    selected.count -= 1;
    previous = selected.ad.id;
  }
  return rotation;
}

const AD_LABELS = {
  fr: { space: "Espace publicitaire", position: "Position dans les annonces", show: "Afficher la publicité", soundOn: "Activer le son", soundOff: "Couper le son", fullscreen: "Plein écran", exitFullscreen: "Quitter le plein écran", play: "Lire la vidéo", pause: "Mettre la vidéo en pause" },
  en: { space: "Advertising space", position: "Position in the ads", show: "Show advertisement", soundOn: "Turn sound on", soundOff: "Mute", fullscreen: "Full screen", exitFullscreen: "Exit full screen", play: "Play video", pause: "Pause video" },
  ar: { space: "مساحة إعلانية", position: "الموضع بين الإعلانات", show: "عرض الإعلان", soundOn: "تشغيل الصوت", soundOff: "كتم الصوت", fullscreen: "ملء الشاشة", exitFullscreen: "الخروج من ملء الشاشة", play: "تشغيل الفيديو", pause: "إيقاف الفيديو مؤقتًا" },
} as const;

export function AdCarousel({ ads = [], locale = "fr" }: { ads?: Ad[]; locale?: "fr" | "en" | "ar" }) {
  const labels = AD_LABELS[locale];
  const approvedAds = useMemo(() => ads.filter((ad) => ad.active && ad.approved !== false).sort((a, b) => Number(b.type === "video" && b.priority === true) - Number(a.type === "video" && a.priority === true)), [ads]);
  const visibleAds = useMemo(() => {
    const priorityAd = approvedAds.find((ad) => ad.type === "video" && ad.priority === true);
    if (!priorityAd) return buildWeightedRotation(approvedAds);
    return [priorityAd, ...buildWeightedRotation(approvedAds.filter((ad) => ad.id !== priorityAd.id))];
  }, [approvedAds]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [displayVersion, setDisplayVersion] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<StreamPlayer | null>(null);
  // Glissement : doivent rester avant tout retour anticipé (ordre des hooks).
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [soundOn, setSoundOn] = useState(false);
  // Plein écran de la vidéo : le son s'active à l'ouverture et revient à son état d'avant à la fermeture.
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const soundBeforeFullscreen = useRef(false);
  const soundOnRef = useRef(false);
  soundOnRef.current = soundOn;
  const wasFullscreen = useRef(false);
  const [paused, setPaused] = useState(false);
  const mediaRef = useRef<HTMLDivElement>(null);
  const activeAd = visibleAds[activeIndex];
  // Réseau faible ou coupé : la vidéo ne se télécharge pas seule. La personne
  // peut la lancer d'un geste ; sur bon réseau, rien ne change.
  const holdHeavyMedia = shouldHoldHeavyMedia(useNetworkQuality());
  const [releasedVideos, setReleasedVideos] = useState<string[]>([]);
  // Vrai dès que la vidéo affiche vraiment ses images : jusque-là, la miniature
  // reste visible à la place de l'écran blanc du lecteur.
  const [videoPlaying, setVideoPlaying] = useState(false);
  // La vidéo ne se télécharge qu'une fois la page entièrement chargée et le navigateur au repos :
  // sinon elle se dispute la bande passante avec la page elle-même sur un réseau lent.
  const [pageSettled, setPageSettled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let idle: number | undefined;
    let usedIdle = false;
    const settle = () => {
      const done = () => { if (!cancelled) setPageSettled(true); };
      if (typeof window.requestIdleCallback === "function") {
        usedIdle = true;
        idle = window.requestIdleCallback(done, { timeout: 3000 });
      } else idle = window.setTimeout(done, 1500);
    };
    if (document.readyState === "complete") settle();
    else window.addEventListener("load", settle, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", settle);
      if (idle !== undefined) {
        if (usedIdle) window.cancelIdleCallback(idle);
        else window.clearTimeout(idle);
      }
    };
  }, []);
  useEffect(() => {
    const doc = document as Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null };
    setFullscreenSupported(Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled));
    const onChange = () => {
      const element = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      const active = element !== null && element === iframeRef.current;
      setFullscreen(active);
      if (!active && wasFullscreen.current) {
        // Retour comme avant : le son revient à l'état d'avant le plein écran.
        const player = playerRef.current;
        if (player) player.muted = !soundBeforeFullscreen.current;
        setSoundOn(soundBeforeFullscreen.current);
      }
      wasFullscreen.current = active;
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  function toggleFullscreen() {
    const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> };
    if (fullscreen) {
      void (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())?.catch?.(() => undefined);
      return;
    }
    const frame = iframeRef.current as (HTMLIFrameElement & { webkitRequestFullscreen?: () => Promise<void> }) | null;
    if (!frame) return;
    soundBeforeFullscreen.current = soundOnRef.current;
    const player = playerRef.current;
    if (player) {
      player.muted = false;
      void player.play().catch(() => undefined);
    }
    setSoundOn(true);
    void (frame.requestFullscreen?.() ?? frame.webkitRequestFullscreen?.())?.catch?.(() => {
      // Plein écran refusé par le navigateur : le son revient à son état d'avant.
      if (player) player.muted = !soundBeforeFullscreen.current;
      setSoundOn(soundBeforeFullscreen.current);
    });
  }

  const videoHeld = activeAd?.type === "video" && (holdHeavyMedia || !pageSettled) && !releasedVideos.includes(activeAd.id);

  useEffect(() => {
    if (activeIndex >= visibleAds.length) setActiveIndex(0);
  }, [activeIndex, visibleAds.length]);

  useEffect(() => {
    if (!activeAd || (activeAd.type !== "image" && !videoHeld) || visibleAds.length < 2) return;
    const timeout = window.setTimeout(() => {
      setActiveIndex((index) => (index + 1) % visibleAds.length);
      setDisplayVersion((version) => version + 1);
    }, 10_000);
    return () => window.clearTimeout(timeout);
  }, [activeAd, activeIndex, visibleAds.length, videoHeld]);

  useEffect(() => {
    if (!activeAd) return;
    const element = mediaRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    let timer: number | undefined;
    let recorded = false;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5);
      if (visible && !recorded && timer === undefined) {
        timer = window.setTimeout(() => {
          if (!recorded) {
            recorded = true;
            recordAdEvent(activeAd.id, "impression");
          }
        }, 2000);
      } else if (!visible && timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    }, { threshold: [0, 0.5, 1] });
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [activeAd, displayVersion]);

  useEffect(() => {
    if (!activeAd || activeAd.type !== "video" || videoHeld) return;
    let disposed = false;
    let attached = false;
    setVideoPlaying(false);
    // Filet de sécurité : si le lecteur ne signale rien (lecture automatique
    // bloquée), on retire la miniature pour laisser voir les commandes.
    const posterTimeout = window.setTimeout(() => {
      if (!disposed) setVideoPlaying(true);
    }, 20_000);
    const attach = () => {
      if (disposed || attached || !iframeRef.current || !window.Stream) return;
      attached = true;
      const player = window.Stream(iframeRef.current);
      playerRef.current = player;
      setSoundOn(false);
      setPaused(false);
      player.muted = true;
      player.controls = true;
      player.addEventListener("play", () => {
        if (!disposed) recordAdEvent(activeAd.id, "play");
      });
      const markPlaying = () => {
        if (!disposed) setVideoPlaying(true);
      };
      player.addEventListener("playing", markPlaying);
      player.addEventListener("playing", () => { if (!disposed) setPaused(false); });
      player.addEventListener("pause", () => { if (!disposed) setPaused(true); });
      player.addEventListener("timeupdate", markPlaying);
      player.addEventListener("ended", () => {
        if (disposed) return;
        if (visibleAds.length > 1) {
          setActiveIndex((index) => (index + 1) % visibleAds.length);
          setDisplayVersion((version) => version + 1);
        } else {
          void player.play().catch(() => undefined);
        }
      });
      player.addEventListener("error", () => {
        if (!disposed && visibleAds.length > 1) {
          setActiveIndex((index) => (index + 1) % visibleAds.length);
          setDisplayVersion((version) => version + 1);
        }
      });
      void player.play().catch(() => undefined);
    };
    let script = document.querySelector<HTMLScriptElement>('script[data-upk-stream-sdk="true"]');
    if (window.Stream) {
      attach();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = "https://embed.cloudflarestream.com/embed/sdk.latest.js";
        script.async = true;
        script.dataset.upkStreamSdk = "true";
        document.head.appendChild(script);
      }
      script.addEventListener("load", attach);
    }
    const iframe = iframeRef.current;
    iframe?.addEventListener("load", attach);
    return () => {
      disposed = true;
      window.clearTimeout(posterTimeout);
      playerRef.current = null;
      script?.removeEventListener("load", attach);
      iframe?.removeEventListener("load", attach);
    };
  }, [activeAd, visibleAds.length, displayVersion, videoHeld]);

  if (visibleAds.length === 0 || !activeAd) return null;

  const media = activeAd.type === "video" && videoHeld ? (
    <button
      type="button"
      onClick={() => setReleasedVideos((ids) => [...ids, activeAd.id])}
      aria-label={activeAd.title}
      className="absolute inset-0 flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-900 px-4 text-center text-white"
    >
      <img
        src={videoPosterUrl(activeAd.uid)}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
        decoding="async"
      />
      <span aria-hidden="true" className="relative flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-2xl">▶</span>
    </button>
  ) : activeAd.type === "video" ? (
    <>
    <iframe
      key={`${activeAd.uid}-${displayVersion}`}
      ref={iframeRef}
      title={activeAd.title}
      src={`https://iframe.videodelivery.net/${encodeURIComponent(activeAd.uid)}?autoplay=true&muted=true&controls=true&preload=true`}
      className="absolute inset-0 h-full w-full border-0"
      allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
      allowFullScreen
      loading="eager"
    />
    <img
      key={`poster-${activeAd.uid}-${displayVersion}`}
      src={videoPosterUrl(activeAd.uid)}
      alt=""
      aria-hidden="true"
      data-testid="ad-video-poster"
      className={`pointer-events-none absolute inset-0 z-[1] h-full w-full object-cover transition-opacity duration-500 ${videoPlaying ? "opacity-0" : "opacity-100"}`}
      decoding="async"
    />
    </>
  ) : (
    <img
      key={activeAd.id}
      src={optimizedImageUrl(activeAd.src, 960)}
      srcSet={`${optimizedImageUrl(activeAd.src, 480)} 480w, ${optimizedImageUrl(activeAd.src, 960)} 960w, ${optimizedImageUrl(activeAd.src, 1440)} 1440w`}
      sizes="(max-width: 640px) 100vw, (max-width: 1280px) 90vw, 1280px"
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.removeAttribute("srcset");
        event.currentTarget.src = activeAd.src;
      }}
      alt={activeAd.alt || activeAd.title}
      className="absolute inset-0 h-full w-full object-cover"
      loading="eager"
      decoding="async"
    />
  );

  // Chaque annonce garde le même élément DOM (même clé, même type) : seul son
  // décalage change, ce qui permet une vraie animation de déplacement. Les
  // offsets ±2 restent montés mais invisibles pour que la carte qui sort ou
  // qui entre glisse au lieu d'apparaître ou de disparaître d'un coup.
  const stackCards = visibleAds.map((ad, index) => {
    let offset = index - activeIndex;
    if (offset > visibleAds.length / 2) offset -= visibleAds.length;
    if (offset < -visibleAds.length / 2) offset += visibleAds.length;
    return { ad, index, offset: Math.max(-2, Math.min(2, offset)) };
  });

  function previewSource(ad: Ad) {
    return ad.type === "image"
      ? optimizedImageUrl(ad.src, 480)
      : `https://videodelivery.net/${encodeURIComponent(ad.uid)}/thumbnails/thumbnail.jpg?time=1s`;
  }

  // Glisser à gauche / à droite change d'annonce (sans bouton). Un glissement
  // ne doit pas ouvrir le lien de l'annonce : le clic qui suit est ignoré.
  // Le changement se déclenche dès que le doigt a bougé de 18 px à l'horizontale
  // (sans attendre qu'il se lève), pour que le glissement soit très réactif.
  const SWIPE_DISTANCE = 18;
  function trySwipe(clientX: number, clientY: number) {
    const start = swipeStart.current;
    if (!start || visibleAds.length < 2) return;
    const dx = clientX - start.x;
    const dy = clientY - start.y;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy)) return;
    swipeStart.current = null;
    swiped.current = true;
    window.setTimeout(() => { swiped.current = false; }, 400);
    goTo((activeIndex + (dx < 0 ? 1 : -1) + visibleAds.length) % visibleAds.length);
  }

  function goTo(index: number) {
    setActiveIndex(index);
    setDisplayVersion((version) => version + 1);
  }

  return (
    <aside
      className="mx-auto mt-2 mb-4 w-full max-w-5xl px-3 pb-5 pt-2"
      aria-label={labels.space}
    >
      <div className="mb-3 text-center">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--upk-muted-fg)]">
          {labels.space}
        </span>
      </div>
      {/* Le cadre est calculé en CSS pur (unités de conteneur) : aucune mesure JavaScript,
          donc la même taille dès le premier affichage, sur tous les navigateurs. */}
      <div className="upk-ad-frame">
      <div
        onPointerDown={(event) => { swipeStart.current = { x: event.clientX, y: event.clientY }; }}
        onPointerMove={(event) => trySwipe(event.clientX, event.clientY)}
        onPointerUp={(event) => { trySwipe(event.clientX, event.clientY); swipeStart.current = null; }}
        onPointerCancel={() => { swipeStart.current = null; }}
        onClickCapture={(event) => { if (swiped.current) { event.preventDefault(); event.stopPropagation(); } }}
        className="upk-ad-stack relative mx-auto w-full touch-pan-y"
      >
        {stackCards.map(({ ad, index, offset }) => {
          const isActive = offset === 0;
          return (
            <div
              key={ad.id}
              ref={isActive ? mediaRef : undefined}
              className="upk-ad-stack-card absolute inset-y-0 overflow-hidden rounded-2xl bg-slate-950"
              data-offset={offset}
              aria-hidden={Math.abs(offset) > 1 ? true : undefined}
            >
              {isActive ? (
                ad.href ? (
                  <a href={ad.href} target="_blank" rel="noreferrer" className="absolute inset-0 block">
                    {media}
                  </a>
                ) : media
              ) : (
                <>
                  <img
                    src={previewSource(ad)}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full object-cover"
                    loading={Math.abs(offset) === 1 ? "eager" : "lazy"}
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                  {Math.abs(offset) === 1 && (
                    <button
                      type="button"
                      className="absolute inset-0 cursor-pointer"
                      onClick={() => goTo(index)}
                      aria-label={`${labels.show} : ${ad.title}`}
                    />
                  )}
                </>
              )}
              {isActive && ad.type === "video" && !videoHeld && (
                <>
                  {/* Couche transparente sur toute la vidéo (sauf la barre de commandes du bas) :
                      le lecteur vidéo capte les doigts, elle laisse donc glisser partout.
                      Un simple toucher lance ou met en pause. */}
                  <button
                    type="button"
                    onClick={() => {
                      const player = playerRef.current;
                      if (!player) return;
                      if (paused) void player.play().catch(() => undefined);
                      else player.pause();
                    }}
                    aria-label={paused ? labels.play : labels.pause}
                    className="absolute start-0 top-0 z-[5] h-[calc(100%-64px)] w-full touch-pan-y bg-transparent"
                  />
                  {paused && (
                    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[calc(50%-32px)] z-[6] flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-3xl text-white">▶</span>
                  )}
                </>
              )}
              {isActive && ad.type === "video" && !videoHeld && fullscreenSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-pressed={fullscreen}
                  data-testid="ad-video-fullscreen"
                  className="absolute bottom-3 start-3 z-10 flex h-10 items-center gap-2 rounded-full bg-black/70 px-4 text-sm font-semibold text-white shadow-lg"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
                  {fullscreen ? labels.exitFullscreen : labels.fullscreen}
                </button>
              )}
              {isActive && ad.type === "video" && !videoHeld && (
                <button
                  type="button"
                  onClick={() => {
                    const player = playerRef.current;
                    if (!player) return;
                    const next = !soundOn;
                    player.muted = !next;
                    setSoundOn(next);
                    if (next) void player.play().catch(() => undefined);
                  }}
                  aria-pressed={soundOn}
                  className="absolute bottom-3 end-3 z-10 flex h-10 items-center gap-2 rounded-full bg-black/70 px-4 text-sm font-semibold text-white shadow-lg"
                >
                  <span aria-hidden="true">{soundOn ? "🔊" : "🔇"}</span>
                  {soundOn ? labels.soundOff : labels.soundOn}
                </button>
              )}
            </div>
          );
        })}
      </div>
      </div>
      {approvedAds.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2" aria-label={labels.position}>
          {approvedAds.map((ad, index) => (
            <button
              key={ad.id}
              type="button"
              onClick={() => {
                const nextIndex = visibleAds.findIndex((item) => item.id === ad.id);
                setActiveIndex(nextIndex >= 0 ? nextIndex : 0);
                setDisplayVersion((version) => version + 1);
              }}
              aria-label={`${labels.show} ${index + 1}`}
              aria-current={activeAd.id === ad.id ? "true" : undefined}
              className={`h-1.5 rounded-full transition-all ${activeAd.id === ad.id ? "w-6 bg-[var(--upk-fg)]" : "w-1.5 bg-[var(--upk-muted-fg)]/40"}`}
            />
          ))}
        </div>
      )}
      <style>{`
        /* --peek : largeur réservée de chaque côté pour les cartes voisines. */
        .upk-ad-frame { container-type: inline-size; width: 100%; }
        .upk-ad-stack {
          --ratio: 0.5625; /* 9:16, identique pour toutes les annonces */
          --w: min(calc(100cqw - 2 * clamp(26px, 9cqw, 84px)), calc(min(520px, 72svh) * var(--ratio)));
          --peek: calc((100cqw - var(--w)) / 2);
          height: calc(var(--w) / var(--ratio));
        }
        .upk-ad-stack-card {
          left: 50%;
          width: var(--w);
          margin-left: calc(var(--w) / -2);
          z-index: 8;
          opacity: 0;
          pointer-events: none;
          box-shadow: 0 10px 28px rgba(15, 23, 42, .18);
          transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1), opacity 650ms ease, width 600ms ease, margin-left 600ms ease;
          will-change: transform, opacity;
        }
        .upk-ad-stack-card[data-offset="0"] { transform: none; opacity: 1; z-index: 10; pointer-events: auto; box-shadow: 0 14px 34px rgba(15, 23, 42, .26); }
        .upk-ad-stack-card[data-offset="-1"] { transform: translateX(calc(-1 * (var(--peek) - 2px + 6%))) scale(.88); opacity: 1; z-index: 9; pointer-events: auto; }
        .upk-ad-stack-card[data-offset="1"] { transform: translateX(calc(var(--peek) - 2px + 6%)) scale(.88); opacity: 1; z-index: 9; pointer-events: auto; }
        .upk-ad-stack-card[data-offset="-2"] { transform: translateX(-6%) scale(.8); }
        .upk-ad-stack-card[data-offset="2"] { transform: translateX(6%) scale(.8); }
        @media (prefers-reduced-motion: reduce) {
          .upk-ad-stack-card { transition: none; }
        }
      `}</style>
    </aside>
  );
}
