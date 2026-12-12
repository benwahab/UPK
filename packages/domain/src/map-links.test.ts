import { describe, expect, it } from "vitest";
import {
  GOOGLE_MAPS_PLAY_STORE_URL,
  googleMapsAndroidIntentUrl,
  googleMapsDirectionsUrl,
  googleMapsPointUrl,
  isAndroidUserAgent,
  whatsappShareUrl,
} from "./map-links";

const point = { lat: 13.511612, lng: 2.125385 };

describe("map-links", () => {
  it("construit un lien vers le point exact", () => {
    expect(googleMapsPointUrl(point)).toBe(
      "https://www.google.com/maps/search/?api=1&query=13.511612,2.125385",
    );
  });
  it("construit un lien d'itinéraire", () => {
    expect(googleMapsDirectionsUrl(point)).toContain("destination=13.511612,2.125385");
  });
  it("l'intent Android pointe vers le Play Store si Maps est absent", () => {
    const url = googleMapsAndroidIntentUrl(point);
    expect(url).toContain("package=com.google.android.apps.maps");
    expect(url).toContain(encodeURIComponent(GOOGLE_MAPS_PLAY_STORE_URL));
  });
  it("détecte Android", () => {
    expect(isAndroidUserAgent("Mozilla/5.0 (Linux; Android 13)")).toBe(true);
    expect(isAndroidUserAgent("Mozilla/5.0 (iPhone)")).toBe(false);
  });
  it("encode le texte WhatsApp", () => {
    expect(whatsappShareUrl("a b&c")).toBe("https://wa.me/?text=a%20b%26c");
  });
});
