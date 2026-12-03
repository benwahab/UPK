import type { Locale } from "@upk/domain";
const copy = {
 fr: { title: "Maintenance en cours", text: "UPK est momentanément indisponible pendant une opération de maintenance. Nous serons de retour très bientôt.", note: "Merci de votre patience." },
 en: { title: "Under maintenance", text: "UPK is temporarily unavailable while we carry out maintenance. We will be back very soon.", note: "Thank you for your patience." },
 ar: { title: "الصيانة جارية", text: "منصة UPK غير متاحة مؤقتًا أثناء أعمال الصيانة. سنعود قريبًا جدًا.", note: "شكرًا لصبركم." },
};
export function MaintenancePage({ locale }: { locale: Locale }) {
 const t = copy[locale];
 return <main dir={locale === "ar" ? "rtl" : "ltr"} className="grid min-h-svh place-items-center overflow-hidden bg-white px-5 py-12 text-slate-950">
  <div className="relative w-full max-w-2xl text-center">
   <div className="absolute -left-28 -top-32 size-72 rounded-full bg-[#ff1744]/10 blur-3xl" /><div className="absolute -right-24 top-40 size-64 rounded-full bg-slate-200/70 blur-3xl" />
   <div className="relative mx-auto mb-10 flex size-28 items-center justify-center rounded-[2rem] bg-gradient-to-br from-[#ff1744] to-[#b9002c] text-white shadow-xl shadow-red-200"><svg viewBox="0 0 64 64" className="size-14" fill="none" stroke="currentColor" strokeWidth="3"><path d="M25 8a17 17 0 0 0 21 21L28 47a9 9 0 1 1-13-13l18-18A17 17 0 0 0 25 8Z" strokeLinecap="round" strokeLinejoin="round"/><path d="m39 39 12 12" strokeLinecap="round"/></svg></div>
   <div className="relative inline-flex rounded-full border border-[#ff1744]/20 bg-[#fff1f4] px-4 py-2 text-xs font-bold uppercase tracking-[.18em] text-[#c4002f]">UPK · UNIVERS PK</div>
   <h1 className="relative mt-6 text-4xl font-black tracking-tight sm:text-6xl">{t.title}</h1>
   <p className="relative mx-auto mt-5 max-w-xl text-base leading-8 text-slate-600 sm:text-lg">{t.text}</p>
   <p className="relative mt-3 font-semibold text-[#c4002f]">{t.note}</p>
   <div className="relative mx-auto mt-10 h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-100"><div className="h-full w-2/3 animate-pulse rounded-full bg-[#ff1744]" /></div>
   <p className="relative mt-10 text-xs font-medium tracking-wide text-slate-400">UPK · UNIVERS PK</p>
  </div>
 </main>;
}
