import { cardinalLabel, headingFromOrientation, smoothHeading } from "@upk/domain";
import type { Map as MapLibreMap } from "maplibre-gl";

type Lang = "fr" | "en" | "ar";
const TEXT = {
  fr: { on: "Activer la boussole", off: "Désactiver la boussole", follow: "La carte suit le téléphone", unfollow: "Carte fixe, nord en haut", unavailable: "Boussole indisponible sur cet appareil", denied: "Autorisation de la boussole refusée", heading: "Cap", lookingAt: "Vous regardez vers :" },
  en: { on: "Turn on compass", off: "Turn off compass", follow: "Map follows the phone", unfollow: "Fixed map, north up", unavailable: "Compass not available on this device", denied: "Compass permission denied", heading: "Heading", lookingAt: "You are facing:" },
  ar: { on: "تشغيل البوصلة", off: "إيقاف البوصلة", follow: "الخريطة تتبع الهاتف", unfollow: "خريطة ثابتة، الشمال للأعلى", unavailable: "البوصلة غير متاحة على هذا الجهاز", denied: "تم رفض إذن البوصلة", heading: "الاتجاه", lookingAt: "أنت تنظر نحو:" },
} as const;

type OrientationEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type IosOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

const DISC_CSS = "display:block;width:56px;height:56px;padding:0;border:1.5px solid rgba(11,11,12,.12);border-radius:50%;background:rgba(255,255,255,.95);box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:pointer;touch-action:manipulation";
const FOLLOW_CSS = "display:none;width:44px;height:44px;margin:8px 6px 0;padding:0;border:1.5px solid rgba(11,11,12,.12);border-radius:50%;background:rgba(255,255,255,.95);box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer;touch-action:manipulation";
const BADGE_CSS = "position:absolute;width:26px;height:26px;border-radius:13px;font:700 12px/26px sans-serif;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .12s linear,top .12s linear";
const CARDINALS: Array<[string, string, number]> = [["N", "N", 0], ["E", "E", 90], ["S", "S", 180], ["O", "W", 270]];

/** Boussole en temps réel : aiguille du cap du téléphone, et option « la carte suit le téléphone ». */
export class CompassControl {
  private map: MapLibreMap | null = null;
  private container = document.createElement("div");
  private overlay = document.createElement("div");
  private badges: HTMLDivElement[] = [];
  private compassButton = document.createElement("button");
  private followButton = document.createElement("button");
  private label = document.createElement("div");
  private cone: SVGGElement | null = null;
  private needle: SVGGElement | null = null;
  private north: SVGGElement | null = null;
  private heading: number | null = null;
  private active = false;
  private follow = false;
  private lang: Lang;
  private headingListeners = new Set<(heading: number) => void>();
  private listenerEvent: "deviceorientationabsolute" | "deviceorientation" | null = null;

  constructor() {
    const lang = document.documentElement.lang.slice(0, 2);
    this.lang = lang === "en" || lang === "ar" ? lang : "fr";
  }

  onAdd(map: MapLibreMap): HTMLElement {
    this.map = map;
    this.container.className = "maplibregl-ctrl";
    this.container.style.cssText = "pointer-events:auto;display:flex;flex-direction:column;align-items:center;margin-top:8px";
    this.compassButton.type = "button";
    this.compassButton.style.cssText = DISC_CSS;
    this.compassButton.innerHTML =
      `<svg viewBox="-42 -42 84 84" width="52" height="52" aria-hidden="true">` +
      `<g data-north>` +
      `<circle r="38" fill="none" stroke="#0b0b0c" stroke-opacity=".28" stroke-width="1.2" stroke-dasharray="1 4.2"/>` +
      `<path d="M0 -29 L5 0 L0 29 L-5 0 Z" fill="#d8dce2"/><path d="M0 -29 L5 0 L-5 0 Z" fill="#d50032"/>` +
      `<text y="-31" font-size="10" font-weight="700" text-anchor="middle" fill="#d50032" font-family="sans-serif">N</text>` +
      `<text x="34" y="3.5" font-size="9" font-weight="700" text-anchor="middle" fill="#3a4048" font-family="sans-serif">E</text>` +
      `<text y="40" font-size="9" font-weight="700" text-anchor="middle" fill="#3a4048" font-family="sans-serif">S</text>` +
      `<text x="-34" y="3.5" font-size="9" font-weight="700" text-anchor="middle" fill="#3a4048" font-family="sans-serif">${this.lang === "en" ? "W" : "O"}</text>` +
      `</g><g data-needle style="display:none"><path d="M0 -24 L7 8 L0 3 L-7 8 Z" fill="#1677ff" stroke="#fff" stroke-width="1.5"/></g>` +
      `<circle r="3" fill="#0b0b0c"/></svg>`;
    this.needle = this.compassButton.querySelector("[data-needle]");
    this.north = this.compassButton.querySelector("[data-north]");
    this.followButton.type = "button";
    this.followButton.style.cssText = FOLLOW_CSS;
    this.followButton.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 4l5 14-5-3-5 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    this.container.appendChild(this.compassButton);
    this.container.appendChild(this.followButton);
    // Pastilles N, E, S, O qui glissent le long du bord de la carte, et cap du téléphone en bas.
    this.overlay.style.cssText = "position:absolute;inset:0;pointer-events:none;display:none;z-index:2";
    for (const [fr, en] of CARDINALS) {
      const badge = document.createElement("div");
      badge.style.cssText = BADGE_CSS;
      badge.textContent = this.lang === "en" ? en : fr;
      badge.style.background = fr === "N" ? "#d50032" : "rgba(255,255,255,.85)";
      badge.style.color = fr === "N" ? "#fff" : "#0b0b0c";
      this.badges.push(badge);
      this.overlay.appendChild(badge);
    }
    this.label.style.cssText = "position:absolute;left:50%;bottom:40px;transform:translateX(-50%);display:none;white-space:nowrap;padding:6px 14px;border-radius:16px;background:rgba(11,11,12,.86);color:#fff;font:600 13px sans-serif;pointer-events:none;z-index:2";
    this.label.setAttribute("aria-live", "off");
    const holder = map.getContainer();
    holder.appendChild(this.overlay);
    holder.appendChild(this.label);
    this.refreshText();
    this.compassButton.addEventListener("click", () => void this.toggle());
    this.followButton.addEventListener("click", () => this.toggleFollow());
    map.on("rotate", this.render);
    map.on("resize", this.render);
    // Une rotation faite à la main par l'utilisateur coupe le suivi automatique.
    map.on("rotatestart", (event: { originalEvent?: unknown }) => { if (event.originalEvent && this.follow) this.setFollow(false, false); });
    this.render();
    return this.container;
  }

