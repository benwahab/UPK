/*
 * Page de maintenance « Circuit » (maquette validée par le propriétaire).
 * HTML autonome, sans JavaScript : la langue se choisit par le paramètre `?lang=`.
 */
export type MaintenanceLocale = "fr" | "en" | "ar";

const COPY = {
  fr: {
    title: "Mise à niveau en cours",
    body: "UPK est momentanément indisponible pendant une opération de maintenance. Nous serons de retour très bientôt.",
    messages: ["mise à jour du système", "vérification des services", "merci de votre patience"],
    cta: "Visiter notre site web",
  },
  en: {
    title: "Upgrade in progress",
    body: "UPK is briefly unavailable while we carry out maintenance. We will be back very soon.",
    messages: ["updating the system", "checking services", "thank you for your patience"],
    cta: "Visit our website",
  },
  ar: {
    title: "التحديث جارٍ",
    body: "تطبيق UPK غير متاح مؤقتًا بسبب أعمال الصيانة. سنعود قريبًا جدًا.",
    messages: ["تحديث النظام", "التحقق من الخدمات", "شكرًا على صبركم"],
    cta: "زوروا موقعنا",
  },
};

const LINK = "https://www.universpk.com";
const LOGO = "/upk-logo.png";

const TRACKS = [
  "M60 20H130L171 61V120",
  "M296 30H212L171 71V120",
  "M34 85H70L110 125V145",
  "M20 168H110",
  "M40 260L90 210V190H110",
  "M308 90H272L232 130V145",
  "M322 168H232",
  "M302 265L252 215V190H232",
  "M105 280V260L150 215",
  "M237 280V260L192 215",
];
const PULSE_DELAYS = [1, 1.5, 2, 1.2, 2.6, 1.8, 2.3, 1.1, 2.9, 1.4];
const NODES = [
  [44, 4],
  [280, 14],
  [18, 69],
  [4, 152],
  [24, 244],
  [292, 74],
  [306, 152],
  [286, 249],
];
const ICONS = [
  "M51 13h18v14H51zM51 17h18",
  "M290 24h12v14h-12zM295 35h2",
  "M30 82a4 4 0 1 0 8 0a4 4 0 1 0-8 0M27 93c2-7 12-7 14 0",
  "M17 163l-5 5 5 5M23 163l5 5-5 5",
  "M34 267v-7M40 267v-13M46 267v-10",
  "M302 90l6-8 8 1 1 8-8 6z",
  "M314 164h16v10h-16zM318 164v-4h8v4",
  "M295 265l5 5 10-10",
];

const STYLE = `*{box-sizing:border-box}
html{background:#0b0a0c}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;justify-content:center;overflow-x:hidden;background-color:#0b0a0c;background-image:radial-gradient(#2a2530 1px,transparent 1.5px);background-size:22px 22px;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;animation:pan 12s linear infinite}
main{width:100%;max-width:420px;padding:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}
header{width:100%;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
.badge{display:flex;align-items:center;gap:8px;border:1px solid #38303a;background:#151317;border-radius:99px;padding:8px 14px;font-size:11px;font-weight:700;letter-spacing:.14em}
.dot{width:8px;height:8px;border-radius:50%;background:#ff6b35;animation:blink 1.2s ease-in-out infinite}
nav{display:flex;gap:4px}
nav a{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border:1px solid #38303a;border-radius:99px;background:#151317;color:#fff;font-size:12px;font-weight:700;text-decoration:none}
nav a[aria-current]{background:#ff6b35;color:#160a04}
.circuit{display:block;width:100%;max-width:342px;height:auto;overflow:visible}
.trace{stroke-dasharray:1;animation:draw 1.2s ease both}
.pulse{stroke-dasharray:.1 1.9;stroke-dashoffset:.1;opacity:0;animation:flow 2.4s linear infinite}
.node{animation:node 2.4s ease-in-out infinite}
.pins{animation:blink 1.2s ease-in-out infinite}
.halo{transform-origin:171px 167px;animation:halo 2.4s ease-out infinite}
.chip{transform-origin:171px 167px;animation:chip 2.4s ease-in-out infinite}
h1{margin:0;font-size:clamp(30px,9vw,38px);line-height:1.15;font-weight:800}
p{margin:0;font-size:15px;line-height:1.6;color:#b4b2ba}
.messages{display:grid;font-family:ui-monospace,Menlo,monospace;font-size:13px;color:#ff8a5c}
.messages span{grid-area:1/1;opacity:0;animation:msg 7.5s ease-in-out infinite}
.messages span:first-child{opacity:1}
.bar{display:flex;gap:5px;width:230px;height:6px;direction:ltr}
.bar i{flex:1;border-radius:3px;background:#ff6b35;animation:seg 1.8s ease-in-out infinite}
.cta{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:56px;border-radius:99px;background:#ff6b35;color:#160a04;font-size:16px;font-weight:800;text-decoration:none}
.cta::after{content:"";position:absolute;top:0;bottom:0;width:70px;left:-100px;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);animation:shine 3.4s 1.5s ease-in-out infinite}
[dir=rtl] .arrow{display:inline-block;transform:scaleX(-1)}
[dir=rtl] .badge{direction:ltr}
[dir=rtl] .messages{font-family:inherit}
a:focus-visible{outline:3px solid #fff;outline-offset:3px}
.up{animation:up .8s ease both}
@keyframes pan{to{background-position:0 220px}}
@keyframes draw{from{stroke-dashoffset:1}}
@keyframes flow{0%{stroke-dashoffset:.1;opacity:1}100%{stroke-dashoffset:-1;opacity:1}}
@keyframes node{0%,100%{stroke:#38303a}50%{stroke:#ff6b35}}
@keyframes halo{from{transform:scale(1);opacity:.8}to{transform:scale(1.55);opacity:0}}
@keyframes chip{50%{transform:scale(1.04);filter:drop-shadow(0 0 18px rgba(255,107,53,.8))}}
@keyframes blink{50%{opacity:.3}}
@keyframes up{from{transform:translateY(20px);opacity:0}}
@keyframes msg{0%{opacity:0;transform:translateY(8px)}5%,28%{opacity:1;transform:none}33%,100%{opacity:0;transform:translateY(-8px)}}
@keyframes seg{0%,100%{opacity:.18}40%{opacity:1}}
@keyframes shine{60%,100%{left:120%}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important}}`;

