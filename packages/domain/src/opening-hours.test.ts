import { describe, expect, it } from "vitest";
import { openStatusAt } from "./opening-hours";

// 2026-12-07 est un lundi. Niger = UTC+1.
const at = (day: string, hhmmNiger: string) => {
  const [h, m] = hhmmNiger.split(":").map(Number);
  return new Date(Date.UTC(2026, 11, Number(day), h! - 1, m));
};

describe("openStatusAt", () => {
  it("24/7 est toujours ouvert", () => {
    expect(openStatusAt("24/7", at("7", "03:00"))).toBe("open");
  });
  it("plage lundi-vendredi", () => {
    expect(openStatusAt("Mo-Fr 08:00-17:30", at("7", "09:00"))).toBe("open");
    expect(openStatusAt("Mo-Fr 08:00-17:30", at("7", "18:00"))).toBe("closed");
    expect(openStatusAt("Mo-Fr 08:00-17:30", at("12", "09:00"))).toBe("closed");
  });
  it("plusieurs plages dans la journée", () => {
    const v = "08:30-12:30,15:30-20:00";
    expect(openStatusAt(v, at("7", "13:00"))).toBe("closed");
    expect(openStatusAt(v, at("7", "16:00"))).toBe("open");
  });
  it("00:00-00:00 signifie ouvert toute la journée", () => {
    expect(openStatusAt("Mo-Su 00:00-00:00", at("7", "23:59"))).toBe("open");
  });
  it("horaires passant minuit", () => {
    expect(openStatusAt("Fr-Sa 20:00-02:00", at("12", "01:00"))).toBe("open"); // samedi 01:00, ouvert depuis vendredi
    expect(openStatusAt("Fr-Sa 20:00-02:00", at("7", "01:00"))).toBe("closed");
  });
  it("renvoie null quand la syntaxe n'est pas sûre", () => {
    expect(openStatusAt("Mo-Fr 08:00-17:00; PH off", at("7", "09:00"))).toBeNull();
    expect(openStatusAt("sunrise-sunset", at("7", "09:00"))).toBeNull();
    expect(openStatusAt("Jan-Mar Mo 08:00-12:00", at("7", "09:00"))).toBeNull();
    expect(openStatusAt("sur rendez-vous", at("7", "09:00"))).toBeNull();
    expect(openStatusAt("", at("7", "09:00"))).toBeNull();
    expect(openStatusAt(null, at("7", "09:00"))).toBeNull();
  });
});
