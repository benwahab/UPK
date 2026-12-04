import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

function getOrCreateId(storage: Storage, key: string): string {
  const current = storage.getItem(key);
  if (current && /^[a-zA-Z0-9-]{16,64}$/.test(current)) return current;
  const next = crypto.randomUUID();
  storage.setItem(key, next);
  return next;
}

export function AnalyticsTracker() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (!pathname || pathname.startsWith("/api/")) return;
    const excludedPath = new RegExp("^/(fr|en|ar)/(admin|connexion|mon-compte|espace-pro|espace-moderateur)(/|$)").test(pathname);

    let visitorId: string;
    let sessionId: string;
    try {
      visitorId = getOrCreateId(window.localStorage, "upk-analytics-visitor");
      sessionId = getOrCreateId(window.sessionStorage, "upk-analytics-session");
    } catch {
      return;
    }

    const send = (eventType: string, eventKey: string, eventValue?: string | number, pathOverride?: string) => {
      void fetch("/api/analytics/event", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          visitorId,
          sessionId,
          path: (pathOverride ?? pathname).slice(0, 180),
          eventType,
          eventKey,
          eventValue: eventValue === undefined ? undefined : String(eventValue),
        }),
      }).catch(() => undefined);
    };

    if (!excludedPath) try {
      const params = new URLSearchParams(window.location.search);
      const hasSentReferrer = window.sessionStorage.getItem("upk-analytics-referrer-sent") === "1";
      const campaignSource = params.get("utm_source") ?? "";
      const campaignMedium = params.get("utm_medium") ?? "";
      const campaignName = params.get("utm_campaign") ?? "";
      void fetch("/api/analytics/event", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          visitorId,
          sessionId,
          path: pathname.slice(0, 180),
          referrer: hasSentReferrer ? "" : document.referrer,
          campaignSource,
          campaignMedium,
          campaignName,
        }),
      }).catch(() => undefined);
      window.sessionStorage.setItem("upk-analytics-referrer-sent", "1");
    } catch {
      // Analytics must never interrupt navigation when storage is unavailable.
    }

    const startedAt = performance.now();
    let engagementSent = false;
    const sendEngagement = () => {
      if (engagementSent) return;
      engagementSent = true;
      const seconds = Math.max(0, Math.min(86400, Math.round((performance.now() - startedAt) / 1000)));
      if (!excludedPath && seconds >= 2) send("engagement", "time_on_page", seconds);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") sendEngagement();
    };
    const onPageHide = () => sendEngagement();
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (excludedPath || !(target instanceof Element)) return;
      const element = target.closest("a,button,[role='button'],[data-analytics-event]");
      if (!element) return;
      const customEvent = element.getAttribute("data-analytics-event");
      if (customEvent && /^[a-zA-Z0-9_-]{1,80}$/.test(customEvent)) {
        send("click", customEvent);
        return;
      }
      if (element instanceof HTMLAnchorElement) {
        send("click", element.origin === window.location.origin ? "internal_link" : "external_link");
      } else {
        send("click", "button");
      }
    };
    const onConversion = (event: Event) => {
      const detail = (event as CustomEvent<{ eventKey?: unknown }>).detail;
      if (detail && typeof detail.eventKey === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(detail.eventKey)) {
        send("conversion", detail.eventKey, undefined, "/");
      }
    };
    const onSubmit = (event: Event) => {
      const form = event.target;
      if (excludedPath || !(form instanceof HTMLFormElement)) return;
      if (form.querySelector("input[type='search'],input[name='q']")) send("search", "site_search");
    };

    if (!excludedPath) {
      document.addEventListener("click", onClick, true);
      document.addEventListener("submit", onSubmit, true);
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("pagehide", onPageHide);
    }
    window.addEventListener("upk-analytics-conversion", onConversion);

    return () => {
      if (!excludedPath) {
        sendEngagement();
        document.removeEventListener("click", onClick, true);
        document.removeEventListener("submit", onSubmit, true);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pagehide", onPageHide);
      }
      window.removeEventListener("upk-analytics-conversion", onConversion);
    };
  }, [pathname]);

  return null;
}
