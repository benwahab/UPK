/** Boussole du téléphone : cap en degrés (0 = nord vrai, sens horaire). Calculs purs, testables. */

export const normalizeHeading = (degrees: number): number => ((degrees % 360) + 360) % 360;

const CARDINALS = {
  fr: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"],
  en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
} as const;

export function cardinalLabel(heading: number, lang: "fr" | "en" = "fr"): string {
  return CARDINALS[lang][Math.round(normalizeHeading(heading) / 45) % 8]!;
}

/** Plus petit écart signé (−180..180) pour aller de `from` à `to`. */
export function shortestAngleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

/** Lissage circulaire : évite que l'aiguille saute autour de 0°/360°. */
export function smoothHeading(previous: number | null, next: number, factor = 0.25): number {
  if (previous === null) return normalizeHeading(next);
  return normalizeHeading(previous + shortestAngleDelta(previous, next) * factor);
}

/**
 * Cap vers lequel l'utilisateur regarde, à partir de `deviceorientationabsolute` (alpha/beta/gamma).
 * - téléphone plutôt à plat : direction du haut de l'écran (360 − alpha), corrigée de la rotation de l'écran ;
 * - téléphone tenu debout : direction de l'arrière de l'appareil (formule W3C compensée de l'inclinaison).
 */
export function headingFromOrientation(alpha: number, beta: number, gamma: number, screenAngle = 0): number {
  const flat = Math.abs(beta) < 35 && Math.abs(gamma) < 35;
  if (flat) return normalizeHeading(360 - alpha + screenAngle);
  const rad = Math.PI / 180;
  const a = alpha * rad, b = beta * rad, g = gamma * rad;
  const vx = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const vy = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  return normalizeHeading(Math.atan2(vx, vy) / rad);
}
