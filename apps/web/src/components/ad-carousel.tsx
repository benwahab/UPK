import { useEffect, useMemo, useRef, useState } from "react";

type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string; priority?: boolean };

type StreamPlayer = {
  addEventListener: (event: "play" | "ended" | "error", listener: () => void) => void;
  play: () => Promise<void>;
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

export function AdCarousel({ ads = [] }: { ads?: Ad[] }) {
  const approvedAds = useMemo(() => ads.filter((ad) => ad.active && ad.approved !== false).sort((a, b) => Number(b.type === "video" && b.priority === true) - Number(a.type === "video" && a.priority === true)), [ads]);
  const visibleAds = useMemo(() => {
    const priorityAd = approvedAds.find((ad) => ad.type === "video" && ad.priority === true);
    if (!priorityAd) return buildWeightedRotation(approvedAds);
    return [priorityAd, ...buildWeightedRotation(approvedAds.filter((ad) => ad.id !== priorityAd.id))];
  }, [approvedAds]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [displayVersion, setDisplayVersion] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const activeAd = visibleAds[activeIndex];

  useEffect(() => {
    if (activeIndex >= visibleAds.length) setActiveIndex(0);
  }, [activeIndex, visibleAds.length]);

  useEffect(() => {
    if (!activeAd || activeAd.type !== "image" || visibleAds.length < 2) return;
    const timeout = window.setTimeout(() => {
      setActiveIndex((index) => (index + 1) % visibleAds.length);
      setDisplayVersion((version) => version + 1);
    }, 10_000);
    return () => window.clearTimeout(timeout);
  }, [activeAd, activeIndex, visibleAds.length]);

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
    if (!activeAd || activeAd.type !== "video") return;
    let disposed = false;
    let attached = false;
    const attach = () => {
      if (disposed || attached || !iframeRef.current || !window.Stream) return;
      attached = true;
      const player = window.Stream(iframeRef.current);
      player.muted = true;
      player.controls = true;
      player.addEventListener("play", () => {
        if (!disposed) recordAdEvent(activeAd.id, "play");
      });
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
      script?.removeEventListener("load", attach);
      iframe?.removeEventListener("load", attach);
    };
  }, [activeAd, visibleAds.length, displayVersion]);

  if (visibleAds.length === 0 || !activeAd) return null;

  const media = activeAd.type === "video" ? (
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
      className="absolute inset-0 h-full w-full object-contain"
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

  function goTo(index: number) {
    setActiveIndex(index);
    setDisplayVersion((version) => version + 1);
  }

  return (
    <aside
      className="mx-auto mt-auto mb-14 w-full max-w-5xl px-3 pb-5 pt-5"
      aria-label="Espace publicitaire"
    >
      <div className="mb-3 text-center">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--upk-muted-fg)]">
          Espace publicitaire
        </span>
      </div>
      <div className="upk-ad-stack relative mx-auto h-[min(72vh,520px)] min-h-[340px] w-full">
        {stackCards.map(({ ad, index, offset }) => {
          const isActive = offset === 0;
          return (
            <div
              key={ad.id}
              ref={isActive ? mediaRef : undefined}
              className="upk-ad-stack-card absolute inset-y-0 overflow-hidden rounded-2xl border border-gray-200 bg-white"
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
                    className="absolute inset-0 h-full w-full object-contain"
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
                      aria-label={`Afficher la publicité : ${ad.title}`}
                    />
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      {approvedAds.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2" aria-label="Position dans les annonces">
          {approvedAds.map((ad, index) => (
            <button
              key={ad.id}
              type="button"
              onClick={() => {
                const nextIndex = visibleAds.findIndex((item) => item.id === ad.id);
                setActiveIndex(nextIndex >= 0 ? nextIndex : 0);
                setDisplayVersion((version) => version + 1);
              }}
              aria-label={`Afficher la publicité ${index + 1}`}
              aria-current={activeAd.id === ad.id ? "true" : undefined}
              className={`h-1.5 rounded-full transition-all ${activeAd.id === ad.id ? "w-6 bg-[var(--upk-fg)]" : "w-1.5 bg-[var(--upk-muted-fg)]/40"}`}
            />
          ))}
        </div>
      )}
      <style>{`
        /* --peek : largeur réservée de chaque côté pour les cartes voisines. */
        .upk-ad-stack { --peek: clamp(26px, 9vw, 84px); }
        .upk-ad-stack-card {
          left: var(--peek);
          right: var(--peek);
          z-index: 8;
          opacity: 0;
          pointer-events: none;
          box-shadow: 0 10px 28px rgba(15, 23, 42, .18);
          transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1), opacity 650ms ease;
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
