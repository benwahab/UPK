import { describe, expect, it } from "vitest";
import { upkLiveShareUrl, upkPointUrl, whatsappShareUrl } from "./map-links";

describe("map-links", () => {
  it("construit un lien UPK vers le point exact", () => {
    expect(upkPointUrl("https://universpk.com", "fr", { lat: 13.511612, lng: 2.125385 })).toBe(
      "https://universpk.com/fr/position?lat=13.511612&lng=2.125385",
    );
  });
  it("construit un lien de partage en direct", () => {
    expect(upkLiveShareUrl("https://universpk.com", "ar", "abc_-123")).toBe(
      "https://universpk.com/ar/position/abc_-123",
    );
  });
  it("encode le texte WhatsApp", () => {
    expect(whatsappShareUrl("a b&c")).toBe("https://wa.me/?text=a%20b%26c");
  });
});