function circuit(): string {
  const tracks = TRACKS.map((d) => `<path class="trace" pathLength="1" d="${d}"/>`).join("");
  const pulses = TRACKS.map(
    (d, i) =>
      `<path class="pulse" pathLength="1" d="${d}" style="animation-delay:${PULSE_DELAYS[i]}s"/>`,
  ).join("");
  const nodes = NODES.map(
    ([x, y], i) =>
      `<rect class="node" x="${x}" y="${y}" width="32" height="32" rx="9" style="animation-delay:${(i * 0.3).toFixed(1)}s"/>`,
  ).join("");
  const icons = ICONS.map((d) => `<path d="${d}"/>`).join("");
  return `<svg class="circuit" viewBox="0 0 342 300" fill="none" role="img" aria-label="UPK" direction="ltr">
<g stroke="#38303a" stroke-width="1.5">${tracks}</g>
<g stroke="#ff6b35" stroke-width="3" stroke-linecap="round">${pulses}</g>
<path class="pins" stroke="#ff6b35" stroke-width="3" d="M133 120v-9M152 120v-9M190 120v-9M209 120v-9M133 215v9M171 215v9M209 215v9M110 135h-9M110 156h-9M110 180h-9M110 202h-9M232 135h9M232 156h9M232 180h9M232 202h9"/>
<g fill="#151317" stroke="#38303a" stroke-width="1.5">${nodes}</g>
<g stroke="#d7d3da" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons}</g>
<rect class="halo" x="110" y="120" width="122" height="95" rx="18" stroke="#ff6b35" stroke-width="2"/>
<g class="chip"><rect x="110" y="120" width="122" height="95" rx="18" fill="#1c1416" stroke="#ff6b35" stroke-width="1.5"/><image href="${LOGO}" x="125" y="148" width="92" height="39"/></g>
</svg>`;
}

export function maintenanceHtml(locale: MaintenanceLocale): string {
  const copy = COPY[locale];
  const rtl = locale === "ar";
  const languages = (
    [
      ["fr", "FR", "Français"],
      ["en", "EN", "English"],
      ["ar", "ع", "العربية"],
    ] as const
  )
    .map(
      ([code, label, name]) =>
        `<a href="?lang=${code}" hreflang="${code}" aria-label="${name}"${code === locale ? ' aria-current="true"' : ""}>${label}</a>`,
    )
    .join("");
  const messages = copy.messages
    .map((message, i) => `<span style="animation-delay:${i * 2.5}s">&gt; ${message}</span>`)
    .join("");
  const segments = Array.from(
    { length: 12 },
    (_, i) => `<i style="animation-delay:${(i * 0.15).toFixed(2)}s"></i>`,
  ).join("");

  return `<!doctype html>
<html lang="${locale}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0b0a0c">
<title>${copy.title} — UPK</title>
<style>
${STYLE}
</style>
</head>
<body><main>
<header><span class="badge"><span class="dot"></span>UPK · UNIVERS PK</span><nav dir="ltr">${languages}</nav></header>
${circuit()}
<h1 class="up">${copy.title}</h1>
<p class="up">${copy.body}</p>
<div class="messages">${messages}</div>
<div class="bar" aria-hidden="true">${segments}</div>
<a class="cta" href="${LINK}">${copy.cta} <span class="arrow" aria-hidden="true">↗</span></a>
</main></body>
</html>`;
}
