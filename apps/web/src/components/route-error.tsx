import { isChunkLoadError } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect } from "react";
import { reloadOnceForChunkError } from "../lib/chunk-recovery";

function currentLocale() {
  if (typeof window === "undefined") return "fr" as const;
  const first = window.location.pathname.split("/")[1];
  return first === "en" || first === "ar" ? first : ("fr" as const);
}

/** Écran d'erreur de page : recharge seul après un déploiement, sinon propose de réessayer. */
export function RouteError({ error }: { error: unknown }) {
  const chunk = isChunkLoadError(error);
  useEffect(() => {
    if (chunk) reloadOnceForChunkError();
  }, [chunk]);
  const locale = currentLocale();
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center" role="alert" data-testid="route-error">
      <p className="text-base font-semibold">{t(locale, "common.errorNetwork")}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-5 inline-flex h-11 items-center rounded-full bg-[var(--upk-primary)] px-6 text-sm font-semibold text-white"
      >
        {t(locale, "common.retry")}
      </button>
    </main>
  );
}