  /** Démarre la boussole (et, au choix, le suivi du téléphone), par exemple au lancement de la navigation. */
  async start(options: { follow?: boolean } = {}): Promise<void> {
    if (!this.active) await this.toggle();
    if (this.active && options.follow && !this.follow) this.setFollow(true, false);
  }

  /** Arrête la boussole et remet le nord en haut (fin de la navigation). */
  release(): void {
    if (this.active) this.stop();
  }

  /** Dernier cap du téléphone (0–360°, 0 = nord), ou null tant qu'aucune mesure n'est arrivée. */
  get currentHeading(): number | null {
    return this.heading;
  }

  /** Prévient à chaque nouveau cap ; retourne la fonction qui arrête l'écoute. */
  onHeading(listener: (heading: number) => void): () => void {
    this.headingListeners.add(listener);
    return () => this.headingListeners.delete(listener);
  }

  /** Vrai quand la boussole écoute les capteurs du téléphone. */
  get isActive(): boolean {
    return this.active;
  }

  onRemove(): void {
    this.stop();
    this.map?.off("rotate", this.render);
    this.container.remove();
    this.overlay.remove();
    this.label.remove();
    this.map = null;
  }

  private refreshText() {
    const t = TEXT[this.lang];
    this.compassButton.title = this.compassButton.ariaLabel = this.active ? t.off : t.on;
    this.followButton.title = this.followButton.ariaLabel = this.follow ? t.unfollow : t.follow;
    this.followButton.style.color = this.follow ? "#fff" : "#374151";
    this.followButton.style.background = this.follow ? "#0b0b0c" : "rgba(255,255,255,.95)";
  }

  private place(trueDeg: number, bearing: number, width: number, height: number): { x: number; y: number } {
    // Cadre intérieur : on laisse de la place aux boutons de droite et à l'échelle en bas.
    const left = 8, right = width - 64, top = 8, bottom = height - 40;
    const hw = Math.max(1, (right - left) / 2), hh = Math.max(1, (bottom - top) / 2);
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const corner = (Math.atan2(hw, hh) * 180) / Math.PI;
    const knots = [0, 45, 90, 135, 180, 225, 270, 315, 360];
    const outs = [0, corner, 90, 180 - corner, 180, 180 + corner, 270, 360 - corner, 360];
    const a = (((trueDeg - bearing) % 360) + 360) % 360;
    let warped = a;
    for (let i = 0; i < 8; i++) {
      if (a >= knots[i]! && a <= knots[i + 1]!) { warped = outs[i]! + ((a - knots[i]!) / 45) * (outs[i + 1]! - outs[i]!); break; }
    }
    const rad = (warped * Math.PI) / 180;
    const dx = Math.sin(rad), dy = -Math.cos(rad);
    const t = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : 1e9);
    return { x: cx + dx * t, y: cy + dy * t };
  }

  private render = () => {
    const bearing = this.map?.getBearing() ?? 0;
    this.north?.setAttribute("transform", `rotate(${-bearing})`);
    if (this.active && this.map) {
      const box = this.map.getContainer();
      CARDINALS.forEach(([, , deg], index) => {
        const { x, y } = this.place(deg, bearing, box.clientWidth, box.clientHeight);
        const badge = this.badges[index]!;
        badge.style.left = `${x - 13}px`;
        badge.style.top = `${y - 13}px`;
      });
    }
    if (this.heading !== null && this.needle) {
      this.needle.setAttribute("transform", `rotate(${this.heading - bearing})`);
      const name = cardinalLabel(this.heading, this.lang === "en" ? "en" : "fr");
      this.label.textContent = `${TEXT[this.lang].lookingAt} ${name} · ${Math.round(this.heading)}°`;
    }
  };

  private notify(message: string) {
    this.label.style.display = "block";
    this.label.textContent = message;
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
    this.headingListeners.forEach((listener) => listener(this.heading as number));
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
    this.followButton.style.display = "flex";
    this.followButton.style.alignItems = "center";
    this.followButton.style.justifyContent = "center";
    this.label.style.display = "block";
    this.label.textContent = "…";
    this.overlay.style.display = "block";
    this.refreshText();
    // Aucun capteur utilisable : on le dit au lieu de laisser une aiguille immobile.
    setTimeout(() => { if (this.active && this.heading === null) { this.stop(); this.notify(t.unavailable); } }, 6000);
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
    this.overlay.style.display = "none";
    this.refreshText();
  }

  private toggleFollow() { this.setFollow(!this.follow, true); }

  private setFollow(value: boolean, resetNorth: boolean) {
    this.follow = value && this.active;
    if (!this.follow && resetNorth) this.map?.easeTo({ bearing: 0, duration: 300 });
    this.refreshText();
  }
}
