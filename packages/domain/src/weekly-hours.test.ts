import { describe, expect, it } from "vitest";
import { getWeeklyOpenStatus, parseWeeklyHours } from "./weekly-hours";

const week = JSON.stringify({
  monday: { open: "08:00", close: "18:00" },
  tuesday: { open: "08:00", close: "18:00" },
  wednesday: { open: "08:00", close: "18:00" },
  thursday: { open: "08:00", close: "18:00" },
  friday: { open: "08:00", close: "18:00" },
  saturday: { open: "08:00", close: "18:00" },
  sunday: { closed: true },
});

// Niamey = UTC+1 toute l'année. 2026-12-25 est un vendredi.
describe("getWeeklyOpenStatus", () => {
  it("est ouvert en journée et indique l'heure de fermeture", () => {
    expect(getWeeklyOpenStatus(week, new Date("2026-12-25T09:00:00Z"))).toEqual({ open: true, closesAt: "18:00" });
  });

  it("est fermé avant l'ouverture et annonce l'heure du jour même", () => {
    expect(getWeeklyOpenStatus(week, new Date("2026-12-25T05:40:00Z"))).toEqual({ open: false, opensAt: "08:00", daysAhead: 0 });
  });

  it("est fermé après la fermeture et annonce demain", () => {
    expect(getWeeklyOpenStatus(week, new Date("2026-12-25T18:30:00Z"))).toEqual({ open: false, opensAt: "08:00", daysAhead: 1 });
  });

  it("annonce lundi le dimanche (jour fermé)", () => {
    expect(getWeeklyOpenStatus(week, new Date("2026-12-27T10:00:00Z"))).toEqual({ open: false, opensAt: "08:00", daysAhead: 1 });
  });

  it("gère un horaire de nuit qui passe minuit", () => {
    const night = JSON.stringify({ friday: { open: "20:00", close: "02:00" } });
    expect(getWeeklyOpenStatus(night, new Date("2026-12-25T21:00:00Z"))).toEqual({ open: true, closesAt: "02:00" });
    expect(getWeeklyOpenStatus(night, new Date("2026-12-26T00:30:00Z"))).toEqual({ open: true, closesAt: "02:00" });
    expect(getWeeklyOpenStatus(night, new Date("2026-12-26T02:30:00Z"))).toMatchObject({ open: false });
  });

  it("ne renvoie rien quand les horaires sont absents ou inexploitables", () => {
    expect(getWeeklyOpenStatus(null)).toBeNull();
    expect(getWeeklyOpenStatus("pas du json")).toBeNull();
    expect(getWeeklyOpenStatus("[]")).toBeNull();
    expect(getWeeklyOpenStatus(JSON.stringify({ monday: { closed: true } }))).toBeNull();
    expect(getWeeklyOpenStatus(JSON.stringify({ monday: { open: "xx", close: "yy" } }))).toBeNull();
  });

  it("parse les horaires hebdomadaires", () => {
    expect(parseWeeklyHours(week)?.monday).toEqual({ open: "08:00", close: "18:00" });
  });

  it("ne prend pas un horaire texte (OSM, nombre, liste) pour des horaires hebdomadaires", () => {
    // La fiche s'en sert pour décider d'afficher le texte tel quel ou le tableau : aucun JSON brut à l'écran.
    for (const text of ["Mo-Fr 08:00-18:00", "24/7", "24", "[1,2]", "null", ""]) {
      expect(parseWeeklyHours(text), text).toBeNull();
    }
  });
});
