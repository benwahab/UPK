import { useEffect, useRef, useState } from "react";

type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean };

type StreamPlayer = {
  addEventListener: (event: "ended" | "error", listener: () => void) => void;
  play: () => Promise<void>;
  muted: boolean;
  controls: boolean;
};
declare global {
  interface Window {
    Stream?: (iframe: HTMLIFrameElement) => StreamPlayer;
  }
}

export function AdCarousel({ ads = [] }: { ads?: Ad[] }) {
  const visibleAds = ads.filter((ad) => ad.active);
  const [activeIndex, setActiveIndex] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const activeAd = visibleAds[activeIndex];

  useEffect(() => {
    if (activeIndex >= visibleAds.length) setActiveIndex(0);
  }, [activeIndex, visibleAds.length]);

  useEffect(() => {
    if (!activeAd || activeAd.type !== "image" || visibleAds.length < 2) return;
    const timeout = window.setTimeout(() => {
      setActiveIndex((index) => (index + 1) % visibleAds.length);
    }, 10_000);
    return () => window.clearTimeout(timeout);
  }, [activeAd, activeIndex, visibleAds.length]);

  useEffect(() => {
    if (!activeAd || activeAd.type !== "video") return;
    let disposed = false;
    let attached = false;
    const attach = () => {
      if (disposed || attached || !iframeRef.current || !window.Stream) return;
      attached = true;
      const player = window.Stream(iframeRef.current);
      player.muted = true;
      player.controls = false;
      player.addEventListener("ended", () => {
        if (!disposed) setActiveIndex((index) => (index + 1) % visibleAds.length);
      });
      player.addEventListener("error", () => {
        if (!disposed) setActiveIndex((index) => (index + 1) % visibleAds.length);
      });
      void player.play().catch(() => undefined);
    };
    if (window.Stream) {
      attach();
    } else {
      let script = document.querySelector<HTMLScriptElement>('script[data-upk-stream-sdk="true"]');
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
      iframe?.removeEventListener("load", attach);
    };
  }, [activeAd, visibleAds.length]);

  if (visibleAds.length === 0 || !activeAd) return null;

  const media = activeAd.type === "video" ? (
    <iframe
      key={activeAd.uid}
      ref={iframeRef}
      title={activeAd.title}
      src={`https://iframe.videodelivery.net/${encodeURIComponent(activeAd.uid)}?autoplay=true&muted=true&controls=false&preload=true`}
      className="absolute inset-0 h-full w-full border-0"
      allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
      allowFullScreen
      loading="eager"
    />
  ) : (
    <img
      key={activeAd.id}
      src={activeAd.src}
      alt={activeAd.alt || activeAd.title}
      className="absolute inset-0 h-full w-full object-contain"
      loading="eager"
      decoding="async"
    />
  );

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
      <div className="relative mx-auto w-full max-w-4xl">
        <div aria-hidden="true" className="absolute inset-x-5 -top-2 h-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-muted)]/70 shadow-sm" />
        <div aria-hidden="true" className="absolute inset-x-2 -top-1 h-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] shadow-sm" />
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[var(--upk-border)] bg-black shadow-lg">
          {activeAd.href ? (
            <a href={activeAd.href} target="_blank" rel="noreferrer" className="absolute inset-0 block">
              {media}
            </a>
          ) : media}
        </div>
      </div>
      {visibleAds.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2" aria-label="Position dans les annonces">
          {visibleAds.map((ad, index) => (
            <button
              key={ad.id}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`Afficher la publicité ${index + 1}`}
              aria-current={index === activeIndex ? "true" : undefined}
              className={`h-1.5 rounded-full transition-all ${index === activeIndex ? "w-6 bg-[var(--upk-fg)]" : "w-1.5 bg-[var(--upk-muted-fg)]/40"}`}
            />
          ))}
        </div>
      )}
    </aside>
  );
}
