/**
 * Statut d'ouverture déduit d'une valeur OSM `opening_hours`.
 *
 * Règle UPK : ne jamais deviner. Toute syntaxe non comprise (jours fériés,
 * « off », mois, semaines, « sunrise », etc.) renvoie `null` : aucun statut
 * n'est alors affiché. Fuseau fixe : Niger = UTC+1, sans heure d'été.
 */
export type OpenStatus = "open" | "closed";

const NIGER_OFFSET_MIN = 60;
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

type Rule = { days: Set<number>; ranges: Array<[number, number]> };

function parseDays(part: string): Set<number> | null {
  const days = new Set<number>();
  for (const token of part.split(",")) {
    const m = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(token);
    if (!m) return null;
    const a = DAYS.indexOf(m[1] as (typeof DAYS)[number]);
    const b = m[2] ? DAYS.indexOf(m[2] as (typeof DAYS)[number]) : a;
    for (let i = a; ; i = (i + 1) % 7) {
      days.add(i);
      if (i === b) break;
    }
  }
  return days;
}

function parseTime(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min !== 0)) return null;
  return h * 60 + min;
}

function parseRanges(part: string): Array<[number, number]> | null {
  const ranges: Array<[number, number]> = [];
  for (const token of part.split(",")) {
    const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(token);
    if (!m) return null;
    const start = parseTime(m[1]!);
    const end = parseTime(m[2]!);
    if (start === null || end === null) return null;
    ranges.push([start, end]);
  }
  return ranges;
}

export function parseOpeningHours(raw: string): Rule[] | null {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return null;
  if (text === "24/7") {
    return [{ days: new Set([0, 1, 2, 3, 4, 5, 6]), ranges: [[0, 1440]] }];
  }
  const rules: Rule[] = [];
  for (const chunk of text.split(";")) {
    const rule = chunk.trim();
    if (!rule) continue;
    const m = /^(?:([A-Za-z,-]+) )?(\d[\d:,\- ]*)$/.exec(rule);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1]) : new Set([0, 1, 2, 3, 4, 5, 6]);
    const ranges = parseRanges(m[2]!.replace(/ /g, ""));
    if (!days || !ranges) return null;
    // 00:00-00:00 = ouvert toute la journée (usage OSM courant).
    rules.push({
      days,
      ranges: ranges.map(([s, e]) => (s === 0 && e === 0 ? [0, 1440] : [s, e])),
    });
  }
  return rules.length > 0 ? rules : null;
}

export function openStatusAt(raw: string | null | undefined, now: Date = new Date()): OpenStatus | null {
  if (!raw) return null;
  const rules = parseOpeningHours(raw);
  if (!rules) return null;
  const local = new Date(now.getTime() + NIGER_OFFSET_MIN * 60_000);
  const day = (local.getUTCDay() + 6) % 7;
  const prevDay = (day + 6) % 7;
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  for (const rule of rules) {
    for (const [start, end] of rule.ranges) {
      if (start < end) {
        if (rule.days.has(day) && minutes >= start && minutes < end) return "open";
      } else if (start > end) {
        // Passe minuit : la fin appartient au lendemain.
        if (rule.days.has(day) && minutes >= start) return "open";
        if (rule.days.has(prevDay) && minutes < end) return "open";
      }
    }
  }
  return "closed";
}
