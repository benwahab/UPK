import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useRef, useState } from "react";

type TurnstileOptions = {
  sitekey: string;
  callback: (token: string) => void;
  "error-callback"?: (code: string) => boolean | void;
  "timeout-callback"?: () => void;
  "expired-callback"?: () => void;
  theme?: "light" | "dark" | "auto";
  language?: string;
  retry?: "auto" | "never";
  "retry-interval"?: number;
  "refresh-expired"?: "auto" | "manual" | "never";
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_ID = "cf-turnstile-script";

export function TurnstileWidget({
  locale,
  onToken,
}: {
  locale: Locale;
  onToken: (token: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
  const [attempt, setAttempt] = useState(0);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!siteKey || !container.current) return;
    let widgetId: string | undefined;
    let cancelled = false;

    const render = () => {
      if (cancelled || !container.current || !window.turnstile) return;
      widgetId = window.turnstile.render(container.current, {
        sitekey: siteKey,
        callback: (token) => {
          setErrorCode(null);
          onToken(token);
        },
        // Cloudflare relance seul plusieurs fois (réseau lent). Si l'échec
        // persiste, on affiche le code d'erreur et un bouton « Réessayer ».
        "error-callback": (code) => {
          onToken("");
          setErrorCode(String(code || "inconnu"));
          return true;
        },
        "timeout-callback": () => onToken(""),
        "expired-callback": () => onToken(""),
        theme: "auto",
        language: locale,
        retry: "auto",
        "retry-interval": 4000,
        "refresh-expired": "auto",
      });
    };

    if (window.turnstile) {
      render();
    } else {
      let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", render);
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [onToken, siteKey, locale, attempt]);

  if (!siteKey) {
    return (
      <p className="text-sm text-[var(--upk-muted-fg)]">
        {t(locale, "contribute.turnstileUnavailable")}
      </p>
    );
  }

  return (
    <div>
      <div
        key={attempt}
        ref={container}
        className="min-h-[65px]"
        aria-label={t(locale, "contribute.turnstile")}
      />
      {errorCode && (
        <div role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          <p>{t(locale, "contribute.turnstileError").replace("{code}", errorCode)}</p>
          <button
            type="button"
            className="mt-2 rounded-lg border border-[var(--upk-border)] px-3 py-1.5 font-medium"
            onClick={() => {
              setErrorCode(null);
              setAttempt((value) => value + 1);
            }}
          >
            {t(locale, "contribute.turnstileRetry")}
          </button>
        </div>
      )}
    </div>
  );
}
