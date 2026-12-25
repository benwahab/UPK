/**
 * Statut « ouvert / fermé » calculé à partir des horaires hebdomadaires déclarés par un
 * professionnel (JSON `{ monday: { open, close, closed }, … }`). Aucune donnée inventée :
 * sans horaires exploitables, la fonction renvoie `null` et l'interface n'affiche rien.
 */
export type WeeklyDayHours = { open?: string; close?: string; closed?: boolean };

export type WeeklyOpenStatus =
  | { open: true; closesAt: string }
  | { open: false; opensAt: string | null; daysAhead: number };

const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const DEFAULT_TIME_ZONE = "Africa/Niamey";

function toMinutes(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) return null;
  return hours * 60 + minutes;
}

export function parseWeeklyHours(value: string | null | undefined): Record<string, WeeklyDayHours> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, WeeklyDayHours>;
  } catch {
    return null;
  }
}

function localClock(now: Date, timeZone: string): { dayIndex: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const dayIndex = DAY_KEYS.indexOf(get("weekday").toLowerCase() as (typeof DAY_KEYS)[number]);
  return { dayIndex, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

function slot(hours: Record<string, WeeklyDayHours>, dayIndex: number): { open: number; close: number } | null {
  const item = hours[DAY_KEYS[((dayIndex % 7) + 7) % 7] ?? ""];
  if (!item || item.closed) return null;
  const open = toMinutes(item.open);
  const close = toMinutes(item.close);
  if (open === null || close === null || open === close) return null;
  return { open, close };
}

function format(minutes: number): string {
  const wrapped = minutes % (24 * 60);
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

export function getWeeklyOpenStatus(
  value: string | null | undefined,
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE,
): WeeklyOpenStatus | null {
  const hours = parseWeeklyHours(value);
  if (!hours) return null;
  const hasAnySlot = DAY_KEYS.some((_, index) => slot(hours, index) !== null);
  if (!hasAnySlot) return null;
  const { dayIndex, minutes } = localClock(now, timeZone);
  if (dayIndex < 0) return null;

  const today = slot(hours, dayIndex);
  if (today) {
    if (today.open < today.close) {
      if (minutes >= today.open && minutes < today.close) return { open: true, closesAt: format(today.close) };
    } else if (minutes >= today.open) {
      return { open: true, closesAt: format(today.close) };
    }
  }
  const yesterday = slot(hours, dayIndex - 1);
  if (yesterday && yesterday.close < yesterday.open && minutes < yesterday.close) {
    return { open: true, closesAt: format(yesterday.close) };
  }

  if (today && minutes < today.open) return { open: false, opensAt: format(today.open), daysAhead: 0 };
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const next = slot(hours, dayIndex + ahead);
    if (next) return { open: false, opensAt: format(next.open), daysAhead: ahead };
  }
  return { open: false, opensAt: null, daysAhead: 0 };
}
