import { describe, expect, it } from "vitest";
import { localeCookieString, parseLocaleCookie } from "./locale-preference";

describe("parseLocaleCookie", () => {
  it("lit la langue parmi d'autres cookies", () => {
    expect(parseLocaleCookie("a=1; upk_locale=ar; b=2")).toBe("ar");
    expect(parseLocaleCookie("upk_locale=en")).toBe("en");
  });
  it("ignore l'absence ou une valeur inconnue", () => {
    expect(parseLocaleCookie(undefined)).toBeNull();
    expect(parseLocaleCookie("")).toBeNull();
    expect(parseLocaleCookie("upk_locale=de")).toBeNull();
    expect(parseLocaleCookie("xupk_locale=ar")).toBeNull();
  });
});

describe("localeCookieString", () => {
  it("dure un an et s'applique à tout le site", () => {
    const value = localeCookieString("ar");
    expect(value).toContain("upk_locale=ar");
    expect(value).toContain("Path=/");
    expect(value).toContain("Max-Age=31536000");
    expect(value).toContain("SameSite=Lax");
  });
});
