import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";

export function SiteFooter({ locale }: { locale: Locale }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const onHome = pathname === `/${locale}` || pathname === `/${locale}/`;
  const socials = useQuery({ queryKey: ["site-content"], queryFn: async () => { const response = await fetch("/api/partners"); if (!response.ok) throw new Error("Impossible de charger les liens sociaux."); return response.json() as Promise<{ socials: { facebook: string; tiktok: string; instagram: string; whatsapp: string } }>; }, staleTime: 60_000 }).data?.socials ?? { facebook: "", tiktok: "", instagram: "", whatsapp: "" };
  const linkClass = "py-1 hover:text-[var(--upk-fg)] hover:underline";
  return (
    <footer className="border-t border-[var(--upk-border)] px-4 pb-1 pt-1.5 text-[11px] leading-tight text-[var(--upk-muted-fg)]">
      <nav
        className="mx-auto flex max-w-3xl flex-wrap justify-center gap-x-5"
        aria-label={t(locale, "footer.legal")}
      >
        {!onHome && (
          <>
            <Link to="/$locale" params={{ locale }} className={linkClass}>
              {t(locale, "nav.search")}
            </Link>
            <Link to="/$locale/contribuer" params={{ locale }} className={linkClass}>
              {t(locale, "footer.contribute")}
            </Link>
          </>
        )}
        <Link to="/$locale/a-propos" params={{ locale }} className={linkClass}>
          {t(locale, "footer.about")}
        </Link>
        <a href={`/${locale}/partenaires`} className={linkClass}>{locale === "ar" ? "شركاؤنا" : locale === "en" ? "Our partners" : "Nos partenaires"}</a>
        <Link to="/$locale/contact" params={{ locale }} className={linkClass}>
          {t(locale, "nav.contact")}
        </Link>
        <Link to="/$locale/confidentialite" params={{ locale }} className={linkClass}>
          {t(locale, "nav.privacy")}
        </Link>
        <Link to="/$locale/conditions" params={{ locale }} className={linkClass}>
          {t(locale, "nav.terms")}
        </Link>
        {!onHome && (
          <Link to="/$locale/connexion" params={{ locale }} className={linkClass}>
            {t(locale, "nav.login")}
          </Link>
        )}
      </nav>
      <p className="mt-0.5 text-center">
        {t(locale, "footer.copyright").replace("{year}", String(new Date().getFullYear()))}
      </p>
      <p className="mt-1 text-center">{t(locale, "footer.attribution")}</p>
      <nav aria-label={locale === "ar" ? "الشبكات الاجتماعية" : locale === "en" ? "Social networks" : "Réseaux sociaux"} className="mx-auto mt-3 flex items-center justify-center gap-5 pb-2">
        <SocialLink label="Facebook" href={socials.facebook}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="#fff" d="M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V21h3.4Z"/></svg>
        </SocialLink>
        <SocialLink label="TikTok" href={socials.tiktok}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7">
            <path fill="#25F4EE" d="M19.6 7.1a5.4 5.4 0 0 1-3.3-1.1 5.5 5.5 0 0 1-1.9-2.8h-3.2v12.1a2.6 2.6 0 1 1-2.6-2.6c.3 0 .6 0 .9.1V9.5a6 6 0 0 0-.9-.1 5.8 5.8 0 1 0 5.8 5.8V9.1a8.6 8.6 0 0 0 5.2 1.7V7.6c0-.1 0-.3 0-.5Z" transform="translate(-1 0.5)"/>
            <path fill="#FE2C55" d="M19.6 7.1a5.4 5.4 0 0 1-3.3-1.1 5.5 5.5 0 0 1-1.9-2.8h-3.2v12.1a2.6 2.6 0 1 1-2.6-2.6c.3 0 .6 0 .9.1V9.5a6 6 0 0 0-.9-.1 5.8 5.8 0 1 0 5.8 5.8V9.1a8.6 8.6 0 0 0 5.2 1.7V7.6c0-.1 0-.3 0-.5Z" transform="translate(0.7 -0.2)"/>
            <path fill="#111" d="M19.6 7.1a5.4 5.4 0 0 1-3.3-1.1 5.5 5.5 0 0 1-1.9-2.8h-3.2v12.1a2.6 2.6 0 1 1-2.6-2.6c.3 0 .6 0 .9.1V9.5a6 6 0 0 0-.9-.1 5.8 5.8 0 1 0 5.8 5.8V9.1a8.6 8.6 0 0 0 5.2 1.7V7.6c0-.1 0-.3 0-.5Z"/>
          </svg>
        </SocialLink>
        <SocialLink label="Instagram" href={socials.instagram}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7">
            <defs><linearGradient id="upk-instagram-gradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor="#FFDC80"/><stop offset="45%" stopColor="#F77737"/><stop offset="70%" stopColor="#E1306C"/><stop offset="100%" stopColor="#833AB4"/></linearGradient></defs>
            <rect x="1" y="1" width="22" height="22" rx="6" fill="url(#upk-instagram-gradient)"/>
            <rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="#fff" strokeWidth="1.8"/>
            <circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" strokeWidth="1.8"/>
            <circle cx="17" cy="7.2" r="1.1" fill="#fff"/>
          </svg>
        </SocialLink>
        <SocialLink label="WhatsApp Business" href={socials.whatsapp}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7">
            <circle cx="12" cy="12" r="12" fill="#25D366"/>
            <path fill="#fff" d="M12.05 4.2a7.55 7.55 0 0 0-6.48 11.43L4.5 19.5l3.96-1.04a7.56 7.56 0 1 0 3.59-14.26Zm0 13.72a6.16 6.16 0 0 1-3.14-.86l-.23-.14-2.35.62.63-2.29-.15-.24a6.17 6.17 0 1 1 5.24 2.91Zm3.39-4.62c-.19-.1-1.13-.56-1.3-.62-.18-.07-.3-.1-.43.1-.13.19-.5.62-.61.75-.11.13-.22.15-.41.05-.19-.1-.8-.3-1.52-.95-.56-.5-.94-1.12-1.05-1.31-.11-.2-.01-.3.08-.4.09-.08.19-.22.29-.33.1-.11.13-.19.19-.32.06-.13.03-.24-.02-.33-.05-.1-.43-1.03-.59-1.41-.15-.37-.31-.32-.43-.33h-.37c-.13 0-.33.05-.5.24-.17.19-.66.65-.66 1.58s.68 1.83.77 1.96c.1.13 1.34 2.05 3.25 2.87.45.19.8.31 1.07.4.45.14.86.12 1.19.07.36-.05 1.13-.46 1.29-.9.16-.44.16-.82.11-.9-.05-.08-.17-.13-.36-.23Z"/>
          </svg>
        </SocialLink>
      </nav>
    </footer>
  );
}

function SocialLink({ label, href, children }: { label: string; href: string; children: ReactNode }) {
  const className = "flex size-10 items-center justify-center rounded-full border border-[var(--upk-border)] bg-white transition-transform hover:scale-105";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" aria-label={label} className={className}>{children}</a>
  ) : (
    <span aria-label={label} title={label} className={className}>{children}</span>
  );
}