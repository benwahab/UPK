/** Ciel de la carte météo : famille de temps et dégradé UPK, selon le code WMO et le jour/la nuit. */
export type SkyKind = "clear" | "partly" | "cloudy" | "fog" | "rain" | "storm" | "snow";

export function skyKind(code: number): SkyKind {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  return "partly";
}

const DAY: Record<SkyKind, [string, string]> = {
  clear: ["#1d4ed8", "#38bdf8"],
  partly: ["#2563eb", "#7dd3fc"],
  cloudy: ["#475569", "#94a3b8"],
  fog: ["#52606d", "#a8b3bf"],
  rain: ["#1e3a5f", "#5b7894"],
  storm: ["#2e1f5e", "#6d5bb0"],
  snow: ["#4b6584", "#b8c6d6"],
};
const NIGHT: Record<SkyKind, [string, string]> = {
  clear: ["#0b1437", "#243b87"],
  partly: ["#0f1b45", "#33478f"],
  cloudy: ["#1a2233", "#3b475c"],
  fog: ["#1f2733", "#46515f"],
  rain: ["#0e1a2e", "#33475f"],
  storm: ["#150f33", "#3d3080"],
  snow: ["#1c2738", "#4a5a70"],
};

/** Dégradé CSS vertical ; le texte posé dessus reste blanc (contraste vérifié par les teintes sombres). */
export function skyGradient(code: number, isDay: boolean): string {
  const [from, to] = (isDay ? DAY : NIGHT)[skyKind(code)];
  return `linear-gradient(160deg, ${from} 0%, ${to} 100%)`;
}

/** Direction vers laquelle souffle le vent (l'API donne d'où il vient). */
export function windBlowsToward(fromDeg: number): number {
  return (((fromDeg + 180) % 360) + 360) % 360;
}
