import { useState, type InputHTMLAttributes } from "react";
import type { Locale } from "@upk/domain";

const labels: Record<Locale, { show: string; hide: string }> = {
  fr: { show: "Afficher le mot de passe", hide: "Masquer le mot de passe" },
  en: { show: "Show password", hide: "Hide password" },
  ar: { show: "إظهار كلمة المرور", hide: "إخفاء كلمة المرور" },
};

export function PasswordInput({
  locale = "fr",
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { locale?: Locale }) {
  const [visible, setVisible] = useState(false);
  const t = labels[locale];
  return (
    <span className="relative block w-full">
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`w-full ${locale === "ar" ? "ps-11" : "pe-11"} ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? t.hide : t.show}
        aria-pressed={visible}
        title={visible ? t.hide : t.show}
        className={`absolute inset-y-0 ${locale === "ar" ? "start-0" : "end-0"} inline-flex w-11 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--upk-primary)]`}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
            <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.2-2.3 3.3" />
            <path d="M6.2 6.2C4.3 7.5 3 9.5 2.5 12c1 2.5 4.5 7 9.5 7 1.2 0 2.3-.3 3.3-.7" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </span>
  );
}
