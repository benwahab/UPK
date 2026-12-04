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
    if (/^\/(fr|en|ar)\/(admin|connexion|mon-compte|espace-pro|espace-moderateur)(\/|$)/.test(pathname)) return;

    try {
      const visitorId = getOrCreateId(window.localStorage, "upk-analytics-visitor");
      const sessionId = getOrCreateId(window.sessionStorage, "upk-analytics-session");
      const hasSentReferrer = window.sessionStorage.getItem("upk-analytics-referrer-sent") === "1";
      const payload = {
        visitorId,
        sessionId,
        path: pathname.slice(0, 180),
        referrer: hasSentReferrer ? "" : document.referrer,
      };
      window.sessionStorage.setItem("upk-analytics-referrer-sent", "1");
      void fetch("/api/analytics/event", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => undefined);
    } catch {
      // Analytics must never interrupt navigation when storage is unavailable.
    }
  }, [pathname]);

  return null;
}
