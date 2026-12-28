import { cardinalLabel, headingFromOrientation, smoothHeading } from "@upk/domain";
import type { Map as MapLibreMap } from "maplibre-gl";

type Lang = "fr" | "en" | "ar";
const TEXT = {
  fr: { on: "Activer la boussole", off: "Désactiver la boussole", follow: "La carte suit le téléphone", unfollow: "Carte fixe, nord en haut", unavailable: "Boussole indisponible sur cet appareil", denied: "Autorisation de la boussole refusée", heading: "Cap" },
  en: { on: "Turn on compass", off: "Turn off compass", follow: "Map follows the phone", unfollow: "Fixed map, north up", unavailable: "Compass not available on this device", denied: "Compass permission denied", heading: "Heading" },
  ar: { on: "تشغيل البوصلة", off: "إيقاف البوصلة", follow: "الخريطة تتبع الهاتف", unfollow: "خريطة ثابتة، الشمال للأعلى", unavailable: "البوصلة غير متاحة على هذا الجهاز", denied: "تم رفض إذن البوصلة", heading: "الاتجاه" },
} as const;

type OrientationEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type IosOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

const BUTTON_CSS = "display:block;width:29px;height:29px;padding:0;border:0;background:transparent;cursor:pointer;touch-action:manipulation";

/** Boussole en temps réel : aiguille du cap du téléphone, et option « la carte suit le téléphone ». */
export class CompassControl {
  private map: MapLibreMap | null = null;
  private container = document.createElement("div");
  private compassButton = document.createElement("button");
  private followButton = document.createElement("button");
  private label = document.createElement("div");
  private needle: SVGGElement | null = null;
  private north: SVGGElement | null = null;
  private heading: number | null = null;
  private active = false;
  private follow = false;
  private lang: Lang;
  private listenerEvent: "deviceorientationabsolute" | "deviceorientation" | null = null;

  constructor() {
    const lang = document.documentElement.lang.slice(0, 2);
    this.lang = lang === "en" || lang === "ar" ? lang : "fr";
  }

  onAdd(map: MapLibreMap): HTMLElement {
    this.map = map;
    this.container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    this.compassButton.type = "button";
    this.compassButton.style.cssText = BUTTON_CSS;
    this.compassButton.innerHTML =
      `<svg viewBox="-14 -14 28 28" width="29" height="29" aria-hidden="true">` +
      `<circle r="12" fill="none" stroke="#6b7280" stroke-width="1.5"/>` +
      `<g data-north><text y="-5" text-anchor="middle" font-size="8" font-weight="700" fill="#dc2626" font-family="sans-serif">N</text></g>` +
      `<g data-needle style="display:none"><path d="M0 -9 L3 3 L0 1 L-3 3 Z" fill="#1677ff"/></g></svg>`;
    this.needle = this.compassButton.querySelector("[data-needle]");
    this.north = this.compassButton.querySelector("[data-north]");
    this.followButton.type = "button";
    this.followButton.style.cssText = `${BUTTON_CSS};display:none;border-top:1px solid #ddd`;
    this.followButton.innerHTML = `<svg viewBox="0 0 24 24" width="29" height="29" aria-hidden="true"><path d="M12 4l5 14-5-3-5 3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    this.label.style.cssText = "display:none;font:600 11px sans-serif;text-align:center;padding:2px 0;color:#111;background:#fff";
    this.label.setAttribute("aria-live", "off");
    for (const child of [this.compassButton, this.followButton, this.label]) this.container.appendChild(child);
    this.refreshText();
    this.compassButton.addEventListener("click", () => void this.toggle());
    this.followButton.addEventListener("click", () => this.toggleFollow());
    map.on("rotate", this.render);
    // Une rotation faite à la main par l'utilisateur coupe le suivi automatique.
    map.on("rotatestart", (event: { originalEvent?: unknown }) => { if (event.originalEvent && this.follow) this.setFollow(false, false); });
    return this.container;
  }

  onRemove(): void {
    this.stop();
    this.map?.off("rotate", this.render);
    this.container.remove();
    this.map = null;
  }

  private refreshText() {
    const t = TEXT[this.lang];
    this.compassButton.title = this.compassButton.ariaLabel = this.active ? t.off : t.on;
    this.followButton.title = this.followButton.ariaLabel = this.follow ? t.unfollow : t.follow;
    this.followButton.style.color = this.follow ? "#1677ff" : "#374151";
  }

  private render = () => {
    const bearing = this.map?.getBearing() ?? 0;
    this.north?.setAttribute("transform", `rotate(${-bearing})`);
    if (this.heading !== null && this.needle) {
      this.needle.setAttribute("transform", `rotate(${this.heading - bearing})`);
      const text = `${cardinalLabel(this.heading, this.lang === "en" ? "en" : "fr")} ${Math.round(this.heading)}°`;
      this.label.textContent = text;
      this.label.title = `${TEXT[this.lang].heading} : ${text}`;
    }
  };

  private notify(message: string) {
    this.label.style.display = "block";
    this.label.textContent = message;
    this.label.style.fontSize = "10px";
    setTimeout(() => { if (!this.active) this.label.style.display = "none"; }, 3500);
  }

  private onOrientation = (raw: Event) => {
    const event = raw as OrientationEvent;
    let next: number | null = null;
    if (typeof event.webkitCompassHeading === "number") next = event.webkitCompassHeading;
    else if (event.absolute !== false && event.alpha !== null && event.beta !== null && event.gamma !== null) {
      next = headingFromOrientation(event.alpha, event.beta, event.gamma, screen.orientation?.angle ?? 0);
    }
    if (next === null || !Number.isFinite(next)) return;
    this.heading = smoothHeading(this.heading, next);
    if (this.follow && this.map) this.map.rotateTo(this.heading, { duration: 0 });
    else this.render();
  };

  private async toggle() {
    if (this.active) { this.stop(); return; }
    const t = TEXT[this.lang];
    if (typeof DeviceOrientationEvent === "undefined") { this.notify(t.unavailable); return; }
    const ios = DeviceOrientationEvent as IosOrientation;
    if (typeof ios.requestPermission === "function") {
      try { if ((await ios.requestPermission()) !== "granted") { this.notify(t.denied); return; } }
      catch { this.notify(t.denied); return; }
    }
    this.listenerEvent = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(this.listenerEvent, this.onOrientation);
    this.active = true;
    if (this.needle) this.needle.style.display = "";
    this.followButton.style.display = "block";
    this.label.style.display = "block";
    this.label.style.fontSize = "11px";
    this.label.textContent = "…";
    this.refreshText();
    // Aucun capteur utilisable : on le dit au lieu de laisser une aiguille immobile.
    setTimeout(() => { if (this.active && this.heading === null) { this.stop(); this.notify(t.unavailable); } }, 3000);
  }

  private stop() {
    if (this.listenerEvent) window.removeEventListener(this.listenerEvent, this.onOrientation);
    this.listenerEvent = null;
    this.active = false;
    this.heading = null;
    this.setFollow(false, true);
    if (this.needle) this.needle.style.display = "none";
    this.followButton.style.display = "none";
    this.label.style.display = "none";
    this.refreshText();
  }

  private toggleFollow() { this.setFollow(!this.follow, true); }

  private setFollow(value: boolean, resetNorth: boolean) {
    this.follow = value && this.active;
    if (!this.follow && resetNorth) this.map?.easeTo({ bearing: 0, duration: 300 });
    this.refreshText();
  }
}
